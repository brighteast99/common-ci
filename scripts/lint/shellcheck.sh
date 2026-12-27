#!/usr/bin/env bash
# shellcheck 래퍼: 심각도 기준 고정
# SHELLCHECK_OPTS 덮어쓰기: 개발자 환경의 값에 따라 결과가 달라지는 문제 방지
set -euo pipefail

here="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
export SHELLCHECK_OPTS="--severity=warning --external-sources"

# gcc 형식: lint 액션의 problem matcher가 읽는 한 줄 출력
if [ -n "${GITHUB_ACTIONS:-}" ]; then
  SHELLCHECK_OPTS="$SHELLCHECK_OPTS --format=gcc"
fi

exec "$here/../run.sh" aqua:koalaman/shellcheck shellcheck "$@"
