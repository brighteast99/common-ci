#!/usr/bin/env bash
# 실행 헬퍼: mise.toml에 고정한 버전으로 도구 실행
# 사용법: run.sh <도구 키>[,<도구 키>...] <명령> [인자...]
# --no-config: 작업 디렉터리, 상위 디렉터리, 사용자 전역의 mise 설정 미사용
set -euo pipefail

if ! command -v mise >/dev/null 2>&1; then
  echo "run.sh: mise가 필요합니다. 설치 방법: https://mise.jdx.dev/getting-started.html" >&2
  exit 1
fi

if [ "$#" -lt 2 ]; then
  echo "run.sh: 사용법: run.sh <도구 키>[,<도구 키>...] <명령> [인자...]" >&2
  exit 1
fi

here="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
mise_toml="$here/../mise.toml"
# Windows Git Bash: mise.exe가 이해하는 경로 형식으로 변환
if command -v cygpath >/dev/null 2>&1; then
  mise_toml="$(cygpath -m "$mise_toml")"
fi

IFS=',' read -ra keys <<<"$1"
shift

# 버전을 모두 읽은 뒤 실행: 목록에 없는 키가 있으면 아무 도구도 내려받지 않음
specs=()
for key in "${keys[@]}"; do
  if [ -z "$key" ] || ! ver="$(mise --no-config config get --file "$mise_toml" "tools.\"${key}\"" 2>/dev/null)" || [ -z "$ver" ]; then
    echo "run.sh: mise.toml에 '${key}'가 없음" >&2
    exit 1
  fi
  specs+=("${key}@${ver}")
done

exec mise --no-config exec "${specs[@]}" -- "$@"
