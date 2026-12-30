// pr-comment 본체: action.yml의 github-script가 require로 실행
//
// - 관리 코멘트 식별: 본문 첫 줄의 `<!-- pr-comment:<key>:<head sha> -->` 마커와 작성자 github-actions[bot]
// - 쓰기 순서: 입력 검증 → (빈 본문이면 notice 후 종료) → 코멘트 조회 → 전체 삭제 또는 생성·수정 → 이전 코멘트 정리
// - 👀 리액션이 달린 관리 코멘트: 수정·삭제 대상에서 제외
'use strict';

const fs = require('fs');

const BOT_LOGIN = 'github-actions[bot]';
const KEY_PATTERN = /^[A-Za-z0-9._/-]+$/;
const UPSERT_MODES = ['none', 'same-commit'];
const BOOLEANS = ['true', 'false'];
const KEEP_FOOTER = '\n\n---\n<sub>👀 리액션을 남기면 이후 실행에서도 이 코멘트를 수정하거나 삭제하지 않습니다.</sub>';

// GitHub 코멘트 본문 상한 (문자 수)
const MAX_BODY = 65536;
const TRUNCATED_NOTE = '\n\n… (본문이 길어 잘렸습니다)';
// 코드 블록을 닫는 줄의 자리: 이보다 긴 닫는 줄은 생략
const CLOSING_ROOM = 100;

/**
 * 본문 끝에서 열려 있는 코드 블록을 닫는 줄. 열린 블록이 없으면 빈 문자열
 * - 닫는 줄의 위치: 여는 기호와 같은 열. 목록 안의 블록을 줄 맨 앞에서 닫을 때 생기는 새 블록 방지
 * - 목록의 범위는 추적하지 않음: 목록 안에서 닫지 않은 블록 뒤에 다른 글이 이어지는 본문은 처리 대상에서 제외
 */
function closingFence(text) {
  let open = null;
  for (const line of text.split(/\r\n?|\n/)) {
    const m = /^((?: |[-*+] |\d{1,9}[.)] )*)(`{3,}|~{3,})(.*)$/.exec(line);
    if (!m) continue;
    const [, lead, fence, rest] = m;
    if (!open) {
      // 뒤에 백틱이 더 있는 백틱 기호는 한 줄 코드
      if (fence[0] === '~' || !rest.includes('`')) open = { fence, column: lead.length };
    } else if (fence.startsWith(open.fence) && !(lead + rest).trim() && lead.length <= open.column + 3) {
      open = null;
    }
  }
  return open ? `\n${' '.repeat(open.column)}${open.fence}` : '';
}

/**
 * 상한을 넘는 본문 자르기: 열린 코드 블록은 닫은 뒤 잘림 표시 추가
 * - 길이: UTF-16 단위 기준. 코드 포인트 수 이상이므로 상한 판정이 보수적
 * - 자르는 위치: 코드 포인트 경계. 서로게이트 쌍이 중간에서 끊기지 않음
 */
function truncate(text, limit, core) {
  if (text.length <= limit) return text;
  const points = Array.from(text);
  const room = limit - TRUNCATED_NOTE.length - CLOSING_ROOM;
  let kept = '';
  for (const p of points) {
    if (kept.length + p.length > room) break;
    kept += p;
  }
  const closing = closingFence(kept);
  if (closing.length <= CLOSING_ROOM) kept += closing;
  core.warning(`본문이 ${text.length}자로 상한을 넘어 ${kept.length}자로 잘랐습니다.`);
  return kept + TRUNCATED_NOTE;
}

const isKept = comment => Boolean(comment.reactions && comment.reactions.eyes > 0);

/**
 * 입력 검증. 문제가 있으면 오류 메시지, 없으면 null 반환
 * @returns {string | null}
 */
function validate({ context, inputs, exists }) {
  const { key, body, bodyFile, upsert, deletePrevious, clear } = inputs;
  if (context.eventName !== 'pull_request' || !context.payload.pull_request) {
    return `pr-comment는 pull_request 이벤트에서만 동작합니다. 현재 이벤트: ${context.eventName}`;
  }
  if (!KEY_PATTERN.test(key || '')) {
    return `key에는 영문, 숫자, '.', '_', '/', '-'만 쓸 수 있습니다. 입력값: ${JSON.stringify(key)}`;
  }
  if (!UPSERT_MODES.includes(upsert)) {
    return `upsert는 ${UPSERT_MODES.join(', ')} 중 하나여야 합니다. 입력값: ${JSON.stringify(upsert)}`;
  }
  if (!BOOLEANS.includes(deletePrevious)) {
    return `delete-previous는 true 또는 false여야 합니다. 입력값: ${JSON.stringify(deletePrevious)}`;
  }
  if (!BOOLEANS.includes(clear)) {
    return `clear는 true 또는 false여야 합니다. 입력값: ${JSON.stringify(clear)}`;
  }
  if (body && bodyFile) {
    return 'body와 body-file은 함께 지정할 수 없습니다.';
  }
  if (clear === 'true' && (body || bodyFile)) {
    return 'clear: true는 body 또는 body-file과 함께 지정할 수 없습니다.';
  }
  if (bodyFile && !exists(bodyFile)) {
    return `body-file로 지정한 파일이 없습니다: ${bodyFile}`;
  }
  return null;
}

/**
 * @param {object} p
 * @param {object} p.github   github-script의 octokit
 * @param {object} p.context  github-script의 context
 * @param {object} p.core     @actions/core
 * @param {{key: string, body: string, bodyFile: string, upsert: string, deletePrevious: string, clear: string}} p.inputs
 * @param {(path: string) => string} [p.readFile]  테스트용 파일 읽기 대체
 * @param {(path: string) => boolean} [p.exists]   테스트용 파일 존재 확인 대체
 */
async function run({ github, context, core, inputs, readFile, exists }) {
  const read = readFile || (path => fs.readFileSync(path, 'utf8'));
  const error = validate({ context, inputs, exists: exists || fs.existsSync });
  if (error) {
    core.setFailed(error);
    return;
  }

  const { key, bodyFile, upsert } = inputs;
  const clear = inputs.clear === 'true';
  const deletePrevious = inputs.deletePrevious === 'true';
  const content = bodyFile ? read(bodyFile) : (inputs.body || '');

  // 빈 본문: 본문 생성 실패로 마지막 정상 코멘트가 지워지지 않도록 아무것도 변경하지 않음
  if (!clear && !content.trim()) {
    core.notice(`본문이 비어 있어 코멘트를 변경하지 않았습니다. key: ${key}`);
    return;
  }

  const pr = context.payload.pull_request;
  const repo = { owner: context.repo.owner, repo: context.repo.repo };
  const prefix = `<!-- pr-comment:${key}:`;
  const marker = `${prefix}${pr.head.sha} -->`;

  // 코멘트가 많은 PR 대비: 전체 페이지 조회
  const all = await github.paginate(github.rest.issues.listComments, {
    ...repo, issue_number: pr.number, per_page: 100,
  });
  const managed = all.filter(c => (c.body || '').startsWith(prefix) && c.user && c.user.login === BOT_LOGIN);

  // 삭제 실패: 경고만 남기고 나머지 계속
  const removeAll = async keepId => {
    for (const c of managed) {
      if (c.id === keepId || isKept(c)) continue;
      try {
        await github.rest.issues.deleteComment({ ...repo, comment_id: c.id });
      } catch (e) {
        core.warning(`코멘트를 삭제하지 못했습니다. id: ${c.id}, 원인: ${e.message}`);
      }
    }
  };

  if (clear) {
    await removeAll();
    return;
  }

  const footer = deletePrevious ? KEEP_FOOTER : '';
  const body = `${marker}\n${truncate(content, MAX_BODY - marker.length - footer.length - 1, core)}${footer}`;

  // 목록은 생성 순서: 조건에 맞는 마지막 항목이 가장 최근 코멘트
  let target;
  if (upsert === 'same-commit') {
    const candidates = managed.filter(c => !isKept(c) && c.body.startsWith(marker));
    target = candidates[candidates.length - 1];
  }

  // 생성·수정 실패: 예외를 그대로 전달하여 실행 실패로 보고
  let current;
  if (target) {
    current = (await github.rest.issues.updateComment({ ...repo, comment_id: target.id, body })).data;
  } else {
    current = (await github.rest.issues.createComment({ ...repo, issue_number: pr.number, body })).data;
  }
  core.info(`코멘트: ${current.html_url}`);

  if (deletePrevious) await removeAll(current.id);
}

module.exports = run;
