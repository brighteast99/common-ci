// pr-comment 단위 테스트: 가짜 github·context·core로 comment.js 검증
// 실행: tests/pr-comment/run.sh
'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const run = require('../../actions/pr-comment/comment.js');

const SHA = 'aaaaaaa';
const BOT = 'github-actions[bot]';
const marker = (key, sha = SHA) => `<!-- pr-comment:${key}:${sha} -->`;

// 가짜 GitHub: 코멘트 저장소와 호출 기록
function fakeGithub(initial = [], { failDelete = [], failCreate = false } = {}) {
  let nextId = 1000;
  const comments = initial.map(c => ({ reactions: { eyes: 0 }, user: { login: BOT }, ...c }));
  const calls = { create: 0, update: 0, delete: 0, paginate: 0 };
  const github = {
    // 실제 paginate처럼 모든 페이지를 합쳐 반환. 페이지 경계를 넘는 탐색은 per_page 기준으로 확인
    paginate: async (fn, params) => {
      calls.paginate++;
      const pages = [];
      for (let i = 0; i < comments.length; i += params.per_page) pages.push(comments.slice(i, i + params.per_page));
      return pages.flat();
    },
    rest: {
      issues: {
        listComments: () => { throw new Error('paginate 없이 호출됨'); },
        createComment: async ({ body }) => {
          if (failCreate) throw new Error('Resource not accessible by integration');
          calls.create++;
          const c = { id: nextId++, body, user: { login: BOT }, reactions: { eyes: 0 }, html_url: 'u' };
          comments.push(c);
          return { data: c };
        },
        updateComment: async ({ comment_id, body }) => {
          calls.update++;
          const c = comments.find(x => x.id === comment_id);
          c.body = body;
          return { data: c };
        },
        deleteComment: async ({ comment_id }) => {
          if (failDelete.includes(comment_id)) throw new Error('forbidden');
          calls.delete++;
          comments.splice(comments.findIndex(x => x.id === comment_id), 1);
        },
      },
    },
  };
  return { github, comments, calls };
}

function fakeCore() {
  const log = { failed: null, warnings: [], notices: [], info: [] };
  return {
    log,
    core: {
      setFailed: m => { log.failed = m; },
      warning: m => { log.warnings.push(m); },
      notice: m => { log.notices.push(m); },
      info: m => { log.info.push(m); },
    },
  };
}

const prContext = (eventName = 'pull_request', sha = SHA) => ({
  eventName,
  repo: { owner: 'o', repo: 'r' },
  payload: { pull_request: { number: 1, head: { sha } } },
});

const inputs = over => ({
  key: 'k', body: '', bodyFile: '', upsert: 'none', deletePrevious: 'false', clear: 'false', ...over,
});

async function call({ initial, gh, context, over, readFile, exists, ghOptions }) {
  const g = gh || fakeGithub(initial, ghOptions);
  const c = fakeCore();
  await run({ github: g.github, context: context || prContext(), core: c.core, inputs: inputs(over), readFile, exists });
  return { ...g, ...c };
}

const ofKey = (comments, key) => comments.filter(c => c.body.startsWith(`<!-- pr-comment:${key}:`));

test('AC-1: 기본 동작은 실행마다 새 코멘트', async () => {
  const g = fakeGithub();
  await call({ gh: g, over: { body: '첫 번째' } });
  await call({ gh: g, over: { body: '두 번째' } });
  const mine = ofKey(g.comments, 'k');
  assert.equal(mine.length, 2);
  assert.equal(mine[0].body, `${marker('k')}\n첫 번째`);
  assert.equal(mine[1].body, `${marker('k')}\n두 번째`);
});

test('AC-2: 잘못된 키는 쓰기 없이 실패', async () => {
  for (const key of ['a:b', '한글', '']) {
    const r = await call({ over: { key, body: 'x' } });
    assert.ok(r.log.failed, `key=${key}`);
    assert.equal(r.calls.paginate + r.calls.create + r.calls.update + r.calls.delete, 0);
  }
});

test('AC-3: 파일 본문, 동시 지정과 없는 파일은 실패', async () => {
  const ok = await call({ over: { bodyFile: 'r.md' }, readFile: () => '파일 본문', exists: () => true });
  assert.equal(ok.comments[0].body, `${marker('k')}\n파일 본문`);

  const both = await call({ over: { body: 'x', bodyFile: 'r.md' }, exists: () => true });
  assert.match(both.log.failed, /함께 지정할 수 없습니다/);
  assert.equal(both.calls.create, 0);

  const missing = await call({ over: { bodyFile: 'none.md' }, exists: () => false });
  assert.match(missing.log.failed, /파일이 없습니다/);
  assert.equal(missing.calls.create, 0);
});

test('AC-4: 같은 커밋은 수정, 새 커밋은 생성', async () => {
  const g = fakeGithub();
  await call({ gh: g, over: { body: '1', upsert: 'same-commit' } });
  await call({ gh: g, over: { body: '2', upsert: 'same-commit' } });
  assert.equal(ofKey(g.comments, 'k').length, 1);
  assert.equal(g.comments[0].body, `${marker('k')}\n2`);

  await call({ gh: g, context: prContext('pull_request', 'bbbbbbb'), over: { body: '3', upsert: 'same-commit' } });
  assert.equal(ofKey(g.comments, 'k').length, 2);
});

test('AC-5: 이전 코멘트 정리는 같은 키만 대상', async () => {
  const r = await call({
    initial: [
      { id: 1, body: `${marker('k')}\nold1` },
      { id: 2, body: `${marker('k', 'ccc')}\nold2` },
      { id: 3, body: `${marker('other')}\nkeep` },
    ],
    over: { body: 'new', deletePrevious: 'true' },
  });
  const mine = ofKey(r.comments, 'k');
  assert.equal(mine.length, 1);
  assert.ok(mine[0].body.includes('new'));
  assert.equal(ofKey(r.comments, 'other').length, 1);
});

test('AC-6: 전체 삭제는 다른 입력과 관계없이 모두 삭제, 본문과 함께면 실패', async () => {
  const initial = () => [{ id: 1, body: `${marker('k')}\na` }, { id: 2, body: `${marker('k')}\nb` }];
  for (const over of [{ clear: 'true' }, { clear: 'true', upsert: 'same-commit', deletePrevious: 'true' }]) {
    const r = await call({ initial: initial(), over });
    assert.equal(r.log.failed, null);
    assert.equal(ofKey(r.comments, 'k').length, 0);
    assert.equal(r.calls.create, 0);
  }
  const bad = await call({ initial: initial(), over: { clear: 'true', body: 'x' } });
  assert.match(bad.log.failed, /clear: true/);
  assert.equal(ofKey(bad.comments, 'k').length, 2);
});

test('AC-7: 공백 본문은 notice만 남기고 아무것도 바꾸지 않음', async () => {
  const r = await call({ initial: [{ id: 1, body: `${marker('k')}\na` }], over: { body: '  \n ', deletePrevious: 'true' } });
  assert.equal(r.log.failed, null);
  assert.equal(r.log.notices.length, 1);
  assert.equal(r.log.warnings.length, 0);
  assert.equal(r.calls.paginate + r.calls.create + r.calls.delete, 0);
  assert.equal(r.comments.length, 1);
});

test('AC-8: 사람이 남긴 같은 형식의 코멘트는 삭제하지 않음', async () => {
  const r = await call({
    initial: [{ id: 1, body: `${marker('k')}\nhuman`, user: { login: 'someone' } }],
    over: { clear: 'true' },
  });
  assert.equal(r.comments.length, 1);
});

test('AC-9: 정리 모드 안내, 👀 코멘트는 수정과 삭제에서 제외', async () => {
  const r = await call({
    initial: [{ id: 1, body: `${marker('k')}\nkept`, reactions: { eyes: 1 } }],
    over: { body: 'new', upsert: 'same-commit', deletePrevious: 'true' },
  });
  assert.equal(r.calls.update, 0);
  assert.equal(r.calls.create, 1);
  assert.equal(r.comments.find(c => c.id === 1).body, `${marker('k')}\nkept`);
  const created = r.comments.find(c => c.id !== 1);
  assert.match(created.body, /👀 리액션을 남기면/);

  const plain = await call({ over: { body: 'x' } });
  assert.doesNotMatch(plain.comments[0].body, /👀/);
});

test('AC-11: pull_request가 아닌 이벤트는 실패, 일부 삭제 실패는 경고 후 계속', async () => {
  for (const eventName of ['push', 'pull_request_target']) {
    const r = await call({ context: prContext(eventName), over: { body: 'x' } });
    assert.match(r.log.failed, /pull_request 이벤트에서만/);
    assert.equal(r.calls.create, 0);
  }
  const r = await call({
    initial: [{ id: 1, body: `${marker('k')}\na` }, { id: 2, body: `${marker('k')}\nb` }],
    over: { clear: 'true' },
    ghOptions: { failDelete: [1] },
  });
  assert.equal(r.log.failed, null);
  assert.equal(r.log.warnings.length, 1);
  assert.match(r.log.warnings[0], /id: 1/);
  assert.deepEqual(r.comments.map(c => c.id), [1]);
});

test('AC-12: 코멘트가 100개를 넘어도 첫 페이지의 관리 코멘트를 정리', async () => {
  const initial = [{ id: 1, body: `${marker('k')}\noldest` }];
  for (let i = 0; i < 150; i++) initial.push({ id: 100 + i, body: 'chat', user: { login: 'someone' } });
  const r = await call({ initial, over: { body: 'new', deletePrevious: 'true' } });
  assert.equal(r.calls.paginate, 1);
  assert.equal(r.comments.find(c => c.id === 1), undefined);
  assert.equal(ofKey(r.comments, 'k').length, 1);
});

test('AC-13: 입력값의 셸·표현식 문자열을 실행하지 않고 그대로 담음', async () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'pr-comment-'));
  const probe = path.join(dir, 'pwned');
  const body = `$(touch ${probe}) \`touch ${probe}\` \${{ github.token }}`;
  const r = await call({ over: { body } });
  assert.equal(r.comments[0].body, `${marker('k')}\n${body}`);
  assert.equal(fs.existsSync(probe), false);

  const viaFile = await call({ over: { bodyFile: `$(touch ${probe})` } });
  assert.match(viaFile.log.failed, /파일이 없습니다/);
  assert.equal(fs.existsSync(probe), false);
});

test('AC-14: 코멘트 작성 실패는 예외로 전달', async () => {
  await assert.rejects(
    call({ over: { body: 'x' }, ghOptions: { failCreate: true } }),
    /Resource not accessible/,
  );
});

test('AC-10: 상한을 넘는 본문은 자르고 열린 코드 블록을 닫음', async () => {
  const LIMIT = 65536;
  const plain = await call({ over: { body: '가'.repeat(70000) } });
  const p = plain.comments[0].body;
  assert.ok(p.length <= LIMIT, `길이 ${p.length}`);
  assert.match(p, /본문이 길어 잘렸습니다/);
  assert.equal(plain.log.warnings.length, 1);

  const fenced = await call({ over: { body: '```\n' + 'x\n'.repeat(40000), deletePrevious: 'true' } });
  const f = fenced.comments[0].body;
  assert.ok(f.length <= LIMIT, `길이 ${f.length}`);
  assert.match(f, /\n```\n\n… \(본문이 길어 잘렸습니다\)\n\n---\n<sub>👀 리액션을 남기면/);

  // 서로게이트 쌍(이모지)이 중간에서 끊기지 않음
  const emoji = await call({ over: { body: '😀'.repeat(40000) } });
  assert.doesNotMatch(emoji.comments[0].body, /[\ud800-\udbff](?![\udc00-\udfff])/);

  const short = await call({ over: { body: 'ok' } });
  assert.equal(short.log.warnings.length, 0);
});

// 기대값: 잘림 표시 바로 앞에 붙는 닫는 줄, null이면 닫는 줄 없음
// 기대값의 기준: GitHub의 Markdown 렌더링에서 잘림 표시가 코드 블록 밖에 위치. 닫는 줄이 100자를 넘어 생략되는 마지막 형식은 예외
const FENCES = [
  ['언어를 지정한 블록', '```js\n', 'x\n', '```'],
  ['백틱 네 개', '````\n', 'x\n', '````'],
  ['물결표', '~~~\n', 'x\n', '~~~'],
  ['두 칸 들여쓴 기호', '  ```\n', 'x\n', '  ```'],
  ['세 칸 들여쓴 물결표', '   ~~~~\n', 'x\n', '   ~~~~'],
  ['목록 안', '- a\n  ```\n', '  x\n', '  ```'],
  ['목록 기호와 같은 줄', '- ```\n', '  x\n', '  ```'],
  ['번호 목록 안', '1. a\n\n   ```\n', '   x\n', '   ```'],
  ['중첩 목록 안', '- a\n  - b\n    ```\n', '    x\n', '    ```'],
  ['CRLF', '````\r\n', 'x\r\n', '````'],
  ['백틱 네 개 안의 백틱 세 개', '````\n```\n', 'x\n', '````'],
  ['백틱 안의 물결표', '```\n~~~\n', 'x\n', '```'],
  ['블록 안에서 네 칸 들여쓴 기호', '```\n    ```\n', 'x\n', '```'],
  ['블록 안에서 목록 기호 뒤의 기호', '```\n- ```\n', 'x\n', '```'],
  ['닫힌 뒤 다시 연 블록', '```\na\n```\n\n~~~\n', 'x\n', '~~~'],
  ['닫힌 블록 뒤의 글', '```\na\n`````\n', 'x\n', null],
  ['목록 안에서 닫힌 블록', '- ```\n  a\n  ```\n\n', 'x\n', null],
  ['한 줄 코드', '```a``` b\n', 'x\n', null],
  ['인용 안', '> ```\n', '> x\n', null],
  ['닫는 줄이 확보한 자리보다 긴 블록', `${'`'.repeat(120)}\n`, 'x\n', null],
];

for (const [name, head, line, closing] of FENCES) {
  test(`AC-10: 코드 블록 닫기, ${name}`, async () => {
    const { comments } = await call({ over: { body: head + line.repeat(40000) } });
    const { body } = comments[0];
    assert.ok(body.length <= 65536, `길이 ${body.length}`);
    const [kept, note] = body.split('\n\n… ');
    assert.match(note, /^\(본문이 길어 잘렸습니다\)$/);
    const last = kept.split('\n').pop();
    if (closing === null) assert.doesNotMatch(last, /`|~/);
    else assert.equal(last, closing);
  });
}

test('AC-13: action.yml은 입력을 env로만 전달', () => {
  const yml = fs.readFileSync(path.join(__dirname, '../../actions/pr-comment/action.yml'), 'utf8');
  const uses = yml.split('\n').filter(line => line.includes('inputs.'));
  assert.ok(uses.length > 0);
  for (const line of uses) {
    assert.match(line, /^\s+PR_COMMENT_[A-Z_]+: \$\{\{ inputs\.[a-z-]+ \}\}$/, line);
  }
});
