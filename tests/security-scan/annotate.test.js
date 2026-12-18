const test = require('node:test');
const assert = require('node:assert');
const fs = require('fs');
const os = require('os');
const path = require('path');
const { toAnnotations, run } = require('../../actions/security-scan/annotate.js');

const sarif = {
  runs: [{
    results: [
      {
        ruleId: 'zizmor/template-injection',
        message: { text: 'code injection via template expansion' },
        locations: [{ physicalLocation: { artifactLocation: { uri: '.github/workflows/ci.yml' }, region: { startLine: 10, endLine: 12 } } }],
      },
      { ruleId: 'injection', message: { text: 'no location' } },
      {
        ruleId: 'r3',
        message: { text: 'no end line' },
        locations: [{ physicalLocation: { artifactLocation: { uri: 'a.yml' }, region: { startLine: 3 } } }],
      },
    ],
  }],
};

function fakeCore() {
  const calls = { warning: [], notice: [] };
  return { calls, warning: (m, p) => calls.warning.push([m, p]), notice: (m, p) => calls.notice.push([m, p]) };
}

test('결과마다 파일과 줄 범위가 있는 annotation 생성', () => {
  const [first, second, third] = toAnnotations('zizmor', sarif);
  assert.deepStrictEqual(first, {
    message: 'code injection via template expansion',
    properties: { title: 'zizmor: zizmor/template-injection', file: '.github/workflows/ci.yml', startLine: 10, endLine: 12 },
  });
  assert.deepStrictEqual(second.properties, { title: 'zizmor: injection' });
  assert.deepStrictEqual(third.properties, { title: 'zizmor: r3', file: 'a.yml', startLine: 3, endLine: 3 });
});

test('결과가 없거나 runs가 없는 SARIF는 빈 목록', () => {
  assert.deepStrictEqual(toAnnotations('poutine', { runs: [{ results: [] }] }), []);
  assert.deepStrictEqual(toAnnotations('poutine', {}), []);
});

test('있는 SARIF 파일만 출력하고 전체 건수를 notice로 남김', () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'annotate-'));
  fs.writeFileSync(path.join(dir, 'zizmor.sarif'), JSON.stringify(sarif));
  const core = fakeCore();
  assert.strictEqual(run({ core, dir }), 3);
  assert.strictEqual(core.calls.warning.length, 3);
  assert.strictEqual(core.calls.notice.length, 1);
  assert.match(core.calls.notice[0][0], /3건/);
});
