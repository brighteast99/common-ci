// run.sh가 만든 시나리오 결과로 security-scan AC 판정
// 사용법: node check.js <작업 디렉터리> <mise.toml 경로>
const fs = require('fs');
const path = require('path');

const [work, miseToml] = process.argv.slice(2);
const failures = [];

function check(ac, ok, detail) {
  console.log(`${ok ? 'ok  ' : 'FAIL'} ${ac}: ${detail}`);
  if (!ok) failures.push(ac);
}

function scenario(name) {
  const dir = path.join(work, name);
  const read = (tool) => {
    const file = path.join(dir, 'out', `${tool}.sarif`);
    if (!fs.existsSync(file)) return null;
    const sarif = JSON.parse(fs.readFileSync(file, 'utf8'));
    return (sarif.runs ?? []).flatMap((run) => (run.results ?? []).map((r) => {
      const loc = r.locations?.[0]?.physicalLocation;
      return { rule: r.ruleId ?? '', uri: loc?.artifactLocation?.uri ?? '', line: loc?.region?.startLine };
    }));
  };
  return {
    repo: path.join(dir, 'repo'),
    zizmor: read('zizmor'),
    poutine: read('poutine'),
    failed: fs.readFileSync(path.join(dir, 'failed.txt'), 'utf8').trim(),
    stdout: fs.readFileSync(path.join(dir, 'stdout.log'), 'utf8'),
  };
}

const rule = (results, id) => (results ?? []).filter((r) => r.rule === id || r.rule.endsWith(`/${id}`));
const inFile = (results, suffix) => results.filter((r) => r.uri.endsWith(suffix));
// 픽스처에서 표식 문자열이 있는 줄 번호(1부터)
function lineOf(file, marker) {
  return fs.readFileSync(file, 'utf8').split('\n').findIndex((l) => l.includes(marker)) + 1;
}

const ci = '.github/workflows/ci.yml';
const base = scenario('base');
const ciFile = path.join(base.repo, ci);
const injectionLine = lineOf(ciFile, '# injection');

// AC-1
{
  const z = base.zizmor ?? [];
  const files = [ci, 'actions/sample/action.yml', '.github/dependabot.yml'];
  const missing = files.filter((f) => inFile(z, f).length === 0);
  check('AC-1', missing.length === 0, `zizmor 결과가 없는 파일: ${missing.join(', ') || '없음'}`);
  const p = inFile(rule(base.poutine, 'injection'), ci);
  check('AC-1', p.length > 0, `poutine injection 결과 ${p.length}건`);
}

// AC-3
{
  const s = scenario('config');
  const n = inFile(rule(s.zizmor, 'template-injection'), ci).length;
  check('AC-3', n > 0, `호출 레포 설정이 있어도 template-injection ${n}건`);
}

// AC-4
{
  const unpinned = inFile(rule(base.zizmor, 'unpinned-uses'), ci).map((r) => r.line);
  const want = lineOf(ciFile, '# unpinned-third-party');
  const ok = unpinned.length > 0 && unpinned.every((l) => l === want);
  check('AC-4', ok, `unpinned-uses 줄 ${JSON.stringify(unpinned)}, 기대 [${want}]`);
}

// AC-5
{
  const s = scenario('ignore');
  const n = inFile(rule(s.zizmor, 'template-injection'), ci).filter((r) => r.line === injectionLine).length;
  check('AC-5', n === 0, `예외 주석을 단 줄의 template-injection ${n}건`);
}

// AC-6
check('AC-6', base.failed === '' && base.zizmor !== null && base.poutine !== null, `실패한 검사 '${base.failed}'`);

// AC-7
{
  const s = scenario('online');
  const n = rule(s.zizmor, 'impostor-commit').length;
  check('AC-7', n > 0, `impostor-commit ${n}건 (실패한 검사 '${s.failed}')`);
}

// AC-8
{
  const s = scenario('broken');
  const ok = s.failed === 'poutine' && s.zizmor !== null && s.poutine === null;
  check('AC-8', ok, `실패한 검사 '${s.failed}', zizmor.sarif ${s.zizmor !== null}, poutine.sarif ${s.poutine !== null}`);
}

// AC-9
{
  const s = scenario('metachar');
  const created = ['pwned-name', 'pwned-content'].filter((f) =>
    fs.existsSync(path.join(s.repo, f)) || fs.existsSync(path.join(process.cwd(), f)));
  check('AC-9', created.length === 0 && s.failed === '', `생성된 파일 ${created.join(', ') || '없음'}, 실패한 검사 '${s.failed}'`);
}

// AC-10
{
  const toml = fs.readFileSync(miseToml, 'utf8');
  const version = (key) => toml.match(new RegExp(`^"${key}"\\s*=\\s*"([^"]+)"`, 'm'))?.[1];
  const zv = version('aqua:zizmorcore/zizmor');
  const pv = version('github:boostsecurityio/poutine');
  const ok = Boolean(zv && pv) && base.stdout.includes(`zizmor ${zv}`) && base.stdout.includes(`Version: ${pv}`);
  check('AC-10', ok, `기대 zizmor ${zv}, poutine ${pv}`);
}

if (failures.length > 0) {
  console.error(`실패한 AC: ${[...new Set(failures)].join(', ')}`);
  process.exit(1);
}
