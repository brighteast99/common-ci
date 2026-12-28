---
id: "007"
plan: ./plan.md
status: approved
analyze: passed
---

# 007 이 레포의 PR 게이트와 정기 보안 검사 작업 목록

T-8을 제외한 작업은 로컬에서 끝낼 수 있습니다. T-8은 push와 PR 생성이 필요하므로 실행하기 전에 승인을 받습니다.

- [x] T-1 (D-2): 변경 판정을 스크립트로 분리하고, 부품 테스트 워크플로를 `workflow_call`로 바꿉니다.
  - 대상 파일: `tests/repo-ci/detect-changes.sh`, `tests/repo-ci/detect-changes.test.sh`, `.github/workflows/internal-test-actions.yml`
  - 완료 조건:
    - 판정 스크립트가 표준 입력의 파일 목록으로 부품별 플래그와 `repo-ci` 플래그를 출력하고, 경로 패턴이 plan D-2, D-3과 같습니다.
    - 워크플로의 트리거는 `workflow_call`뿐이고 `concurrency`가 없습니다. `detect-changes` job은 판정하기 전에 판정 테스트를 항상 실행합니다.
    - mise 확인 step에서 SC2337이 보고되지 않습니다.
  - 검증 방법:
    - Linux 컨테이너와 Windows의 Git Bash에서 `tests/repo-ci/detect-changes.test.sh`가 통과합니다(repo-ci AC-2, AC-3). 테스트는 문서만 바꾼 목록에서 모든 플래그가 `false`인지도 확인합니다.
    - 패턴 하나를 임시로 지우면 이 테스트가 실패합니다.
  - 선행 작업: 없음
- [x] T-2 (D-3, D-4, D-5): lint 예외와 개발용 훅을 추가하고, 이를 확인하는 테스트를 작성합니다.
  - 대상 파일: `.github/actionlint.yaml`, `.pre-commit-config.yaml`, `tests/repo-ci/run.sh`, `.github/workflows/internal-test-actions.yml`
  - 완료 조건:
    - 예외는 plan D-4의 세 묶음뿐이고, 묶음마다 이슈 링크 주석이 있습니다.
    - 개발용 훅 다섯 개가 작업 디렉터리의 `scripts/lint/` 래퍼를 실행합니다.
    - `test-repo-ci` job이 `repo-ci` 플래그에 따라 `tests/repo-ci/run.sh`를 실행합니다.
  - 검증 방법:
    - Linux 컨테이너와 Windows의 Git Bash에서 `tests/repo-ci/run.sh`가 통과합니다(repo-ci AC-11, AC-10의 이슈 링크).
    - 훅 정의 하나를 임시로 다르게 고친 경우와 이슈 링크를 임시로 지운 경우에 각각 이 테스트가 실패합니다.
  - 선행 작업: T-1
- [x] T-3 (D-1): PR 게이트 워크플로를 작성합니다.
  - 대상 파일: `.github/workflows/pr-gate.yml`
  - 완료 조건: 트리거, job 네 개, job별 권한, `concurrency`가 plan D-1과 같습니다.
  - 검증 방법: 워크플로 파일을 plan D-1의 표와 대조하고, actionlint와 워크플로 스키마 검증 훅이 통과하는지 확인합니다. 실제 실행 결과는 T-8에서 확인합니다.
  - 선행 작업: T-2
- [x] T-4 (D-6): main의 보안 검사 워크플로를 작성합니다.
  - 대상 파일: `.github/workflows/security-scan.yml`
  - 완료 조건: main의 `push`와 매주 월요일 00:17 UTC의 `schedule`로 실행되고, job의 step과 권한이 게이트의 `security-scan` job과 같습니다.
  - 검증 방법: 워크플로 파일의 일정과 권한을 plan D-6과 대조하고, actionlint와 워크플로 스키마 검증 훅이 통과하는지 확인합니다. 실제 실행 결과는 main 반영 후 확인합니다.
  - 선행 작업: T-3
- [x] T-5 (D-7): 자동 갱신의 대기 기간을 7일로 지정합니다.
  - 대상 파일: `.github/dependabot.yml`
  - 완료 조건: `github-actions` 생태계에 `cooldown.default-days: 7`이 있습니다.
  - 검증 방법: zizmor의 `dependabot-cooldown` 발견 항목이 없어졌는지 확인합니다(repo-ci AC-12).
  - 선행 작업: 없음
- [x] T-6 (D-8): 조립 예시와 레포 문서를 갱신합니다.
  - 대상 파일: `actions/check-needs/README.md`, `README.md`, `AGENTS.md`
  - 완료 조건: 예시와 조립 조건 다섯 가지, 루트 README의 링크, AGENTS.md의 내용이 plan D-8과 같습니다.
  - 검증 방법: 예시를 임시 워크플로 파일로 옮겨 actionlint와 워크플로 스키마 검증을 실행합니다. 문서에 적은 경로와 규칙을 실제 파일과 대조합니다. 보안 검사와 조립 조건은 T-9에서 확인합니다.
  - 선행 작업: T-4
- [x] T-7 (D-1~D-7): 레포 전체를 로컬에서 검사합니다.
  - 대상: T-1부터 T-6까지의 결과를 모두 커밋한 변경 브랜치
  - 완료 조건: lint, 보안 검사, 개발용 훅이 아래의 기대한 결과로 끝납니다.
  - 검증 방법:
    - Linux 컨테이너에서 `scripts/lint/all.sh`가 통과합니다(repo-ci AC-10).
    - Linux 컨테이너와 Windows의 Git Bash에서 개발용 훅을 전체 파일에 실행하면 통과합니다. 임시 사본에 훅을 설치하고 warning 수준의 문제가 있는 스크립트를 커밋하면 커밋이 중단됩니다(repo-ci AC-9).
    - Linux 컨테이너에서 `scripts/security-scan/scan.sh`를 실행하면 대기 기간과 과도한 권한에 대한 발견 항목이 없습니다. 게이트에서 쓰기 권한이 있는 job은 `security-scan`과 `pr-gate`뿐입니다(repo-ci AC-12, AC-14).
  - 선행 작업: T-1, T-2, T-3, T-4, T-5, T-6
- [x] T-8 (D-1, D-2): GitHub 호스트 러너에서 게이트를 확인합니다.
  - 대상: 이 변경의 PR, 변경 브랜치를 base로 하는 임시 PR
  - 완료 조건: 두 PR의 실행이 아래의 기대한 결과로 끝나고, 임시 PR이 닫혀 있습니다.
  - 검증 방법:
    - 이 변경의 PR에서 모든 부품 테스트와 집계 job이 성공합니다. `lint` job과 `security-scan` job의 결과로 repo-ci AC-10, AC-12, AC-14를 다시 확인합니다.
    - 임시 PR에 `LICENSE`만 고친 커밋(repo-ci AC-1), lint 위반만 있는 커밋과 부품 테스트가 실패하는 커밋(repo-ci AC-4), 연달아 push한 커밋 두 개(repo-ci AC-5)를 차례로 실행합니다.
    - 변경 브랜치의 push, 이 변경의 PR 생성, 임시 PR의 브랜치 push와 생성은 실행 전에 각각 승인을 받습니다.
  - 선행 작업: T-7
- [x] T-9 (D-8): 조립 예시를 로컬에서 정적으로 검사합니다.
  - 대상 파일: `actions/check-needs/README.md`의 PR 게이트 예시
  - 완료 조건: 정적 검사에서 위반과 발견 항목이 없고, 예시가 plan D-8의 조립 조건과 일치합니다.
  - 검증 방법: 예시를 임시 디렉터리에 옮겨 actionlint, yamllint, 워크플로 스키마 검증, zizmor, poutine을 실행합니다(repo-ci AC-13). 다른 레포에서 실제로 실행하지는 않습니다.
  - 선행 작업: T-6

## 반영 후 확인

다음 AC는 기본 브랜치의 워크플로나 Dependabot에 의존하므로 merge 전에 확인할 수 없습니다. 검수 결과에는 "반영 후 확인"으로 기록하고, 확인한 결과는 이 변경의 PR에 코멘트로 남깁니다.

| AC | 확인할 내용 |
| --- | --- |
| repo-ci AC-6 | Dependabot이 이 레포에 여는 첫 PR에서 집계 job이 성공합니다. |
| repo-ci AC-7 | main 반영으로 보안 검사가 실행되고, code scanning에 main 분석이 생성됩니다. |
| repo-ci AC-8 | 첫 월요일의 `schedule` 실행이 main을 검사합니다. |

## analyze 결과

| 점검 | 결과 | 내용 |
| --- | --- | --- |
| 추적 | 통과 | FR-1~FR-14와 NFR-1, NFR-2가 D-1~D-8과 T-1~T-7로 이어집니다. AC-1~AC-5, AC-9~AC-14는 T-1, T-2, T-5, T-7, T-8, T-9에서, AC-6~AC-8은 "반영 후 확인"에서 검증합니다. |
| 모순 | 통과 | 트리거, job별 권한, 경로 패턴, lint 예외의 범위, 검증 시점이 문서 사이에서 일치합니다. |
| 요구사항 충돌 | 통과 | 바뀐 부품만 테스트하는 FR-2와 모든 부품을 테스트하는 FR-3은 적용 조건이 다릅니다. 건너뛴 테스트는 호출된 워크플로 안에서 처리되므로 FR-4와 FR-5를 함께 만족할 수 있습니다. |
| 용어 | 통과 | `tests` job은 부품 테스트 워크플로 전체를, `test-repo-ci` job은 이 레포의 설정 테스트를 가리킵니다. |
| 남은 결정 | 통과 | 미결이나 보류 상태인 항목이 없습니다. |
| 범위 | 통과 | 모든 작업에 plan의 근거가 있습니다. |

### 발견한 문제

없습니다.

### 참고

- `tests/security-scan/run.sh`에 이슈 링크가 없는 shellcheck 예외 주석(SC2016)이 있습니다. shellcheck 훅은 warning 이상만 보고하고 SC2016은 info 수준이므로 이 주석은 필요하지 않습니다. 다른 lint 훅에 예외를 두지 않는다는 plan D-4에 따라 T-2에서 지웁니다.
- NFR-2의 지원 환경 가운데 macOS는 AC-9의 확인 대상에 없습니다.

## 검수 결과

AC-1, AC-4, AC-5는 변경 브랜치를 base로 하는 임시 PR에서, 나머지 GitHub 실행은 이 변경의 PR에서 확인했습니다. 다른 레포에서 조립 예시를 실제로 실행한 결과는 확인하지 않았습니다.

| AC | 결과 | 근거 |
| --- | --- | --- |
| repo-ci AC-1 | 통과 | `LICENSE`만 고친 커밋에서 `lint`와 `security-scan` 성공, 부품 테스트 job 6개 `skipped`, `pr-gate` 성공. 호출된 워크플로의 job을 건너뛰어도 `tests`의 결과는 `success` |
| repo-ci AC-2 | 통과 | `tests/repo-ci/detect-changes.test.sh` 32건을 Linux 컨테이너, Windows의 Git Bash, PR CI에서 통과 |
| repo-ci AC-3 | 통과 | AC-2와 같은 테스트에서 확인. 이 변경의 PR에서도 부품 테스트 job 6개가 모두 실행되어 성공 |
| repo-ci AC-4 | 통과 | shellcheck SC2034(warning) 위반을 넣은 커밋에서 `lint`와 `pr-gate` 실패. 실패하는 pr-comment 테스트를 넣은 커밋에서 `tests`와 `pr-gate` 실패 |
| repo-ci AC-5 | 통과 | 실행 중에 새 커밋을 push하자 앞선 실행이 `cancelled`로 끝나고, 새 커밋의 `pr-gate`가 성공 |
| repo-ci AC-6 | 반영 후 확인 | "반영 후 확인" 절 참고 |
| repo-ci AC-7 | 반영 후 확인 | "반영 후 확인" 절 참고 |
| repo-ci AC-8 | 반영 후 확인 | "반영 후 확인" 절 참고 |
| repo-ci AC-9 | 통과 | Linux 컨테이너와 Windows의 Git Bash에서 개발용 훅 5개가 전체 파일에 대해 통과하고, warning 수준의 문제가 있는 스크립트의 커밋이 중단됨 |
| repo-ci AC-10 | 통과 | Linux 컨테이너의 `scripts/lint/all.sh`와 PR의 `lint` job 통과. `tests/repo-ci/run.sh`에서 이슈 링크 확인 |
| repo-ci AC-11 | 통과 | `tests/repo-ci/run.sh` 6건을 Linux 컨테이너, Windows의 Git Bash, PR CI에서 통과 |
| repo-ci AC-12 | 통과 | Linux 컨테이너의 `scripts/security-scan/scan.sh`와 PR의 code scanning에서 zizmor 발견 항목 0건 |
| repo-ci AC-13 | 통과 | 예시에 대해 actionlint, yamllint, 워크플로 스키마 검증, zizmor(오프라인), poutine 통과. plan D-8의 조립 조건과 일치 |
| repo-ci AC-14 | 통과 | AC-12와 같은 검사에서 권한에 대한 발견 항목 없음. 게이트에서 쓰기 권한이 있는 job은 `security-scan`과 `pr-gate`뿐임 |
