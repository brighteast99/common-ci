// notify-discord 본체: action.yml의 github-script가 require로 실행
//
// - 순서: 입력 검증 → 메시지 구성 → 전송. 검증 실패 시 요청 없이 종료
// - 메시지 형식: Discord 레이아웃 컴포넌트(Components V2). content·embeds와 병용 불가
'use strict';

const fs = require('fs');

// 허용 형식: API 버전 경로, 구 도메인, 테스트 클라이언트 도메인 포함
const WEBHOOK_PATTERN =
  /^https:\/\/(?:(?:ptb|canary)\.)?discord(?:app)?\.com\/api\/(?:v\d+\/)?webhooks\/(\d+)\/([\w-]+)\/?$/;

const COLORS = { success: 0x57f287, failure: 0xed4245, warning: 0xfee75c, info: 0x5865f2 };

// Discord 컴포넌트 종류와 메시지 플래그
const TYPE = { actionRow: 1, button: 2, text: 10, container: 17, collapsible: 24 };
const LINK_STYLE = 5;
const IS_COMPONENTS_V2 = 1 << 15;

// Discord 제한. MAX_TITLE만 이 액션이 정한 값
const MAX_TEXT = 4000;
const MAX_DETAILS = 10;
const MAX_DETAIL_NAME = 100;
const MAX_BUTTONS = 5;
const MAX_BUTTON_NAME = 80;
const MAX_BUTTON_URL = 512;
const MAX_TITLE = 256;

const FENCE = '```';
const TRUNCATED_NOTE = '\n… (길어서 잘렸습니다)';
// 상세 항목의 최소 길이: 닫는 코드 블록 표시와 잘림 표시가 들어갈 자리
const MIN_DETAIL = `\n${FENCE}`.length + TRUNCATED_NOTE.length;

const MAX_ATTEMPTS = 4;
const REQUEST_TIMEOUT_MS = 15_000;
const TOTAL_TIMEOUT_MS = 110_000;

class InputError extends Error {}

/** 앞에서부터 limit 이하로 자르기. 코드 포인트 경계 유지, 길이는 UTF-16 단위 */
function take(text, limit) {
  let kept = '';
  for (const point of text) {
    if (kept.length + point.length > limit) break;
    kept += point;
  }
  return kept;
}

/** 글 자르기: 열린 코드 블록을 닫고 잘림 표시 추가 */
function truncateText(text, limit) {
  if (text.length <= limit) return text;
  let kept = take(text, Math.max(0, limit - MIN_DETAIL));
  if ((kept.split(FENCE).length - 1) % 2 === 1) kept += `\n${FENCE}`;
  return kept + TRUNCATED_NOTE;
}

/** 이름 자르기: 넘으면 warning과 함께 끝에 … 표시 */
function truncateName(name, limit, label, core) {
  if (name.length <= limit) return name;
  core.warning(`${label}이 ${limit}자를 넘어 잘랐습니다: ${take(name, 40)}…`);
  return `${take(name, limit - 1)}…`;
}

const escapeMarkdown = text => text.replace(/[\\*_~`|<>[\]()#]/g, '\\$&');

/** `이름 | 값` 줄 목록 해석. 구분 기준은 마지막 `|` */
function parsePairs(input, label) {
  const pairs = [];
  (input || '').split(/\r?\n/).forEach((line, index) => {
    if (!line.trim()) return;
    const at = line.lastIndexOf('|');
    const name = at < 0 ? '' : line.slice(0, at).trim();
    const value = at < 0 ? '' : line.slice(at + 1).trim();
    if (!name || !value) {
      throw new InputError(`${label}의 ${index + 1}번째 줄이 '이름 | 값' 형식이 아닙니다: ${line.trim()}`);
    }
    pairs.push({ name, value });
  });
  return pairs;
}

function checkButtonUrl({ name, value }) {
  let protocol;
  try {
    protocol = new URL(value).protocol;
  } catch {
    protocol = '';
  }
  if (protocol !== 'http:' && protocol !== 'https:') {
    throw new InputError(`buttons의 주소는 http 또는 https 주소여야 합니다. 버튼: ${name}`);
  }
  if (value.length > MAX_BUTTON_URL) {
    throw new InputError(`buttons의 주소는 ${MAX_BUTTON_URL}자 이하여야 합니다. 버튼: ${name}`);
  }
}

/** 입력 검증과 해석. 문제가 있으면 InputError */
function parseInputs(inputs) {
  // 제목의 줄바꿈: 제목 서식이 첫 줄에서 끝나지 않도록 공백으로 변환
  const title = (inputs.title || '').trim().replace(/\s*[\r\n]+\s*/g, ' ');
  if (!title) throw new InputError('title이 비어 있습니다.');
  if (!Object.hasOwn(COLORS, inputs.status)) {
    throw new InputError(
      `status는 ${Object.keys(COLORS).join(', ')} 중 하나여야 합니다. 입력값: ${JSON.stringify(inputs.status)}`);
  }
  const details = parsePairs(inputs.details, 'details');
  const buttons = parsePairs(inputs.buttons, 'buttons');
  if (buttons.length > MAX_BUTTONS) {
    throw new InputError(`buttons는 ${MAX_BUTTONS}개까지 지정할 수 있습니다. 지정한 개수: ${buttons.length}`);
  }
  buttons.forEach(checkButtonUrl);
  return { title, body: (inputs.body || '').trim(), status: inputs.status, details, buttons };
}

/** 상세 파일 읽기. 실패해도 알림을 보내기 위해 안내 문구로 대체 */
function readDetail({ name, value }, core) {
  let content;
  try {
    content = fs.readFileSync(value, 'utf8').trim();
  } catch (e) {
    core.warning(`details의 파일을 읽지 못했습니다. 항목: ${name}, 파일: ${value}, 원인: ${e.code || e.message}`);
    return '내용을 읽지 못했습니다.';
  }
  return content || '내용이 없습니다.';
}

/** 길이 배분: 짧은 글은 전부, 긴 글은 남은 길이를 똑같이 나눈 값 */
function allocate(lengths, total) {
  const limits = new Array(lengths.length);
  const order = lengths.map((_, i) => i).sort((a, b) => lengths[a] - lengths[b]);
  let rest = total;
  order.forEach((index, done) => {
    limits[index] = Math.min(lengths[index], Math.floor(rest / (order.length - done)));
    rest -= limits[index];
  });
  return limits;
}

function buildMessage({ repository, input, core }) {
  const { status, buttons } = input;
  const details = input.details.slice(0, MAX_DETAILS);
  const omitted = input.details.length - details.length;

  const header = `## ${escapeMarkdown(repository)}`;
  const title = `### ${escapeMarkdown(truncateName(input.title, MAX_TITLE, '제목', core))}`;
  const omittedNote = omitted ? `외 ${omitted}개 항목은 표시하지 않았습니다.` : '';
  if (omitted) core.warning(`details는 ${MAX_DETAILS}개까지 표시할 수 있어 ${omitted}개를 표시하지 않았습니다.`);

  const contents = details.map(detail => readDetail(detail, core));

  // 자르는 순서: 상세 내용, 요약. 요약에는 상세 항목의 최소 길이를 뺀 나머지를 모두 허용
  let room = MAX_TEXT - header.length - title.length - omittedNote.length;
  const reserved = contents.reduce((sum, text) => sum + Math.min(text.length, MIN_DETAIL), 0);
  const body = input.body && truncateText(input.body, room - reserved - 1);
  if (body !== input.body) core.warning(`body가 ${input.body.length}자로 길이 제한을 넘어 잘랐습니다.`);
  if (body) room -= body.length + 1;

  const limits = allocate(contents.map(text => text.length), room);
  const items = details.map(({ name }, i) => {
    const content = truncateText(contents[i], limits[i]);
    if (content !== contents[i]) {
      core.warning(`details의 내용이 ${contents[i].length}자로 길이 제한을 넘어 잘랐습니다. 항목: ${name}`);
    }
    return {
      label: truncateName(name, MAX_DETAIL_NAME, 'details의 이름', core),
      components: [{ type: TYPE.text, content }],
    };
  });

  const components = [
    { type: TYPE.text, content: header },
    { type: TYPE.text, content: body ? `${title}\n${body}` : title },
  ];
  if (items.length) components.push({ type: TYPE.collapsible, items });
  if (omittedNote) components.push({ type: TYPE.text, content: omittedNote });
  if (buttons.length) {
    components.push({
      type: TYPE.actionRow,
      components: buttons.map(({ name, value }) => ({
        type: TYPE.button,
        style: LINK_STYLE,
        label: truncateName(name, MAX_BUTTON_NAME, 'buttons의 이름', core),
        url: value,
      })),
    });
  }

  return {
    flags: IS_COMPONENTS_V2,
    // 도구 출력에 섞인 @everyone 등의 호출 방지
    allowed_mentions: { parse: [] },
    components: [{ type: TYPE.container, accent_color: COLORS[status], components }],
  };
}

/** 전송 한 번. 결과: { ok } 또는 { reason, retry, waitMs? } */
async function attempt({ fetch, url, payload, timeoutMs }) {
  let response;
  let text;
  try {
    response = await fetch(url, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: payload,
      redirect: 'manual',
      signal: AbortSignal.timeout(timeoutMs),
    });
    // wait=true의 200: Discord가 메시지를 저장한 뒤 보내는 응답
    if (response.status === 200) return { ok: true };
    text = await response.text();
  } catch (e) {
    if (e.name === 'TimeoutError') return { reason: '응답 시간 초과', retry: true };
    return { reason: `연결 실패(${(e.cause && e.cause.code) || e.message})`, retry: true };
  }

  let data;
  try {
    data = JSON.parse(text) || {};
  } catch {
    data = {};
  }
  const { status } = response;
  const detail = data.message ? `, ${data.message}${data.code ? ` (코드 ${data.code})` : ''}` : '';
  // 400의 errors: 거절된 필드의 위치와 이유
  const errors = data.errors ? `, ${take(JSON.stringify(data.errors), 500)}` : '';
  const hint = status === 401 || status === 404 ? '. 웹훅이 삭제되었거나 주소가 잘못되었는지 확인하세요.' : '';
  const result = { reason: `HTTP ${status}${detail}${errors}${hint}`, retry: status === 429 || status >= 500 };
  if (status === 429) {
    const seconds = Number(data.retry_after ?? response.headers.get('retry-after'));
    if (seconds > 0) result.waitMs = Math.ceil(seconds * 1000);
  }
  return result;
}

/** 재시도를 포함한 전송. 성공하면 null, 실패하면 원인 반환 */
async function send({ fetch, sleep, now, core, id, token, message }) {
  const url = `https://discord.com/api/v10/webhooks/${id}/${token}?wait=true&with_components=true`;
  const payload = JSON.stringify(message);
  const deadline = now() + TOTAL_TIMEOUT_MS;
  for (let count = 1; ; count++) {
    const timeoutMs = Math.min(REQUEST_TIMEOUT_MS, deadline - now());
    const result = await attempt({ fetch, url, payload, timeoutMs });
    if (result.ok) return null;
    // 연결 오류 문구에 섞인 요청 주소의 노출 방지: 시크릿 마스킹과 별도로 적용
    result.reason = result.reason.replaceAll(token, '***');
    if (!result.retry) return result.reason;
    if (count === MAX_ATTEMPTS) return `${result.reason}, ${count}회 시도`;
    const waitMs = result.waitMs ?? 1000 * 2 ** (count - 1);
    if (now() + waitMs >= deadline) {
      return `${result.reason}, 재시도 대기 시간 ${Math.ceil(waitMs / 1000)}초가 제한 시간을 넘음`;
    }
    core.info(`전송하지 못해 ${waitMs / 1000}초 뒤 다시 시도합니다. 원인: ${result.reason}`);
    await sleep(waitMs);
  }
}

/**
 * @param {object} p
 * @param {object} p.core          @actions/core
 * @param {string} p.repository    <owner>/<repo>
 * @param {{webhookUrl: string, title: string, body: string, status: string, details: string, buttons: string}} p.inputs
 * @param {typeof fetch} [p.fetch]                테스트용 전송 대체
 * @param {(ms: number) => Promise<void>} [p.sleep]  테스트용 대기 대체
 * @param {() => number} [p.now]                  테스트용 시계 대체
 */
async function run({
  core, repository, inputs,
  fetch = globalThis.fetch, sleep = ms => new Promise(resolve => { setTimeout(resolve, ms); }), now = Date.now,
}) {
  const webhookUrl = (inputs.webhookUrl || '').trim();
  if (!webhookUrl) {
    core.warning('webhook-url이 비어 있어 알림을 보내지 않았습니다. 시크릿이 등록되어 있는지, 이 실행이 시크릿을 읽을 수 있는지 확인하세요.');
    return;
  }
  core.setSecret(webhookUrl);
  const match = WEBHOOK_PATTERN.exec(webhookUrl);
  if (!match) {
    core.setFailed('webhook-url이 Discord 웹훅 주소가 아닙니다. 형식: https://discord.com/api/webhooks/<id>/<token>');
    return;
  }
  const [, id, token] = match;
  core.setSecret(token);

  let input;
  try {
    input = parseInputs(inputs);
  } catch (e) {
    if (!(e instanceof InputError)) throw e;
    core.setFailed(e.message);
    return;
  }

  const message = buildMessage({ repository, input, core });
  const failure = await send({ fetch, sleep, now, core, id, token, message });
  if (failure) {
    core.setFailed(`Discord 알림을 보내지 못했습니다. 원인: ${failure}`);
    return;
  }
  core.info('Discord 알림을 보냈습니다.');
}

module.exports = run;
