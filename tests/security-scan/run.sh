#!/usr/bin/env bash
# security-scan 테스트 (internal-test-actions의 test-security-scan job이 호출)
# 1) annotate.js 단위 테스트
# 2) 시나리오마다 임시 git 저장소를 만들어 scan.sh 실행 후 check.js로 AC 판정
# 픽스처는 action.yml 이름이나 .github/workflows/ 경로에 두지 않음: 이 레포 자체 검사 시 발견 항목 방지
set -euo pipefail

here="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
root="$here/../.."
fixtures="$here/fixtures"
scan="$root/scripts/security-scan/scan.sh"

(cd "$here" && node --test)

work="$(mktemp -d)"
trap 'chmod -R u+rwx "$work" 2>/dev/null; rm -rf "$work"' EXIT

# 임시 git 저장소 초기화: poutine이 커밋 정보를 읽을 수 있도록 커밋 하나 생성
init_repo() {
  git -C "$1" init -q
  git -C "$1" add -A
  git -C "$1" -c user.name=test -c user.email=test@example.com -c commit.gpgsign=false commit -q -m fixture
}

# 기본 저장소: 워크플로, composite action, Dependabot 설정
make_repo() {
  local dir="$1"
  mkdir -p "$dir/.github/workflows" "$dir/actions/sample"
  cp "$fixtures/workflow.yml" "$dir/.github/workflows/ci.yml"
  cp "$fixtures/composite-action.yml" "$dir/actions/sample/action.yml"
  cp "$fixtures/dependabot.yml" "$dir/.github/dependabot.yml"
  init_repo "$dir"
}

# 시나리오 실행: 출력은 <시나리오>/out, 실패한 검사는 failed.txt, 표준 출력은 stdout.log
run_scan() {
  local name="$1"
  local dir="$work/$name/repo"
  local output="$work/$name/github_output"
  : >"$output"
  (cd "$dir" && GITHUB_OUTPUT="$output" "$scan" "$work/$name/out") >"$work/$name/stdout.log"
  sed -n 's/^failed=//p' "$output" >"$work/$name/failed.txt"
}

# AC-1, AC-4, AC-6, AC-10
make_repo "$work/base/repo"
run_scan base

# AC-3: 호출 레포의 zizmor 설정 무시
make_repo "$work/config/repo"
cp "$fixtures/zizmor-disable.yml" "$work/config/repo/zizmor.yml"
cp "$fixtures/zizmor-disable.yml" "$work/config/repo/.github/zizmor.yml"
run_scan config

# AC-5: 인라인 예외 주석
make_repo "$work/ignore/repo"
sed -i 's/# injection$/# zizmor: ignore[template-injection]/' "$work/ignore/repo/.github/workflows/ci.yml"
run_scan ignore

# AC-7: 온라인 검사(GH_TOKEN 필요)
mkdir -p "$work/online/repo/.github/workflows"
cp "$fixtures/impostor.yml" "$work/online/repo/.github/workflows/impostor.yml"
init_repo "$work/online/repo"
run_scan online

# AC-8: 읽을 수 없는 디렉터리로 poutine만 오류 유도
# poutine은 디렉터리 순회 중 읽기 오류에서 중단, zizmor는 .gitignore에 있는 경로를 순회하지 않음
make_repo "$work/broken/repo"
echo 'locked/' >"$work/broken/repo/.gitignore"
mkdir "$work/broken/repo/locked"
chmod 000 "$work/broken/repo/locked"
run_scan broken

# AC-9: 파일 이름과 내용의 셸 메타 문자, 표현식 문자열
mkdir -p "$work/metachar/repo/.github/workflows"
# shellcheck disable=SC2016 # 파일 이름에 넣을 리터럴 문자열
cp "$fixtures/metachar.yml" "$work/metachar/repo/.github/workflows/"'$(touch pwned-name).yml'
init_repo "$work/metachar/repo"
run_scan metachar

node "$here/check.js" "$work" "$root/mise.toml"
