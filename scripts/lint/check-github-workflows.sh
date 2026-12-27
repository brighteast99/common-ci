#!/usr/bin/env bash
# check-jsonschema 래퍼: 도구에 내장된 GitHub 스키마 사용, 네트워크 조회 없음
set -euo pipefail

here="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"

exec "$here/../run.sh" aqua:astral-sh/uv,pypi:check-jsonschema \
  check-jsonschema --builtin-schema vendor.github-workflows "$@"
