#!/usr/bin/env bash
# 이 레포의 lint 설정 테스트: 개발용 훅의 정의, lint 예외의 근거와 적용 범위
# 필요 조건: PATH의 mise, 네트워크(도구 다운로드)
set -uo pipefail

repo="$(cd "$(dirname "${BASH_SOURCE[0]}")/../.." && pwd)"
cd "$repo" || exit 1

failed=()
pass() { echo "ok   $1"; }
fail() { echo "FAIL $1"; printf '%s\n' "$out" | sed 's/^/     /'; failed+=("$1"); }

# 훅 동작을 정하는 항목만 추출: 주석, 표시용 이름과 설명, 레포 목록 구조 제외
hook_definitions() {
  sed -E 's/^ +//; s/^- //; /^(#|$)/d; /^(name|description|repos|repo|hooks):/d' "$1"
}

# 개발용 훅과 제공하는 훅의 정의 일치
if out="$(diff <(hook_definitions .pre-commit-hooks.yaml) <(hook_definitions .pre-commit-config.yaml))"; then
  pass "개발용 훅의 정의"
else
  fail "개발용 훅의 정의(.pre-commit-hooks.yaml과 .pre-commit-config.yaml)"
fi

# 예외 묶음(주석 없이 이어진 항목) 바로 위의 이슈 링크
if out="$(awk '
  /^ *#/ { if (item) linked = 0; item = 0; if (/https:\/\/github\.com\/[^ ]+\/issues\/[0-9]+/) linked = 1; next }
  /^ *- / { item = 1; count++; if (!linked) { print FNR ": " $0; bad = 1 }; next }
  { linked = 0; item = 0 }
  END { if (!count) { print "예외 항목 없음"; bad = 1 }; exit bad }
' .github/actionlint.yaml)"; then
  pass "AC-10 예외의 이슈 링크"
else
  fail "AC-10 예외의 이슈 링크(.github/actionlint.yaml)"
fi

# 예외를 적용하는 워크플로의 내용을 바꾸어 표준 입력으로 검사: 작업 디렉터리의 파일은 바꾸지 않음
target=.github/workflows/move-tags.yml
lint_with() { sed -E "$1" "$target" | scripts/lint/actionlint.sh -stdin-filename "$target" - 2>&1; }

# reported <이름> <sed 식> <보고되어야 할 메시지>
reported() {
  out="$(lint_with "$2")"
  if grep -qF -- "$3" <<<"$out"; then pass "$1"; else fail "$1"; fi
}

if out="$(lint_with '')"; then pass "AC-11 바꾸지 않은 워크플로"; else fail "AC-11 바꾸지 않은 워크플로"; fi
reported "AC-11 존재하지 않는 concurrency 키" 's/^( +)queue: max$/\1queuee: max/' 'unexpected key "queuee"'
reported "AC-11 정의되지 않은 액션 입력" 's/^( +)owner: /\1ownerr: /' 'input "ownerr" is not defined'
reported "AC-11 버전이 없는 서드파티 액션" 's#actions/github-script@v9#foo/bar#' 'specifying action "foo/bar" in invalid format'

if [ "${#failed[@]}" -gt 0 ]; then
  echo "실패: ${#failed[@]}건"
  exit 1
fi
