#!/usr/bin/env bash
# pr-comment 단위 테스트 실행 (internal-test-actions의 test-pr-comment job이 호출)
set -euo pipefail
cd "$(dirname "$0")"
node --test ./*.test.js
