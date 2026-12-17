#!/usr/bin/env bash
# check-needs 단위 테스트 실행 (internal-test-actions의 test-check-needs job이 호출)
set -euo pipefail
cd "$(dirname "$0")"
node --test
