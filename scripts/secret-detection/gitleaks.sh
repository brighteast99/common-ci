#!/usr/bin/env bash
# gitleaks 래퍼: 커밋하려고 stage한 변경에서 시크릿 검사
set -euo pipefail

here="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"

# 레포 설정에 기본 규칙의 상속이 없으면 gitleaks는 아무것도 찾지 않고 통과
# mise가 없으면 확인 생략: run.sh가 설치 방법을 안내하며 실패
if [ -f .gitleaks.toml ] && command -v mise >/dev/null 2>&1 &&
  [ "$(mise --no-config config get --file .gitleaks.toml extend.useDefault)" != true ]; then
  {
    echo ".gitleaks.toml에서 기본 규칙의 상속을 확인하지 못해 검사하지 않았습니다. 파일에 다음 설정이 있어야 합니다."
    echo
    echo "[extend]"
    echo "useDefault = true"
  } >&2
  exit 1
fi

# 레포 설정보다 우선하는 환경 변수 해제
unset GITLEAKS_CONFIG GITLEAKS_CONFIG_TOML

# git diff의 출력에 색상 코드가 있으면 gitleaks는 아무것도 찾지 않고 통과: 색상 설정을 이 실행에서만 해제
n="${GIT_CONFIG_COUNT:-0}"
export GIT_CONFIG_COUNT="$((n + 1))" "GIT_CONFIG_KEY_$n=color.diff" "GIT_CONFIG_VALUE_$n=never"

# --verbose: 규칙, 파일, 줄 번호, 예외 등록용 식별자 표시(없으면 개수만 표시)
# --redact: 출력에서 시크릿의 값 숨김
exec "$here/../run.sh" aqua:gitleaks/gitleaks \
  gitleaks git --pre-commit --staged --verbose --redact --no-banner --no-color "$@"
