#!/usr/bin/env bash
# yamllint 래퍼: 기본 설정 강제, 소비 레포의 yamllint 설정 미사용
set -euo pipefail

here="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
config="$here/../../defaults/.yamllint.yml"
# Windows Git Bash: yamllint.exe가 이해하는 경로 형식으로 변환
if command -v cygpath >/dev/null 2>&1; then
  config="$(cygpath -m "$config")"
fi

# github 형식: 위반을 PR의 해당 줄에 annotation으로 표시
format=auto
if [ -n "${GITHUB_ACTIONS:-}" ]; then format=github; fi

exec "$here/../run.sh" aqua:astral-sh/uv,pypi:yamllint yamllint -c "$config" -f "$format" "$@"
