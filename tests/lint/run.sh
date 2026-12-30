#!/usr/bin/env bash
# lint 훅과 전체 실행 스크립트 테스트
# 임시 소비 레포의 pre-commit 설정에서 이 레포의 HEAD 커밋을 참조: 커밋하지 않은 변경은 훅 테스트에 미반영
# 사용법: run.sh [그룹], 그룹을 생략하면 전체 실행
# 필요 조건: PATH의 mise, git, 네트워크(도구 다운로드), all 그룹은 node
set -uo pipefail

repo="$(cd "$(dirname "${BASH_SOURCE[0]}")/../.." && pwd)"
tmp="$(mktemp -d)"
trap 'rm -rf "$tmp"' EXIT
export PRE_COMMIT_HOME="$tmp/pre-commit"
unset GITHUB_ACTIONS

url="$repo"
if command -v cygpath >/dev/null 2>&1; then url="$(cygpath -m "$repo")"; fi
rev="$(git -C "$repo" rev-parse HEAD)"

failed=()
pass() { echo "ok   $1"; }
fail() { echo "FAIL $1"; printf '%s\n' "$out" | sed 's/^/     /'; failed+=("$1"); }

new_repo() {
  dir="$(mktemp -d "$tmp/repo.XXXXXX")"
  git -C "$dir" init -q
  git -C "$dir" config core.autocrlf false
  {
    printf 'repos:\n  - repo: %s\n    rev: %s\n    hooks:\n' "$url" "$rev"
    printf '      - id: %s\n' yamllint shellcheck actionlint check-github-workflows check-github-actions typos
  } >"$dir/.pre-commit-config.yaml"
}

# put <경로>: 표준 입력을 파일로 저장
put() { mkdir -p "$dir/$(dirname "$1")"; cat >"$dir/$1"; }

pre_commit() { "$repo/scripts/run.sh" aqua:astral-sh/uv,pypi:pre-commit pre-commit "$@"; }

# expect <이름> <pass|fail|skip> <훅> [출력에 있어야 할 문자열]
expect() {
  local got rc=0
  git -C "$dir" add -A
  out="$(cd "$dir" && pre_commit run "$3" --all-files --color never 2>&1)" || rc=$?
  if [ "$rc" -ne 0 ]; then got=fail
  elif grep -q 'Skipped$' <<<"$out"; then got=skip
  else got=pass; fi
  if [ "$got" = "$2" ] && grep -qF -- "${4:-}" <<<"$out"; then pass "$1"; else fail "$1 (기대 $2, 결과 $got)"; fi
}

# 실행할 때 조립: 이 파일의 오타 검사 위반 방지
typo="recie""ve"

bad_yaml() { printf 'a:\n    b: 1%s\n' "${1:-}"; }
bad_shell() { printf '#!/usr/bin/env bash\n%scd /nowhere\n' "${1:-}"; }
workflow() { printf 'name: t\non: push\njobs:\n  a:\n    runs-on: ubuntu-latest\n    steps:\n      - run: %s\n' "$1"; }

group_yamllint() {
  # AC-1
  new_repo
  bad_yaml | put a.yml
  printf 'extends: default\nrules: {indentation: disable, document-start: disable}\n' | put .yamllint
  expect "AC-1 들여쓰기 위반, 레포 설정 무시" fail yamllint '(indentation)'
  new_repo
  { printf 'on: push\nlong: '; printf 'x%.0s' {1..130}; echo; } | put a.yml
  expect "AC-1 허용 항목" pass yamllint
  new_repo
  printf 'a: 1  \n' | put a.yml
  expect "AC-1 줄 끝 공백" fail yamllint '(trailing-spaces)'
  new_repo
  printf 'a: 1' | put a.yml
  expect "AC-1 파일 끝 개행" fail yamllint '(new-line-at-end-of-file)'
  new_repo
  printf 'a: 1\r\nb: 2\r\n' | put a.yml
  expect "AC-1 CRLF 허용" pass yamllint
}

group_shellcheck() {
  # AC-2
  new_repo
  bad_shell | put a.sh
  expect "AC-2 warning" fail shellcheck SC2164
  new_repo
  printf '#!/usr/bin/env bash\nx=$1\necho $x\n' | put a.sh
  expect "AC-2 info" pass shellcheck
}

group_actionlint() {
  # AC-3
  new_repo
  workflow 'echo ${{ nope.x }}' | put .github/workflows/a.yml
  expect "AC-3 컨텍스트" fail actionlint 'undefined variable "nope"'
  new_repo
  workflow 'rm $(ls)' | put .github/workflows/a.yml
  expect "AC-3 run 블록" fail actionlint SC2046
  new_repo
  workflow 'x=$1; echo $x' | put .github/workflows/a.yml
  expect "AC-3 run 블록 info" pass actionlint
}

group_schema() {
  # AC-4
  new_repo
  printf 'on: push\n' | put .github/workflows/a.yml
  expect "AC-4 jobs 없음" fail check-github-workflows jobs
  new_repo
  workflow 'echo ok' | put .github/workflows/a.yml
  expect "AC-4 정상" pass check-github-workflows

  # AC-5
  new_repo
  printf 'name: a\ndescription: a\n' | put x/action.yml
  expect "AC-5 runs 없음" fail check-github-actions runs
  new_repo
  printf 'name: a\ndescription: a\nruns:\n  using: composite\n  steps:\n    - run: echo\n      shell: bash\n' | put x/action.yaml
  expect "AC-5 정상" pass check-github-actions
}

group_typos() {
  # AC-14
  new_repo
  printf 'ok\nplease %s\n' "$typo" | put a.txt
  expect "AC-14 내용의 오타" fail typos "a.txt:2:8"
  new_repo
  echo ok | put "$typo.txt"
  expect "AC-14 파일 이름의 오타" fail typos "$typo.txt"
  new_repo
  printf '한국어와 English가 섞인 문장\n' | put a.md
  expect "AC-14 오타 없음" pass typos

  # AC-15
  new_repo
  echo "$typo" | put a.txt
  printf '[default.extend-words]\n%s = "%s"\n' "$typo" "$typo" | put _typos.toml
  # 설정 파일 안의 단어도 같은 설정으로 허용
  expect "AC-15 단어 허용" pass typos
  new_repo
  echo "$typo" | put fixtures/a.txt
  printf '[files]\nextend-exclude = ["fixtures/"]\n' | put _typos.toml
  expect "AC-15 경로 제외" pass typos
}

group_scope() {
  # AC-6
  new_repo
  workflow 'echo ${{ nope.x }}' | put other/a.yml
  printf 'on: push\n' | put other/b.yml
  printf '#!/usr/bin/env zsh\ncd /nowhere\n' | put a.zsh
  for hook in actionlint check-github-workflows check-github-actions shellcheck; do
    expect "AC-6 $hook 대상 아님" skip "$hook"
  done
  new_repo
  bad_yaml | put a.txt
  expect "AC-6 yamllint 대상 아님" pass yamllint
  new_repo
  # 텍스트인 pre-commit 설정 파일은 추적하지 않아야 바이너리만 남음
  mv "$dir/.pre-commit-config.yaml" "$dir/.git/config.yaml"
  printf '\0%s\n' "$typo" | put a.bin
  git -C "$dir" add -A
  local rc=0
  out="$(cd "$dir" && pre_commit run typos --config .git/config.yaml --all-files --color never 2>&1)" || rc=$?
  if [ "$rc" -eq 0 ] && grep -q 'Skipped$' <<<"$out"; then pass "AC-6 typos 대상 아님"; else fail "AC-6 typos 대상 아님"; fi
}

group_exceptions() {
  # AC-7
  new_repo
  bad_yaml '  # yamllint disable-line rule:indentation' | put a.yml
  expect "AC-7 yamllint" pass yamllint
  new_repo
  bad_shell $'# shellcheck disable=SC2164\n' | put a.sh
  expect "AC-7 shellcheck" pass shellcheck
  new_repo
  workflow $'|\n          # shellcheck disable=SC2046\n          rm $(ls)' | put .github/workflows/a.yml
  expect "AC-7 run 블록" pass actionlint
  new_repo
  printf '%s # spellchecker:disable-line\n%s // spellchecker:disable-line\r\n<!-- %s --> <!-- spellchecker:disable-line -->\n' \
    "$typo" "$typo" "$typo" | put a.txt
  expect "AC-7 typos" pass typos
  echo "$typo" >>"$dir/a.txt"
  expect "AC-7 typos 다른 줄" fail typos "a.txt:4:1"
}

group_versions() {
  # AC-8
  version() { grep -F "\"$1\"" "$repo/mise.toml" | cut -d'"' -f4; }
  check_version() {
    out="$("$repo/scripts/lint/$1.sh" --version 2>/dev/null)"
    if grep -qF "$(version "$2")" <<<"$out"; then pass "AC-8 $1"; else fail "AC-8 $1"; fi
  }
  check_version yamllint pypi:yamllint
  check_version shellcheck aqua:koalaman/shellcheck
  check_version actionlint aqua:rhysd/actionlint
  check_version check-github-workflows pypi:check-jsonschema
  check_version check-github-actions pypi:check-jsonschema
  check_version typos aqua:crate-ci/typos
}

group_paths() {
  # AC-9
  new_repo
  bad_shell | put 'a $(touch pwned).sh'
  expect "AC-9 파일 검사" fail shellcheck 'a $(touch pwned).sh'
  if [ -e "$dir/pwned" ]; then fail "AC-9 명령 실행됨"; else pass "AC-9 명령 미실행"; fi

  # AC-10
  new_repo
  bad_shell | put a.sh
  echo 'disable=SC2164' | put .shellcheckrc
  expect "AC-10 .shellcheckrc" pass shellcheck
  new_repo
  workflow 'echo ${{ nope.x }}' | put .github/workflows/a.yml
  printf 'paths:\n  "**/*.yml":\n    ignore:\n      - undefined variable "nope"\n' | put .github/actionlint.yaml
  expect "AC-10 actionlint.yaml" pass actionlint
}

# all_hooks <이름> <종료 코드> <GITHUB_ACTIONS 값>
all_hooks() {
  local rc=0
  git -C "$dir" add -A
  out="$(cd "$dir" && GITHUB_ACTIONS="$3" "$repo/scripts/lint/all.sh" 2>&1)" || rc=$?
  if [ "$rc" -eq "$2" ]; then pass "$1"; else fail "$1 (종료 코드 $rc)"; fi
}
has() { if grep -qF -- "$2" <<<"$out"; then pass "$1"; else fail "$1: '$2' 없음"; fi; }

# matched <이름> <출력> <기대 결과>: typos-matcher.json의 여러 줄 패턴을 러너와 같은 순서로 적용한 결과 비교
matched() {
  local got
  got="$(node -e '
    const m = JSON.parse(require("fs").readFileSync(process.argv[1], "utf8")).problemMatcher[0];
    const lines = require("fs").readFileSync(0, "utf8").split("\n");
    lines.forEach((_, i) => {
      const found = {};
      for (const [j, p] of m.pattern.entries()) {
        const r = new RegExp(p.regexp).exec(lines[i + j] ?? "");
        if (!r) return;
        for (const k of ["file", "line", "column", "message"]) if (p[k]) found[k] = r[p[k]];
      }
      console.log([found.file, found.line, found.column, found.message].join("|"));
    });' "$repo/actions/lint/typos-matcher.json" <<<"$2")"
  if [ "$got" = "$3" ]; then pass "$1"; else fail "$1 (결과 $got)"; fi
}

group_all() {
  # AC-11, AC-12: 이미 커밋된 파일, 훅을 뺀 pre-commit 설정
  new_repo
  printf 'exclude: .*\nrepos: []\n' | put .pre-commit-config.yaml
  bad_yaml | put a.yml
  bad_shell | put a.sh
  printf 'name: a\ndescription: a\n' | put x/action.yml
  workflow 'echo ${{ nope.x }}' | put .github/workflows/a.yml
  printf 'ok\nplease %s\n' "$typo" | put 'b c.txt'
  git -C "$dir" add -A
  git -C "$dir" -c user.name=t -c user.email=t@example.com commit -qm t
  all_hooks "AC-11 위반 시 실패" 1 true
  for hook in yamllint shellcheck actionlint check-github-actions typos; do
    has "AC-11 $hook 실패 표시" "::error title=lint::$hook "
  done
  if grep -q '::error title=lint::check-github-workflows' <<<"$out"; then fail "AC-11 통과한 훅 미표시"; else pass "AC-11 통과한 훅 미표시"; fi
  local ac11="$out"

  # AC-13: 줄 위치가 있는 출력
  has "AC-13 yamllint" '::error file=a.yml,line=2'
  has "AC-13 shellcheck" 'a.sh:2:1: warning: '
  has "AC-13 actionlint" '.github/workflows/a.yml:7:'
  # AC-16: 터미널 환경에 따라 달라지는 위치 기호 두 가지
  local want="b c.txt|2|8|\`$typo\` should be \`receive\`"
  matched "AC-16 typos" "$out" "$want"
  matched "AC-16 typos ASCII 기호" "$(sed 's/╭▸/-->/' <<<"$out")" "$want"
  matched "AC-16 typos 유니코드 기호" "$(sed 's/-->/╭▸/' <<<"$out")" "$want"
  has "AC-13 matcher 해제" '::remove-matcher owner=actionlint::'

  # AC-17: 훅을 건너뛰게 하는 pre-commit의 환경 변수 무시
  SKIP=yamllint,typos all_hooks "AC-17 SKIP 지정 시 실패" 1 true
  if [ "$(grep '^::error title=lint::' <<<"$out")" = "$(grep '^::error title=lint::' <<<"$ac11")" ]; then
    pass "AC-17 실패한 훅의 목록"
  else
    fail "AC-17 실패한 훅의 목록"
  fi

  # AC-16: 소비 레포가 금지한 단어는 메시지 형식이 다름
  new_repo
  printf '[default.extend-words]\nfoobar = ""\n[files]\nextend-exclude = ["_typos.toml"]\n' | put _typos.toml
  printf 'ok\nplease foobar\n' | put a.txt
  all_hooks "AC-16 금지한 단어로 실패" 1 true
  matched "AC-16 typos 금지한 단어" "$out" 'a.txt|2|8|`foobar` is disallowed'

  new_repo
  workflow 'echo ok' | put .github/workflows/a.yml
  all_hooks "AC-11 위반 없음" 0 ""
}


if [ "$#" -gt 0 ]; then
  "group_$1"
  if [ "${#failed[@]}" -gt 0 ]; then exit 1; fi
  exit 0
fi

# versions를 먼저 실행해 도구 설치를 마친 뒤 나머지를 동시에 실행: 같은 도구의 동시 설치 방지
status=0
"$0" versions || status=1
pre_commit --version || status=1

groups=(yamllint shellcheck actionlint schema typos scope exceptions paths)
# lint 액션은 Linux 러너만 지원
if [ "$(uname -s)" = Linux ]; then groups+=(all); else echo "skip all: Linux 전용"; fi
pids=()
for group in "${groups[@]}"; do
  "$0" "$group" >"$tmp/$group.log" 2>&1 &
  pids+=("$!")
done
for i in "${!pids[@]}"; do
  wait "${pids[$i]}" || status=1
  cat "$tmp/${groups[$i]}.log"
done

if [ "$status" -ne 0 ]; then echo "실패"; else echo "모두 통과"; fi
exit "$status"
