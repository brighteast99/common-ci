// check-needs 단위 테스트: 가짜 core로 check.js 검증
// 실행: tests/check-needs/run.sh
'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const run = require('../../actions/check-needs/check.js');

const TOKEN = 'tok';
const REF = 'o/r/.github/workflows/ci.yml@refs/pull/1/merge';

// 가짜 core: 출력, annotation, 로그를 호출 순서대로 기록
function fakeCore() {
  const log = { outputs: {}, errors: [], warnings: [], info: [], order: [], summary: null };
  const summary = {
    rows: null,
    addHeading() { return this; },
    addTable(rows) { this.rows = rows; return this; },
    async write() { log.summary = this.rows; return this; },
  };
  return {
    log,
    core: {
      setOutput: (k, v) => { log.outputs[k] = v; },
      error: m => { log.errors.push(m); log.order.push('error'); },
      warning: m => { log.warnings.push(m); log.order.push('warning'); },
      info: m => { log.info.push(m); log.order.push(`info:${m}`); },
      setFailed: () => { throw new Error('check.js는 setFailed를 호출하지 않음'); },
      summary,
    },
  };
}

const needs = map => JSON.stringify(Object.fromEntries(
  Object.entries(map).map(([k, result]) => [k, { result, outputs: {} }])));

async function call(jobs, over = {}, ctx = {}) {
  const c = fakeCore();
  await run({
    core: c.core,
    inputs: { jobs, allowedSkips: '', allowedFailures: '', ...over },
    workflowRef: ctx.workflowRef ?? REF,
    job: ctx.job ?? 'all-green',
    newToken: () => TOKEN,
  });
  return c.log;
}

test('AC-1: 모든 job이 성공하면 통과', async () => {
  const r = await call(needs({ lint: 'success', test: 'success' }));
  assert.equal(r.outputs.verdict, 'pass');
  assert.equal(r.outputs['comment-body'], '');
  assert.equal(r.errors.length, 0);
});

test('AC-2: skipped는 skip 허용 목록에 있을 때만 통과', async () => {
  const jobs = needs({ lint: 'success', test: 'skipped' });
  assert.equal((await call(jobs, { allowedSkips: 'test' })).outputs.verdict, 'pass');
  assert.equal((await call(jobs)).outputs.verdict, 'fail');
});

test('AC-3: failure와 cancelled는 실패 허용 목록에 있을 때만 통과', async () => {
  const jobs = needs({ a: 'failure', b: 'cancelled', c: 'success' });
  assert.equal((await call(jobs, { allowedFailures: 'a b' })).outputs.verdict, 'pass');
  assert.equal((await call(jobs, { allowedFailures: 'a' })).outputs.verdict, 'fail');
  assert.equal((await call(jobs)).outputs.verdict, 'fail');
});

test('AC-4: 두 허용 목록은 서로를 대신하지 않음', async () => {
  assert.equal((await call(needs({ a: 'failure' }), { allowedSkips: 'a' })).outputs.verdict, 'fail');
  assert.equal((await call(needs({ a: 'skipped' }), { allowedFailures: 'a' })).outputs.verdict, 'fail');
});

test('AC-5: 알 수 없는 결과 값은 두 목록에 있어도 실패', async () => {
  const r = await call(needs({ a: 'neutral' }), { allowedSkips: 'a', allowedFailures: 'a' });
  assert.equal(r.outputs.verdict, 'fail');
});

test('AC-6: 쉼표, 공백, 줄바꿈 구분과 목록 미지정', async () => {
  const jobs = needs({ a: 'skipped', b: 'skipped', c: 'skipped' });
  assert.equal((await call(jobs, { allowedSkips: 'a, b\nc' })).outputs.verdict, 'pass');
  assert.equal((await call(jobs, { allowedSkips: undefined })).outputs.verdict, 'fail');
});

test('AC-7: 통과하지 못한 job의 error annotation과 모든 job의 로그, 실행 요약', async () => {
  const r = await call(needs({ ok: 'success', bad: 'failure', gone: 'skipped' }));
  assert.equal(r.outputs.verdict, 'fail');
  assert.equal(r.errors.length, 2);
  assert.match(r.errors.find(e => e.includes('"bad"')), /"failure"/);
  assert.match(r.errors.find(e => e.includes('"gone"')), /"skipped"/);
  const lines = r.info.slice(1, -1);
  assert.deepEqual(lines.map(l => l.split(':')[0]), ['ok', 'bad', 'gone']);
  assert.match(lines[0], /success \(통과/);
  assert.match(lines[1], /failure \(실패/);
  assert.equal(r.summary.length, 4);
  assert.deepEqual(r.summary.slice(1).map(row => row[0]), ['<code>ok</code>', '<code>bad</code>', '<code>gone</code>']);
  assert.match(r.summary[2][2], /^실패/);
});

test('AC-8: 잘못된 결과 맵 입력은 판정 없이 invalid와 입력 오류 안내', async () => {
  const cases = ['', '   ', '{}', '[]', 'not json', 'null', JSON.stringify({ a: { result: 'success' }, b: { outputs: {} } })];
  for (const jobs of cases) {
    const r = await call(jobs);
    assert.equal(r.outputs.verdict, 'invalid', jobs);
    assert.equal(r.errors.length, 1, jobs);
    assert.match(r.outputs['comment-body'], /결과 맵 입력 오류/, jobs);
    assert.match(r.outputs['comment-body'], /\$\{\{ toJSON\(needs\) \}\}/, jobs);
    assert.equal(r.summary, null, jobs);
  }
  assert.match((await call(JSON.stringify({ a: {} }))).errors[0], /"a"/);
});

test('AC-9: 입력값이 명령으로 실행되거나 해석되지 않음', async () => {
  const probe = path.join(os.tmpdir(), `check-needs-probe-${process.pid}`);
  fs.rmSync(probe, { force: true });
  const evil = `$(touch ${probe})`;
  const jobs = JSON.stringify({ [evil]: { result: 'failure' }, '::error::x': { result: '::warning::y' } });
  const r = await call(jobs, { allowedSkips: `::error::ghost,${evil}` });
  assert.equal(fs.existsSync(probe), false);
  // job별 로그는 stop-commands 구간 안, annotation은 구간 해제 뒤
  assert.equal(r.info[0], `::stop-commands::${TOKEN}`);
  assert.equal(r.info[r.info.length - 1], `::${TOKEN}::`);
  assert.ok(r.info.slice(1, -1).some(l => l.startsWith('::error::x')));
  const resumed = r.order.indexOf(`info:::${TOKEN}::`);
  assert.ok(r.order.findIndex(o => o === 'error' || o === 'warning') > resumed);
  // 실행 요약과 코멘트의 입력값은 HTML 이스케이프 후 <code>
  assert.equal(r.summary[1][0], `<code>${evil}</code>`);
  assert.match(r.outputs['comment-body'], /> - \\:\\:error\\:\\:ghost\n> - \\\$\\\(touch\n/);
});

test('AC-9: HTML과 표 구분자가 들어간 값은 이스케이프', async () => {
  const r = await call(needs({ 'a|<b>': 'success' }));
  assert.equal(r.summary[1][0], '<code>a&#124;&lt;b&gt;</code>');
});

test('AC-9: action.yml은 입력을 env로만 전달', () => {
  const yml = fs.readFileSync(path.join(__dirname, '../../actions/check-needs/action.yml'), 'utf8');
  const uses = yml.split('\n').filter(line => line.includes('inputs.'));
  assert.ok(uses.length > 0);
  for (const line of uses) {
    assert.match(line, /^\s+CHECK_NEEDS_[A-Z_]+: \$\{\{ inputs\.[a-z-]+ \}\}$/, line);
  }
});

test('AC-10: 집계 대상이 아닌 이름은 warning과 안내 본문만 남기고 판정에 쓰지 않음', async () => {
  const ok = await call(needs({ a: 'success' }), { allowedSkips: 'ghost' });
  assert.equal(ok.outputs.verdict, 'pass');
  assert.equal(ok.warnings.length, 1);
  assert.match(ok.warnings[0], /allowed-skips.*"ghost"/);
  assert.match(ok.outputs['comment-body'], /> `allowed-skips`에 `needs`에 포함되지 않은 항목이 있습니다\.\n>\n> - ghost\n/);

  const bad = await call(needs({ a: 'failure' }), { allowedSkips: 'ghost' });
  assert.equal(bad.outputs.verdict, 'fail');
  assert.equal(bad.warnings.length, 1);
});

test('AC-14: 워크플로 경로와 job ID로 key 구분', async () => {
  const key = (workflowRef, job) => run.buildKey(workflowRef, job);
  assert.equal(key(REF, 'all-green'), 'check-needs/.github/workflows/ci.yml/all-green');
  assert.notEqual(key(REF, 'all-green'), key('o/r/.github/workflows/other.yml@refs/heads/main', 'all-green'));
  assert.notEqual(key(REF, 'all-green'), key(REF, 'gate'));
  // pr-comment key에 쓸 수 없는 문자 치환
  assert.match(key('o/r/.github/workflows/my wf.yml@refs/heads/a', 'j'), /^[A-Za-z0-9._/-]+$/);
  const r = await call(needs({ a: 'success' }), {}, { job: 'gate' });
  assert.equal(r.outputs['comment-key'], 'check-needs/.github/workflows/ci.yml/gate');
});
