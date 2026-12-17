// check-needs 본체: action.yml의 evaluate step(github-script)이 require로 실행
//
// - 판정 순서: 결과 맵 검증 → job별 판정 → 로그·실행 요약 → annotation → 출력 설정
// - 실패 처리 없음: 판정 결과는 verdict 출력으로만 전달, 액션의 실패는 conclude step이 결정
//   (예상하지 못한 오류로 중단되면 이후 step을 건너뛰어 이전 안내 코멘트 유지)
// - 출력: verdict(pass | fail | invalid), comment-body(안내 없으면 빈 문자열), comment-key
'use strict';

const crypto = require('crypto');

const KEY_PREFIX = 'check-needs';
const LISTS = [
  { input: 'allowed-skips', field: 'allowedSkips', results: ['skipped'] },
  { input: 'allowed-failures', field: 'allowedFailures', results: ['failure', 'cancelled'] },
];

const escapeHtml = s => String(s)
  .replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;')
  .replace(/"/g, '&quot;').replace(/'/g, '&#39;').replace(/\|/g, '&#124;');
const code = s => `<code>${escapeHtml(s)}</code>`;

// 허용 목록: 쉼표·공백 문자(줄바꿈 포함) 구분, 빈 항목 제거
const parseList = text => [...new Set(String(text || '').split(/[\s,]+/).filter(Boolean))];

/**
 * 안내 코멘트 key: check-needs/<호출 워크플로 경로>/<job ID>
 * - workflow_ref 형식: <owner>/<repo>/<경로>@<ref>. reusable workflow 안에서도 최상위 호출 워크플로
 * - pr-comment key에 쓸 수 없는 문자는 '-'로 치환
 */
function buildKey(workflowRef, job) {
  let path = String(workflowRef || '');
  const at = path.lastIndexOf('@');
  if (at >= 0) path = path.slice(0, at);
  path = path.split('/').slice(2).join('/') || 'unknown-workflow';
  return `${KEY_PREFIX}/${path}/${job || 'unknown-job'}`.replace(/[^A-Za-z0-9._/-]/g, '-');
}

/**
 * 결과 맵 검증. 문제가 있으면 오류 메시지, 없으면 { jobs } 반환
 * @returns {{ error: string } | { jobs: Array<[string, string]> }}
 */
function parseJobs(text) {
  if (!String(text || '').trim()) {
    return { error: 'jobs 입력이 비어 있습니다.' };
  }
  let value;
  try {
    value = JSON.parse(text);
  } catch (e) {
    return { error: `jobs 입력을 JSON으로 해석할 수 없습니다. 원인: ${e.message}` };
  }
  if (value === null || typeof value !== 'object' || Array.isArray(value)) {
    const kind = value === null ? 'null' : Array.isArray(value) ? '배열' : typeof value;
    return { error: `jobs 입력은 JSON 객체여야 합니다. 입력 형식: ${kind}` };
  }
  const entries = Object.entries(value);
  if (entries.length === 0) {
    return { error: 'jobs 입력에 집계 대상 job이 없습니다.' };
  }
  const missing = entries
    .filter(([, v]) => !v || typeof v !== 'object' || typeof v.result !== 'string' || v.result === '')
    .map(([name]) => JSON.stringify(name));
  if (missing.length > 0) {
    return { error: `다음 job의 결과 값(result)이 없습니다: ${missing.join(', ')}` };
  }
  return { jobs: entries.map(([name, v]) => [name, v.result]) };
}

// job 하나의 판정: success는 통과, 허용 목록에 있는 skipped·failure·cancelled만 통과
function judge(result, name, allowed) {
  if (result === 'success') return { passed: true, reason: '성공' };
  const list = LISTS.find(l => l.results.includes(result));
  if (!list) return { passed: false, reason: '알 수 없는 결과' };
  if (allowed[list.field].includes(name)) return { passed: true, reason: `${list.input}에 있음` };
  return { passed: false, reason: `${list.input}에 없음` };
}

// 안내 코멘트: 제목, 문제 문장과 값 목록, 작은 글씨의 위치(워크플로 파일 이름 › job ID)
// 값은 마크다운·HTML로 해석되지 않게 & < >는 문자 참조로, 그 밖의 ASCII 문장 부호는 백슬래시로 이스케이프
const literal = s => String(s).replace(/[!-/:-@[-`{-~]/g, c => (
  c === '&' ? '&amp;' : c === '<' ? '&lt;' : c === '>' ? '&gt;' : `\\${c}`));

// 값 목록은 코드 블록에 한 줄에 하나씩. 펜스는 값 안의 가장 긴 백틱 연속보다 길게 해서 블록 밖으로 나가지 않게 함
function fenced(lines) {
  const longest = Math.max(0, ...lines.map(l => Math.max(0, ...(String(l).match(/`+/g) || []).map(m => m.length))));
  const fence = '`'.repeat(Math.max(3, longest + 1));
  return [fence, ...lines.map(String), fence];
}

function commentBody(title, where, problem) {
  const file = where.workflow.split('/').pop();
  return [
    `**${title}**`,
    '',
    ...problem,
    `<sub>📍 ${literal(file)} › ${literal(where.job)}</sub>`,
  ].join('\n');
}

function invalidBody(where, error) {
  return commentBody('❌ [check-needs] 결과 맵 입력 오류', where, [
    '`jobs`에는 `${{ toJSON(needs) }}`를 넘겨야 합니다.',
    ...fenced([error]),
  ]);
}

function unknownBody(where, unknown) {
  return commentBody('⚠️ [check-needs] 허용 목록 확인 필요', where, unknown.flatMap(u => [
    `\`${u.input}\`에 \`needs\`에 포함되지 않은 항목이 있습니다.`,
    ...fenced(u.names),
  ]));
}

/**
 * @param {object} p
 * @param {object} p.core  @actions/core
 * @param {{jobs: string, allowedSkips: string, allowedFailures: string}} p.inputs
 * @param {string} p.workflowRef  github.workflow_ref
 * @param {string} p.job          github.job
 * @param {() => string} [p.newToken]  테스트용 stop-commands 토큰 생성 대체
 */
async function run({ core, inputs, workflowRef, job, newToken }) {
  const key = buildKey(workflowRef, job);
  const where = { workflow: key.split('/').slice(1, -1).join('/'), job: job || '' };
  core.setOutput('comment-key', key);

  const parsed = parseJobs(inputs.jobs);
  if (parsed.error) {
    core.error(parsed.error, { title: 'check-needs: 결과 맵 입력 오류' });
    core.setOutput('verdict', 'invalid');
    core.setOutput('comment-body', invalidBody(where, parsed.error));
    return;
  }

  const allowed = Object.fromEntries(LISTS.map(l => [l.field, parseList(inputs[l.field])]));
  const rows = parsed.jobs.map(([name, result]) => ({ name, result, ...judge(result, name, allowed) }));
  const names = new Set(parsed.jobs.map(([name]) => name));
  const unknown = LISTS
    .map(l => ({ input: l.input, names: allowed[l.field].filter(n => !names.has(n)) }))
    .filter(u => u.names.length > 0);

  // job별 로그: 입력값의 워크플로 명령 해석 방지를 위해 stop-commands 구간 안에서 출력
  const token = (newToken || crypto.randomUUID)();
  core.info(`::stop-commands::${token}`);
  for (const r of rows) {
    core.info(`${r.name}: ${r.result} (${r.passed ? '통과' : '실패'}, ${r.reason})`);
  }
  core.info(`::${token}::`);

  await core.summary
    .addHeading('check-needs', 3)
    .addTable([
      [{ data: 'job', header: true }, { data: '결과', header: true }, { data: '판정', header: true }],
      ...rows.map(r => [code(r.name), code(r.result), `${r.passed ? '통과' : '실패'} (${escapeHtml(r.reason)})`]),
    ])
    .write();

  // annotation: stop-commands 해제 뒤 출력. core가 메시지를 명령 데이터로 이스케이프
  for (const r of rows.filter(x => !x.passed)) {
    core.error(`job ${JSON.stringify(r.name)}: 결과 ${JSON.stringify(r.result)}, ${r.reason}`,
      { title: 'check-needs: 통과하지 못한 job' });
  }
  for (const u of unknown) {
    core.warning(`${u.input}에 집계 대상이 아닌 이름이 있습니다: ${u.names.map(n => JSON.stringify(n)).join(', ')}`,
      { title: 'check-needs: 허용 목록 확인 필요' });
  }

  core.setOutput('verdict', rows.every(r => r.passed) ? 'pass' : 'fail');
  core.setOutput('comment-body', unknown.length > 0 ? unknownBody(where, unknown) : '');
}

module.exports = run;
module.exports.buildKey = buildKey;
