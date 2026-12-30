#!/usr/bin/env bash
# 현재 레포에서 Git이 추적하는 모든 파일에 lint 훅 전체 실행
# 훅 정의는 .pre-commit-hooks.yaml 재사용: 로컬 훅과 같은 기준과 파일 선택
# 소비 레포의 .pre-commit-config.yaml 미사용
set -euo pipefail

root="$(cd "$(dirname "${BASH_SOURCE[0]}")/../.." && pwd)"
hooks=(yamllint shellcheck actionlint check-github-workflows check-github-actions typos)
# pre-commit이 건너뛸 훅의 목록: 호출한 job의 값과 관계없이 모든 훅 실행
unset SKIP

config="$(mktemp)"
trap 'rm -f "$config"' EXIT
{
  printf 'repos:\n  - repo: local\n    hooks:\n'
  while IFS= read -r line; do
    # 레포 밖에서 실행하므로 entry를 절대 경로로 변환
    printf '      %s\n' "${line/entry: scripts\//entry: "$root"/scripts/}"
  done <"$root/.pre-commit-hooks.yaml"
} >"$config"

failed=()
for hook in "${hooks[@]}"; do
  # problem matcher는 해당 훅의 출력에만 적용: 출력 형식이 비슷한 다른 훅의 결과를 잘못 읽는 문제 방지
  matcher="$root/actions/lint/$hook-matcher.json"
  if [ -n "${GITHUB_ACTIONS:-}" ] && [ -f "$matcher" ]; then
    echo "::add-matcher::$matcher"
  fi
  "$root/scripts/run.sh" aqua:astral-sh/uv,pypi:pre-commit \
    pre-commit run "$hook" --config "$config" --all-files --color never || failed+=("$hook")
  if [ -n "${GITHUB_ACTIONS:-}" ] && [ -f "$matcher" ]; then
    echo "::remove-matcher owner=$hook::"
  fi
done

if [ "${#failed[@]}" -gt 0 ]; then
  for hook in "${failed[@]}"; do
    echo "::error title=lint::$hook 검사가 실패했습니다. 로그를 확인하세요."
  done
  exit 1
fi
