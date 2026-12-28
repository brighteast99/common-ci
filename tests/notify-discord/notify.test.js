// notify-discord 단위 테스트: 가짜 fetch·시계·core로 notify.js 검증
// 실행: tests/notify-discord/run.sh
'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const run = require('../../actions/notify-discord/notify.js');

const TOKEN = 'to-ken_AbC123';
const WEBHOOK = `https://discord.com/api/webhooks/123456/${TOKEN}`;
const ACTION_YML = path.join(__dirname, '../../actions/notify-discord/action.yml');
const TYPE = { actionRow: 1, button: 2, text: 10, container: 17, collapsible: 24 };

const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'notify-discord-'));
test.after(() => fs.rmSync(dir, { recursive: true, force: true }));
let fileCount = 0;
function file(content) {
  const name = path.join(dir, `${fileCount++}.md`);
  fs.writeFileSync(name, content);
  return name;
}

const respond = (status, body = {}, headers = {}) =>
  new Response(status === 204 ? null : JSON.stringify(body), { status, headers });
const saved = () => respond(200, { id: '1' });
const refused = () => { throw Object.assign(new TypeError('fetch failed'), { cause: { code: 'ECONNREFUSED' } }); };

function fakeCore() {
  const log = { info: [], warnings: [], failed: [], secrets: [] };
  const core = {
    info: m => log.info.push(m),
    warning: m => log.warnings.push(m),
    setFailed: m => log.failed.push(m),
    setSecret: m => log.secrets.push(m),
  };
  return { core, log };
}

// steps: 요청 순서대로 실행할 응답 함수. 마지막 함수는 이후 요청에도 반복
async function call({ steps = [saved], repository = 'octo/app', elapsedMs = 0, ...over } = {}) {
  const { core, log } = fakeCore();
  const requests = [];
  const waits = [];
  let clock = 0;
  await run({
    core,
    repository,
    inputs: { webhookUrl: WEBHOOK, title: '제목', body: '', status: 'info', details: '', buttons: '', ...over },
    fetch: async (url, options) => {
      const step = steps[Math.min(requests.length, steps.length - 1)];
      requests.push({ url, options, payload: JSON.parse(options.body) });
      clock += elapsedMs;
      return step(options);
    },
    sleep: async ms => { waits.push(ms); clock += ms; },
    now: () => clock,
  });
  const payload = requests[0] && requests[0].payload;
  const container = payload && payload.components[0];
  const parts = container && container.components;
  const find = type => parts.find(c => c.type === type);
  return { log, requests, waits, clock, payload, container, parts, find };
}

function allText(component) {
  if (component.type === TYPE.text) return component.content;
  const children = [...(component.components || []), ...(component.items || [])];
  return children.map(allText).join('');
}

test('AC-1: 제목만 지정하면 레포 이름과 제목만 담아 한 번 전송', async () => {
  const r = await call();
  assert.equal(r.requests.length, 1);
  assert.equal(r.requests[0].url, `https://discord.com/api/v10/webhooks/123456/${TOKEN}?wait=true&with_components=true`);
  assert.equal(r.requests[0].options.method, 'POST');
  assert.equal(r.payload.flags, 32768);
  assert.equal(r.container.type, TYPE.container);
  assert.deepEqual(r.parts, [
    { type: TYPE.text, content: '## octo/app' },
    { type: TYPE.text, content: '### 제목' },
  ]);
  assert.deepEqual(r.log.failed, []);
  assert.deepEqual(r.log.warnings, []);
});

test('AC-1: 저장 확인이 없는 응답은 실패', async () => {
  const r = await call({ steps: [() => respond(204)] });
  assert.equal(r.log.failed.length, 1);
});

test('AC-2: 잘못된 입력은 요청 없이 실패', async () => {
  const cases = {
    '빈 제목': { title: ' \n' },
    '잘못된 상태': { status: 'error' },
    '상속된 속성 이름의 상태': { status: 'constructor' },
    '구분 기호 없는 상세 항목': { details: 'a.md' },
    '이름이 빈 상세 항목': { details: '| a.md' },
    '값이 빈 버튼': { buttons: '로그 |' },
    '버튼 여섯 개': { buttons: 'b | https://a.test\n'.repeat(6) },
    'javascript 주소': { buttons: 'b | javascript:alert(1)' },
    '주소가 아닌 값': { buttons: 'b | a.test' },
    '긴 주소': { buttons: `b | https://a.test/${'x'.repeat(512)}` },
  };
  for (const [name, over] of Object.entries(cases)) {
    const r = await call(over);
    assert.equal(r.requests.length, 0, name);
    assert.equal(r.log.failed.length, 1, name);
  }
});

test('AC-3: 요약은 제목 아래, 상세 항목은 지정한 순서대로 접힌 상태', async () => {
  const r = await call({ body: '**요약**', details: `가 | ${file('내용 1')}\n나 | ${file(' \n')}` });
  assert.equal(r.parts[1].content, '### 제목\n**요약**');
  const { items } = r.find(TYPE.collapsible);
  assert.deepEqual(items.map(i => i.label), ['가', '나']);
  assert.ok(items.every(i => !i.expanded));
  assert.equal(allText(items[0]), '내용 1');
  assert.equal(allText(items[1]), '내용이 없습니다.');
});

test('AC-4: 링크 버튼은 메시지의 맨 아래에 지정한 순서대로 표시', async () => {
  const r = await call({
    details: `가 | ${file('x')}`,
    buttons: '실행 로그 확인 | https://a.test/1\ncode scanning 확인 | https://a.test/2?q=is%3Aopen',
  });
  const row = r.parts.at(-1);
  assert.equal(row.type, TYPE.actionRow);
  assert.deepEqual(row.components, [
    { type: TYPE.button, style: 5, label: '실행 로그 확인', url: 'https://a.test/1' },
    { type: TYPE.button, style: 5, label: 'code scanning 확인', url: 'https://a.test/2?q=is%3Aopen' },
  ]);
});

test('AC-4: 버튼은 다섯 개까지 표시', async () => {
  const r = await call({ buttons: 'b | https://a.test\n'.repeat(5) });
  assert.deepEqual(r.log.failed, []);
  assert.equal(r.find(TYPE.actionRow).components.length, 5);
});

test('AC-5: 상태마다 다른 강조 색', async () => {
  const colors = [];
  for (const status of ['success', 'failure', 'warning', 'info']) {
    colors.push((await call({ status })).container.accent_color);
  }
  assert.equal(new Set(colors).size, 4);
  assert.match(fs.readFileSync(ACTION_YML, 'utf8'), /\n  status:\n(?: {4}.*\n)* {4}default: info\n/);
});

test('AC-6: 길이 제한을 넘는 상세 내용과 요약 자르기', async () => {
  const total = r => allText(r.container).length;
  const NOTE = /길어서 잘렸습니다/;

  // 짧은 항목은 유지하고 긴 항목끼리 똑같이 배분
  const long = await call({
    details: `긴1 | ${file('가'.repeat(9000))}\n짧은 | ${file('짧은 내용')}\n긴2 | ${file('나'.repeat(5000))}`,
  });
  const [a, b, c] = long.find(TYPE.collapsible).items.map(allText);
  assert.ok(total(long) <= 4000 && total(long) > 3900, `길이 ${total(long)}`);
  assert.equal(b, '짧은 내용');
  assert.ok(Math.abs(a.length - c.length) <= 1);
  assert.match(a, NOTE);
  assert.match(c, NOTE);
  assert.equal(long.log.warnings.length, 2);

  // 상세 내용을 최소로 줄여도 넘으면 요약 자르기
  const body = await call({
    body: '다'.repeat(9000),
    details: Array.from({ length: 10 }, (_, i) => `${i} | ${file('라'.repeat(500))}`).join('\n'),
  });
  assert.ok(total(body) <= 4000, `길이 ${total(body)}`);
  assert.match(body.parts[1].content, NOTE);
  for (const item of body.find(TYPE.collapsible).items) assert.match(allText(item), NOTE);
  assert.equal(body.log.warnings.length, 11);

  // 요약이 들어가면 상세 내용만 자름
  const keep = await call({ body: '마'.repeat(3000), details: `a | ${file('바'.repeat(3000))}` });
  assert.ok(total(keep) <= 4000);
  assert.doesNotMatch(keep.parts[1].content, NOTE);

  // 열린 코드 블록 닫기, 이모지의 서로게이트 쌍 유지
  const fenced = await call({ details: `a | ${file('```\n' + '😀'.repeat(5000) + '\n```')}` });
  const text = allText(fenced.find(TYPE.collapsible));
  assert.ok(total(fenced) <= 4000);
  assert.equal((text.split('```').length - 1) % 2, 0);
  assert.doesNotMatch(text, /[\ud800-\udbff](?![\udc00-\udfff])/);
});

test('AC-6: 긴 제목과 이름 자르기', async () => {
  const r = await call({
    title: '가'.repeat(300),
    details: `${'나'.repeat(150)} | ${file('x')}`,
    buttons: `${'다'.repeat(100)} | https://a.test`,
  });
  assert.equal(r.parts[1].content.length, '### '.length + 256);
  assert.match(r.parts[1].content, /…$/);
  assert.equal(r.find(TYPE.collapsible).items[0].label.length, 100);
  assert.equal(r.find(TYPE.actionRow).components[0].label.length, 80);
  assert.equal(r.log.warnings.length, 3);
  assert.deepEqual(r.log.failed, []);
});

test('AC-7: 상세 항목 12개는 10개만 표시하고 생략한 수 안내', async () => {
  const content = file('x');
  const r = await call({ details: Array.from({ length: 12 }, (_, i) => `항목 ${i} | ${content}`).join('\n') });
  assert.equal(r.find(TYPE.collapsible).items.length, 10);
  assert.match(r.parts.at(-1).content, /외 2개/);
  assert.equal(r.log.warnings.length, 1);
  assert.deepEqual(r.log.failed, []);
});

test('AC-8: 웹훅 주소가 비어 있으면 요청 없이 경고 후 성공', async () => {
  for (const webhookUrl of ['', ' \n', undefined]) {
    const r = await call({ webhookUrl });
    assert.equal(r.requests.length, 0);
    assert.equal(r.log.warnings.length, 1);
    assert.deepEqual(r.log.failed, []);
  }
});

test('AC-9: Discord 웹훅 주소가 아니면 요청 없이 실패', async () => {
  const wrong = [
    `https://example.com/api/webhooks/1/${TOKEN}`,
    `https://discord.com.example.com/api/webhooks/1/${TOKEN}`,
    `https://discord.com@example.com/api/webhooks/1/${TOKEN}`,
    WEBHOOK.replace('https', 'http'),
    `${WEBHOOK}/slack`,
    'https://discord.com/api/webhooks/123456',
  ];
  for (const webhookUrl of wrong) {
    const r = await call({ webhookUrl });
    assert.equal(r.requests.length, 0, webhookUrl);
    assert.equal(r.log.failed.length, 1, webhookUrl);
  }
  const right = [`${WEBHOOK}\n`, WEBHOOK.replace('/api/', '/api/v10/'), WEBHOOK.replace('discord.com', 'discordapp.com')];
  for (const webhookUrl of right) assert.deepEqual((await call({ webhookUrl })).log.failed, [], webhookUrl);
});

test('AC-10: 일시적인 오류는 다시 시도하여 성공', async () => {
  const cases = {
    '서버 오류': [() => respond(503), [1000]],
    '연결 실패': [refused, [1000]],
    '요청 한도(본문)': [() => respond(429, { retry_after: 2.5 }), [2500]],
    '요청 한도(헤더)': [() => new Response('limited', { status: 429, headers: { 'retry-after': '3' } }), [3000]],
  };
  for (const [name, [step, waits]] of Object.entries(cases)) {
    const r = await call({ steps: [step, saved] });
    assert.equal(r.requests.length, 2, name);
    assert.deepEqual(r.waits, waits, name);
    assert.deepEqual(r.log.failed, [], name);
  }
});

test('AC-11: 계속되는 오류, 거절, 긴 대기 시간은 실패', async () => {
  const down = await call({ steps: [() => respond(500)] });
  assert.equal(down.requests.length, 4);
  assert.deepEqual(down.waits, [1000, 2000, 4000]);
  assert.match(down.log.failed[0], /HTTP 500/);

  const gone = await call({ steps: [() => respond(404, { message: 'Unknown Webhook', code: 10015 })] });
  assert.equal(gone.requests.length, 1);
  assert.match(gone.log.failed[0], /Unknown Webhook.*10015.*삭제/);

  const invalid = await call({ steps: [() => respond(400, { message: 'Invalid Form Body', code: 50035, errors: { components: 'x' } })] });
  assert.equal(invalid.requests.length, 1);
  assert.match(invalid.log.failed[0], /Invalid Form Body.*components/);

  const limited = await call({ steps: [() => respond(429, { retry_after: 600 })] });
  assert.equal(limited.requests.length, 1);
  assert.deepEqual(limited.waits, []);
  assert.match(limited.log.failed[0], /HTTP 429.*600초/);

  // 요청마다 시간이 걸려도 전체 시간 제한 유지
  const slow = await call({ steps: [() => respond(429, { retry_after: 40 })], elapsedMs: 15000 });
  assert.ok(slow.clock <= 120000, `${slow.clock}ms`);
  assert.equal(slow.log.failed.length, 1);
});

test('AC-11: 응답이 없는 요청은 시간 제한으로 중단하고 다시 시도', async t => {
  const timeouts = [];
  t.mock.method(AbortSignal, 'timeout', ms => {
    timeouts.push(ms);
    return AbortSignal.abort(new DOMException('timed out', 'TimeoutError'));
  });
  const hang = ({ signal }) => { signal.throwIfAborted(); };
  const r = await call({ steps: [hang] });
  assert.deepEqual(timeouts, [15000, 15000, 15000, 15000]);
  assert.match(r.log.failed[0], /응답 시간 초과, 4회 시도/);

  // 남은 전체 시간이 15초보다 짧으면 그 시간까지만 대기
  timeouts.length = 0;
  await call({ steps: [() => respond(429, { retry_after: 33 })], elapsedMs: 15000 });
  assert.deepEqual(timeouts, [15000, 15000, 14000]);
});

test('AC-11: 리디렉션은 따라가지 않고 실패', async () => {
  const r = await call({ steps: [() => respond(302, {}, { location: 'https://example.com/' })] });
  assert.equal(r.requests.length, 1);
  assert.equal(r.requests[0].options.redirect, 'manual');
  assert.match(r.log.failed[0], /HTTP 302/);
});

test('AC-12: 멘션 형식의 문자열이 있어도 호출 차단', async () => {
  const text = '@everyone <@123> <@&456>';
  const r = await call({ title: text, body: text, details: `a | ${file(text)}` });
  assert.deepEqual(r.payload.allowed_mentions, { parse: [] });
});

test('AC-13: 로그와 annotation에 웹훅 주소와 토큰이 없음', async () => {
  const cases = [
    {},
    { steps: [() => respond(404, { message: `Unknown ${TOKEN}` })] },
    { steps: [refused] },
    { steps: [() => { throw new Error(`failed: ${WEBHOOK}`); }] },
    { webhookUrl: `https://example.com/${TOKEN}` },
  ];
  for (const over of cases) {
    const { log } = await call(over);
    const output = [...log.info, ...log.warnings, ...log.failed].join('\n');
    assert.ok(output.length > 0);
    assert.ok(!output.includes(TOKEN), output);
    assert.ok(log.secrets.length > 0);
  }
});

test('AC-14: 레포 이름과 제목은 서식 없이 글자 그대로 표시', async () => {
  const r = await call({ repository: 'octo/my_app_x', title: '*a* _b_ `c`\n[d](e) \\' });
  assert.equal(r.parts[0].content, '## octo/my\\_app\\_x');
  assert.equal(r.parts[1].content, '### \\*a\\* \\_b\\_ \\`c\\` \\[d\\]\\(e\\) \\\\');
});

test('AC-14: action.yml의 스크립트는 환경 변수의 입력을 실행하지 않고 그대로 전송', async () => {
  const yml = fs.readFileSync(ACTION_YML, 'utf8');
  const script = yml.split('script: |\n')[1];
  assert.doesNotMatch(script, /\$\{\{/);

  // 입력 이름과 환경 변수의 연결: env 블록에서 추출
  const names = Object.fromEntries(
    [...yml.matchAll(/^ +(NOTIFY_DISCORD_[A-Z_]+): \$\{\{ inputs\.([a-z-]+) \}\}$/gm)].map(m => [m[2], m[1]]));
  const declared = [...yml.split('\nruns:')[0].matchAll(/^ {2}([a-z-]+):$/gm)].map(m => m[1]);
  assert.deepEqual(Object.keys(names), declared);
  assert.equal((yml.match(/inputs\./g) || []).length, declared.length);

  const marker = path.join(dir, 'pwned');
  const hostile = `$(touch ${marker}) \`touch ${marker}\` \${{ github.token }}`;
  const values = {
    'webhook-url': WEBHOOK,
    title: 'T',
    body: hostile,
    status: 'failure',
    details: `${hostile} | ${file(hostile)}`,
    buttons: `${hostile} | https://a.test/$(id)`,
  };
  const env = { ACTION_PATH: path.dirname(ACTION_YML), GITHUB_REPOSITORY: 'octo/app' };
  for (const [name, value] of Object.entries(values)) env[names[name]] = value;

  const { core, log } = fakeCore();
  const original = { env: process.env, fetch: globalThis.fetch };
  let payload;
  process.env = { ...original.env, ...env };
  globalThis.fetch = async (_, options) => { payload = JSON.parse(options.body); return saved(); };
  try {
    const AsyncFunction = (async () => {}).constructor;
    await new AsyncFunction('require', 'core', script)(require, core);
  } finally {
    process.env = original.env;
    globalThis.fetch = original.fetch;
  }

  assert.deepEqual(log.failed, []);
  assert.ok(!fs.existsSync(marker));
  const [header, title, collapsible, row] = payload.components[0].components;
  assert.equal(header.content, '## octo/app');
  assert.equal(title.content, `### T\n${hostile}`);
  assert.equal(collapsible.items[0].label, hostile.slice(0, 99) + (hostile.length > 100 ? '…' : hostile.slice(99)));
  assert.equal(allText(collapsible), hostile);
  assert.equal(row.components[0].url, 'https://a.test/$(id)');
});

test('AC-15: 파일 내용은 그대로 표시하고 마지막 구분 기호로 이름과 값 분리', async () => {
  const content = '"따옴표" \'작은따옴표\' `역따옴표`\n둘째 줄 \\ {"a": 1}';
  const r = await call({ details: `\na | b | ${file(content)}\r\n\n  c  |  ${file('x')}  \n` });
  const { items } = r.find(TYPE.collapsible);
  assert.deepEqual(items.map(i => i.label), ['a | b', 'c']);
  assert.equal(allText(items[0]), content);
});

test('AC-16: 상세 파일이 없어도 안내 문구와 함께 전송', async () => {
  const r = await call({ details: `없음 | ${path.join(dir, 'none.md')}\n있음 | ${file('내용')}` });
  const { items } = r.find(TYPE.collapsible);
  assert.equal(allText(items[0]), '내용을 읽지 못했습니다.');
  assert.equal(allText(items[1]), '내용');
  assert.equal(r.log.warnings.length, 1);
  assert.deepEqual(r.log.failed, []);
});
