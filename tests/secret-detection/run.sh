#!/usr/bin/env bash
# gitleaks 훅 테스트
# 임시 소비 레포의 pre-commit 설정에서 이 레포의 HEAD 커밋을 참조: 커밋하지 않은 변경은 미반영
# 필요 조건: PATH의 mise, git, 네트워크(도구 다운로드)
set -uo pipefail

repo="$(cd "$(dirname "${BASH_SOURCE[0]}")/../.." && pwd)"
tmp="$(mktemp -d)"
trap 'rm -rf "$tmp"' EXIT
export PRE_COMMIT_HOME="$tmp/pre-commit"
unset SKIP GITLEAKS_CONFIG GITLEAKS_CONFIG_TOML

url="$repo"
if command -v cygpath >/dev/null 2>&1; then url="$(cygpath -m "$repo")"; fi
rev="$(git -C "$repo" rev-parse HEAD)"

failed=()
pass() { echo "ok   $1"; }
fail() { echo "FAIL $1"; printf '%s\n' "$out" | sed 's/^/     /'; failed+=("$1"); }

# 실행할 때 조립: 이 파일의 시크릿 검사 위반 방지
token="ghp_""aB3dE6gH9jK2mN5pQ8sT1vW4yZ7bC0eF3hJ6"
key_body="MIIEpAIBAAKCAQEA3Tz2mr7SZiAMfQyuvBjM9OiJjRazXBZ1BjP5CE/Wm/Rr500P"

token_line() { printf 'token = "%s"%s\n' "$token" "${1:-}"; }
private_key() {
  printf -- '-----BEGIN RSA PRIVATE %s-----%s\n' KEY "${1:-}"
  printf '%s\n%s\n' "$key_body" "$key_body"
  printf -- '-----END RSA PRIVATE %s-----\n' KEY
}

new_repo() {
  dir="$(mktemp -d "$tmp/repo.XXXXXX")"
  git -C "$dir" init -q
  git -C "$dir" config core.autocrlf false
  git -C "$dir" config user.name t
  git -C "$dir" config user.email t@example.com
  printf 'repos:\n  - repo: %s\n    rev: %s\n    hooks:\n      - id: gitleaks\n' "$url" "$rev" >"$dir/.pre-commit-config.yaml"
}

# put <경로>: 표준 입력을 파일로 저장
put() { mkdir -p "$dir/$(dirname "$1")"; cat >"$dir/$1"; }
stage() { git -C "$dir" add -A; }

# config [추가 설정]: 기본 규칙을 상속하는 레포 설정
config() { printf '[extend]\nuseDefault = true\n%s\n' "${1:-}" | put .gitleaks.toml; }

# expect <이름> <pass|fail> [출력에 있어야 할 문자열]...
expect() {
  local name="$1" want="$2" got=pass text
  shift 2
  out="$(cd "$dir" && "$repo/scripts/run.sh" aqua:astral-sh/uv,pypi:pre-commit \
    pre-commit run gitleaks --all-files --color never 2>&1)" || got=fail
  if [ "$got" != "$want" ]; then fail "$name (기대 $want, 결과 $got)"; return; fi
  # 건너뛴 훅을 통과로 처리하지 않음
  if grep -q 'Skipped$' <<<"$out"; then fail "$name (훅을 건너뜀)"; return; fi
  if grep -qF -e "$token" -e "$key_body" <<<"$out"; then fail "$name (시크릿 노출)"; return; fi
  for text in "$@"; do
    if ! grep -qF -- "$text" <<<"$out"; then fail "$name ('$text' 없음)"; return; fi
  done
  pass "$name"
}

# AC-9: gitleaks git은 버전을 출력하지 않으므로, 래퍼가 mise에 요청한 버전과 그 버전의 도구가 출력한 버전을 각각 확인
version="$(grep -F '"aqua:gitleaks/gitleaks"' "$repo/mise.toml" | cut -d'"' -f4)"
mkdir "$tmp/bin"
printf '#!/usr/bin/env bash\necho "$*" >>"%s/calls"\nexec "%s" "$@"\n' "$tmp" "$(command -v mise)" >"$tmp/bin/mise"
chmod +x "$tmp/bin/mise"
new_repo
(cd "$dir" && PATH="$tmp/bin:$PATH" "$repo/scripts/secret-detection/gitleaks.sh" >/dev/null 2>&1)
out="$(cat "$tmp/calls")"
if grep -qF -- "exec aqua:gitleaks/gitleaks@$version -- gitleaks git" <<<"$out"; then pass "AC-9 래퍼의 버전"; else fail "AC-9 래퍼의 버전"; fi
out="$("$repo/scripts/run.sh" aqua:gitleaks/gitleaks gitleaks version 2>/dev/null)"
if [ "$out" = "$version" ]; then pass "AC-9 도구의 버전"; else fail "AC-9 도구의 버전"; fi

# AC-1
new_repo
{ echo ok; token_line; } | put '비밀 파일.txt'
stage
expect "AC-1 토큰" fail github-pat '비밀 파일.txt:github-pat:2'
new_repo
echo ok | put a.txt
stage
expect "AC-1 시크릿 없음" pass

# AC-1: pre-commit의 exclude에 해당하는 파일만 있는 경우
new_repo
printf 'exclude: .*\n' >>"$dir/.pre-commit-config.yaml"
token_line | put a.txt
stage
expect "AC-1 pre-commit의 exclude" fail 'a.txt:github-pat:1'

# AC-2
new_repo
token_line | put a.txt
stage
echo ok | put a.txt
expect "AC-2 작업 디렉터리에서만 지운 토큰" fail 'a.txt:github-pat:1'
new_repo
stage
token_line | put a.txt
expect "AC-2 stage하지 않은 토큰" pass

# AC-3
new_repo
token_line | put a.txt
stage
git -C "$dir" commit -qm t
echo ok >>"$dir/a.txt"
stage
expect "AC-3 이미 커밋한 토큰" pass

# AC-4
new_repo
config $'[[allowlists]]\npaths = [\'\'\'^fixtures/\'\'\']'
token_line | put fixtures/a.txt
stage
expect "AC-4 예외 경로" pass
token_line | put src/a.txt
stage
expect "AC-4 다른 경로" fail 'src/a.txt:github-pat:1'

# AC-5
new_repo
printf '[extend]\nuseDefault = true\ndisabledRules = ["github-pat", "generic-api-key"]\n' | put .gitleaks.toml
token_line | put a.txt
stage
expect "AC-5 규칙 해제" pass
new_repo
config $'[[rules]]\nid = "custom"\nregex = \'\'\'internal-[0-9]{6}\'\'\''
echo 'id: internal-123456' | put a.txt
stage
expect "AC-5 규칙 추가" fail 'a.txt:custom:1'

new_repo
printf 'extend = { useDefault = true }\n' | put .gitleaks.toml
echo ok | put a.txt
stage
expect "AC-5 인라인 테이블로 지정한 상속" pass

# AC-6: 시크릿이 없어도 실패
no_default() {
  new_repo
  put .gitleaks.toml
  printf '[extend]\nuseDefault = true\n' | put base.toml
  echo ok | put a.txt
  stage
  expect "AC-6 $1" fail '[extend]' 'useDefault = true'
}
allowlist=$'[[allowlists]]\npaths = [\'\'\'^fixtures/\'\'\']\n'
no_default "상속 없음" <<<"$allowlist"
no_default "주석으로만 있는 상속" <<<"$allowlist"$'[extend]\n# useDefault = true'
no_default "false로 지정한 상속" <<<$'[extend]\nuseDefault = false'
no_default "다른 파일을 거친 상속" <<<$'[extend]\npath = "base.toml"'
no_default "빈 파일" </dev/null

# AC-7
new_repo
token_line ' # gitleaks:allow' | put a.txt
private_key ' gitleaks:allow' | put key.txt
stage
expect "AC-7 한 줄 예외" pass
private_key | put key.txt
stage
expect "AC-7 예외가 없는 개인 키" fail 'key.txt:private-key:1'

# AC-8
new_repo
token_line | put a.txt
stage
expect "AC-8 식별자 표시" fail 'Fingerprint: a.txt:github-pat:1'
sed -n 's/^Fingerprint: *//p' <<<"$out" | put .gitleaksignore
stage
expect "AC-8 식별자 예외" pass

# AC-10
for key in color.ui color.diff; do
  new_repo
  git -C "$dir" config "$key" always
  token_line | put a.txt
  stage
  expect "AC-10 $key" fail 'a.txt:github-pat:1'
done
new_repo
token_line | put a.txt
stage
printf 'title = "empty"\n' >"$tmp/empty.toml"
empty="$tmp/empty.toml"
if command -v cygpath >/dev/null 2>&1; then empty="$(cygpath -m "$empty")"; fi
GITLEAKS_CONFIG="$empty" expect "AC-10 GITLEAKS_CONFIG" fail 'a.txt:github-pat:1'
GITLEAKS_CONFIG_TOML='title = "empty"' expect "AC-10 GITLEAKS_CONFIG_TOML" fail 'a.txt:github-pat:1'
# 이미 지정된 GIT_CONFIG_COUNT 설정의 유지: 이 설정으로 바이너리 취급한 파일은 검사 대상에서 제외됨
new_repo
printf '*.skip diff=skip\n' | put .gitattributes
token_line | put b.skip
stage
GIT_CONFIG_COUNT=1 GIT_CONFIG_KEY_0=diff.skip.binary GIT_CONFIG_VALUE_0=true \
  expect "AC-10 기존 GIT_CONFIG_COUNT 유지" pass
expect "AC-10 기존 GIT_CONFIG_COUNT 없음" fail 'b.skip:github-pat:1'

if [ "${#failed[@]}" -gt 0 ]; then
  echo "실패: ${#failed[@]}건"
  exit 1
fi
echo "모두 통과"
