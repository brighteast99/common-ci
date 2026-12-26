#!/usr/bin/env bash
# 검사 스크립트: 작업 디렉터리를 zizmor(설정 분석)와 poutine(공급망 분석)으로 검사
# 사용법: scan.sh <출력 디렉터리>
# 출력: <출력 디렉터리>/zizmor.sarif, poutine.sarif (오류로 끝난 도구의 파일은 미생성)
#       $GITHUB_OUTPUT의 failed: 오류로 끝난 도구 이름(쉼표 구분, 없으면 빈 값)
# 온라인 검사: GH_TOKEN 환경 변수가 있으면 zizmor가 GitHub API 조회 검사까지 수행
# 종료 코드: 항상 0(실패 판정은 호출한 액션의 마지막 step이 수행)
set -uo pipefail

if [ "$#" -ne 1 ]; then
  echo "scan.sh: 사용법: scan.sh <출력 디렉터리>" >&2
  exit 1
fi

out="$1"
here="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
root="$here/../.."
run="$root/scripts/run.sh"
zizmor_config="$root/defaults/.zizmor.yml"
poutine_config="$root/defaults/.poutine.yml"
zizmor_key="aqua:zizmorcore/zizmor"
poutine_key="github:boostsecurityio/poutine"

mkdir -p "$out"
rm -f "$out/zizmor.sarif" "$out/poutine.sarif"
failed=()

# 도구 버전 기록: 내려받기 실패도 여기서 드러나며, 실패한 도구는 검사 생략
echo "::group::도구 버전"
zizmor_ok=true
poutine_ok=true
"$run" "$zizmor_key" zizmor --version || zizmor_ok=false
"$run" "$poutine_key" poutine version || poutine_ok=false
echo "::endgroup::"

# zizmor: SARIF 모드는 발견 항목이 있어도 0, 오류일 때만 0이 아닌 코드
if $zizmor_ok && "$run" "$zizmor_key" zizmor --format sarif --config "$zizmor_config" . >"$out/zizmor.sarif"; then
  :
else
  rm -f "$out/zizmor.sarif"
  failed+=(zizmor)
fi

# poutine: --config 지정 시 작업 디렉터리의 .poutine.yml, .github/poutine.yml 미사용
if $poutine_ok && "$run" "$poutine_key" poutine analyze_local . --format sarif --quiet --disable-version-check \
  --config "$poutine_config" >"$out/poutine.sarif"; then
  :
else
  rm -f "$out/poutine.sarif"
  failed+=(poutine)
fi

joined="$(IFS=','; echo "${failed[*]}")"
if [ -n "${GITHUB_OUTPUT:-}" ]; then
  echo "failed=${joined}" >>"$GITHUB_OUTPUT"
fi
echo "실패한 검사: ${joined:-없음}"
exit 0
