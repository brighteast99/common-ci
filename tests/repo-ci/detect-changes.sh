#!/usr/bin/env bash
# 변경 판정: 바뀐 파일 목록에서 실행할 테스트 결정
# 입력: 표준 입력으로 받는 레포 루트 기준 경로(줄 구분)
# 출력: 테스트마다 <이름>=true|false 한 줄($GITHUB_OUTPUT 형식)
# 경로 패턴: 부품과 그 테스트가 사용하는 모든 파일. 부품을 추가하거나 의존 파일을 바꾸면 함께 수정
set -euo pipefail

changed="$(cat)"

# 게이트와 테스트 실행 방법의 정의: 바뀌면 모든 테스트 실행
all='^\.github/workflows/(pr-gate|internal-test-actions)\.yml$|^tests/repo-ci/detect-changes\.sh$'

flag() {
  if grep -qE "$2|$all" <<<"$changed"; then echo "$1=true"; else echo "$1=false"; fi
}

flag pr-comment '^(actions|tests)/pr-comment/'
flag check-needs '^(actions|tests)/check-needs/|^actions/pr-comment/'
flag notify-discord '^(actions|tests)/notify-discord/'
flag tool-runtime '^(actions/setup-mise|tests/tool-runtime)/|^scripts/run\.sh$|^mise\.toml$'
flag security-scan '^(actions|scripts|tests)/security-scan/|^actions/setup-mise/|^defaults/\.(zizmor|poutine)\.yml$|^scripts/run\.sh$|^mise\.toml$'
flag lint '^(actions|scripts|tests)/lint/|^actions/setup-mise/|^defaults/(\.yamllint\.yml|_typos\.toml)$|^scripts/run\.sh$|^mise\.toml$|^\.pre-commit-hooks\.yaml$'
flag secret-detection '^(scripts|tests)/secret-detection/|^scripts/run\.sh$|^mise\.toml$|^\.pre-commit-hooks\.yaml$'
flag repo-ci '^\.github/(workflows/[^/]+\.ya?ml|actionlint\.yaml)$|^\.pre-commit-(config|hooks)\.yaml$|^tests/repo-ci/|^scripts/(run|lint/actionlint)\.sh$|^mise\.toml$'
