#!/usr/bin/env bash
# typos 래퍼: 기본 설정과 소비 레포의 typos 설정을 병합해 검사
set -euo pipefail

here="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
config="$here/../../defaults/_typos.toml"
# Windows Git Bash: typos.exe가 이해하는 경로 형식으로 변환
if command -v cygpath >/dev/null 2>&1; then
  config="$(cygpath -m "$config")"
fi

# --force-exclude: 인자로 받은 파일에도 설정의 extend-exclude 적용
# --color never: lint 액션의 problem matcher가 읽는 출력에 색상 코드 미포함
exec "$here/../run.sh" aqua:crate-ci/typos typos -c "$config" --force-exclude --color never "$@"
