#!/usr/bin/env bash
# gitleaks 래퍼: 커밋하려고 stage한 변경에서 시크릿 검사
set -euo pipefail

here="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"

# --verbose: 규칙, 파일, 줄 번호, 예외 등록용 식별자 표시(없으면 개수만 표시)
# --redact: 출력에서 시크릿의 값 숨김
exec "$here/../run.sh" aqua:gitleaks/gitleaks \
  gitleaks git --pre-commit --staged --verbose --redact --no-banner --no-color "$@"
