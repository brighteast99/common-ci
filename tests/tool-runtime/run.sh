#!/usr/bin/env bash
# 실행 헬퍼(scripts/run.sh) 테스트
# 임시 디렉터리에 헬퍼 사본과 픽스처 mise.toml 배치, 도구 설치 위치도 임시 디렉터리로 격리
# 필요 조건: PATH의 mise, 네트워크(aqua 도구 다운로드)
set -uo pipefail

repo="$(cd "$(dirname "${BASH_SOURCE[0]}")/../.." && pwd)"
tmp="$(mktemp -d)"
trap 'rm -rf "$tmp"' EXIT

mkdir -p "$tmp/fx/scripts" "$tmp/work" "$tmp/data"
cp "$repo/scripts/run.sh" "$tmp/fx/scripts/run.sh"
cat >"$tmp/fx/mise.toml" <<'EOF'
[tools]
"aqua:jqlang/jq" = "1.8.1"
"aqua:mikefarah/yq" = "4.55.1"
EOF
helper="$tmp/fx/scripts/run.sh"
export MISE_DATA_DIR="$tmp/data"

failed=()
pass() { echo "ok   $1"; }
fail() { echo "FAIL $1: $2"; failed+=("$1"); }

installs() { find "$MISE_DATA_DIR/installs" -mindepth 2 -maxdepth 2 2>/dev/null | sort; }

# AC-6: 설치되지 않은 도구의 표준 출력에 설치 로그 미포함 (첫 실행이므로 먼저 확인)
out="$(cd "$tmp/work" && bash "$helper" aqua:jqlang/jq jq -n '"ok"' 2>"$tmp/err")"
if [ "$out" = '"ok"' ]; then pass AC-6; else fail AC-6 "stdout=$(printf '%q' "$out")"; fi

# AC-1: 고정 버전으로 실행, 키 여러 개
out="$(cd "$tmp/work" && bash "$helper" aqua:jqlang/jq jq --version 2>/dev/null)"
if [ "$out" = "jq-1.8.1" ]; then pass AC-1; else fail AC-1 "jq --version=$out"; fi
out="$(cd "$tmp/work" && bash "$helper" aqua:jqlang/jq,aqua:mikefarah/yq bash -c 'jq --version; yq --version' 2>/dev/null)"
if grep -qx 'jq-1.8.1' <<<"$out" && grep -q 'version v4.55.1' <<<"$out"; then
  pass "AC-1 (키 여러 개)"
else
  fail "AC-1 (키 여러 개)" "$out"
fi

# AC-2: 작업 디렉터리의 mise 설정 무시
mkdir -p "$tmp/work/consumer"
printf '[tools]\n"aqua:jqlang/jq" = "1.7.1"\njq = "1.7.1"\n' >"$tmp/work/consumer/mise.toml"
out="$(cd "$tmp/work/consumer" && bash "$helper" aqua:jqlang/jq jq --version 2>/dev/null)"
if [ "$out" = "jq-1.8.1" ]; then pass AC-2; else fail AC-2 "jq --version=$out"; fi

# AC-3: 목록에 없는 키는 아무것도 내려받지 않고 실패
for keys in aqua:no/such-tool 'aqua:mikefarah/yq,aqua:no/such-tool'; do
  find "$MISE_DATA_DIR/installs" -maxdepth 1 -name "*yq*" -exec rm -rf {} +
  before="$(installs)"
  if (cd "$tmp/work" && bash "$helper" "$keys" true 2>"$tmp/err"); then
    fail AC-3 "$keys: 성공으로 끝남"
  elif ! grep -q 'aqua:no/such-tool' "$tmp/err"; then
    fail AC-3 "$keys: 오류 메시지에 키 없음: $(cat "$tmp/err")"
  elif [ "$(installs)" != "$before" ]; then
    fail AC-3 "$keys: 설치 디렉터리 변경"
  else
    pass "AC-3 ($keys)"
  fi
done

# AC-4: mise가 없으면 설치 안내와 함께 실패
mkdir -p "$tmp/nobin"
ln -s "$(command -v dirname)" "$tmp/nobin/dirname"
if (cd "$tmp/work" && PATH="$tmp/nobin" "$BASH" "$helper" aqua:jqlang/jq jq --version 2>"$tmp/err"); then
  fail AC-4 "성공으로 끝남"
elif ! grep -q 'mise.jdx.dev' "$tmp/err"; then
  fail AC-4 "안내 없음: $(cat "$tmp/err")"
else
  pass AC-4
fi

# AC-5: 도구의 종료 코드 전달
(cd "$tmp/work" && bash "$helper" aqua:jqlang/jq jq -n 'halt_error(7)' >/dev/null 2>&1)
rc=$?
if [ "$rc" -eq 7 ]; then pass AC-5; else fail AC-5 "rc=$rc"; fi

# AC-9: 셸 메타 문자를 인자 그대로 전달
# shellcheck disable=SC2016 # 확장되지 않는 원문 전달이 목적
arg='$(touch pwned); `touch pwned2`'
out="$(cd "$tmp/work" && bash "$helper" aqua:jqlang/jq jq -rn --arg x "$arg" '$x' 2>/dev/null)"
if [ "$out" = "$arg" ] && [ ! -e "$tmp/work/pwned" ] && [ ! -e "$tmp/work/pwned2" ]; then
  pass AC-9
else
  fail AC-9 "out=$out"
fi

# AC-10: 레포 mise.toml의 aqua 외 백엔드에는 바로 윗줄 이유 주석
bad="$(awk '
  /^\[/ { in_tools = ($0 == "[tools]"); prev = ""; next }
  in_tools && /^[^#[:space:]]/ && $0 !~ /^"aqua:/ && prev !~ /^#/ { print NR": "$0 }
  { prev = $0 }
' "$repo/mise.toml")"
if [ -z "$bad" ]; then pass AC-10; else fail AC-10 "이유 주석 없는 항목: $bad"; fi

if [ "${#failed[@]}" -gt 0 ]; then
  echo "실패: ${failed[*]}"
  exit 1
fi
echo "모두 통과"
