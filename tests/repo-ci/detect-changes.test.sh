#!/usr/bin/env bash
# 변경 판정 스크립트(detect-changes.sh) 테스트
# 필요 조건: bash, grep
set -uo pipefail

here="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
all="pr-comment check-needs notify-discord tool-runtime security-scan lint secret-detection repo-ci"

failed=0

# expect <실행 대상(공백 구분, 출력 순서)> <바뀐 파일>...
expect() {
  local want="$1" out got line malformed=""
  shift
  out="$(printf '%s\n' "$@" | bash "$here/detect-changes.sh")"
  got="$(sed -n 's/=true$//p' <<<"$out" | tr '\n' ' ')"
  got="${got% }"
  # 모든 플래그의 출력 확인: 빠진 플래그는 job을 조용히 건너뛰는 원인
  line="$(sed -E 's/=(true|false)$//' <<<"$out" | tr '\n' ' ')"
  if [ "${line% }" != "$all" ]; then malformed=" (출력 형식 오류: $out)"; fi
  if [ "$got" = "$want" ] && [ -z "$malformed" ]; then
    echo "ok   $*"
  else
    echo "FAIL $*: 기대 [$want], 결과 [$got]$malformed"
    failed=1
  fi
}

# 부품과 관련 없는 파일
expect "" LICENSE
expect "" README.md AGENTS.md specs/lint/spec.md changes/006-lint/plan.md
expect "" _typos.toml
expect "" .github/dependabot.yml .github/workflows/README.md
expect "" ""

# AC-2: 부품이나 테스트가 사용하는 파일 하나
expect "pr-comment check-needs" actions/pr-comment/comment.js
expect "pr-comment" tests/pr-comment/run.sh
expect "check-needs" actions/check-needs/check.js
expect "check-needs" tests/check-needs/check.test.js
expect "notify-discord" actions/notify-discord/notify.js
expect "notify-discord" tests/notify-discord/run.sh
expect "tool-runtime" tests/tool-runtime/run.sh
expect "tool-runtime security-scan lint" actions/setup-mise/action.yml
expect "tool-runtime security-scan lint secret-detection repo-ci" scripts/run.sh
expect "tool-runtime security-scan lint secret-detection repo-ci" mise.toml
expect "security-scan" actions/security-scan/annotate.js
expect "security-scan" scripts/security-scan/scan.sh
expect "security-scan" tests/security-scan/fixtures/workflow.yml
expect "security-scan" defaults/.zizmor.yml
expect "security-scan" defaults/.poutine.yml
expect "lint" actions/lint/action.yml
expect "lint" scripts/lint/all.sh
expect "lint repo-ci" scripts/lint/actionlint.sh
expect "lint" tests/lint/run.sh
expect "lint" defaults/.yamllint.yml
expect "lint" defaults/_typos.toml
expect "secret-detection" scripts/secret-detection/gitleaks.sh
expect "secret-detection" tests/secret-detection/run.sh
expect "lint secret-detection repo-ci" .pre-commit-hooks.yaml
expect "repo-ci" .pre-commit-config.yaml
expect "repo-ci" .github/actionlint.yaml
expect "repo-ci" .github/workflows/move-tags.yml
expect "repo-ci" tests/repo-ci/run.sh
expect "repo-ci" tests/repo-ci/detect-changes.test.sh

# 여러 파일의 합집합, 이름이 비슷한 다른 경로
expect "pr-comment lint" tests/pr-comment/run.sh LICENSE tests/lint/run.sh
expect "" docs/scripts/run.sh actions/lint-extra/action.yml mise.toml.bak

# AC-3: 게이트와 부품 테스트의 실행 방법을 정의한 파일
expect "$all" .github/workflows/pr-gate.yml
expect "$all" .github/workflows/internal-test-actions.yml
expect "$all" tests/repo-ci/detect-changes.sh

exit "$failed"
