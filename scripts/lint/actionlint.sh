#!/usr/bin/env bash
# actionlint 래퍼: run 블록 검사를 위해 shellcheck를 함께 PATH에 추가
# SHELLCHECK_OPTS: run 블록에도 shellcheck 훅과 같은 심각도 기준 적용
set -euo pipefail

here="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
export SHELLCHECK_OPTS="--severity=warning"

exec "$here/../run.sh" aqua:rhysd/actionlint,aqua:koalaman/shellcheck actionlint -no-color "$@"
