---
id: "007"
change: ./change.md
status: approved
---

# 007 이 레포의 PR 게이트와 정기 보안 검사 구현 계획

## 접근 방식

`pull_request`로 실행되는 `pr-gate.yml`을 추가합니다. 이 워크플로는 lint 액션, 보안 검사 액션, 부품 테스트 워크플로를 각각 job으로 실행하고, 마지막 `pr-gate` job이 `check-needs` 액션으로 세 결과를 판정합니다. 부품 테스트 워크플로 `internal-test-actions.yml`은 `workflow_call`로 바꾸어 이 게이트에서만 호출합니다. 바뀐 부품을 판정하는 일은 지금처럼 부품 테스트 워크플로가 맡으므로, 게이트에 별도의 판정 job을 두지 않습니다.

main의 보안 검사는 `security-scan.yml`이 `push`와 `schedule`로 실행합니다. 개발용 훅은 `.pre-commit-config.yaml`에서 작업 디렉터리의 lint 스크립트를 직접 실행합니다. 이 레포의 액션과 워크플로는 모두 `$/`로 참조하므로, PR에서 고친 부품이 그 PR의 검사에 그대로 사용됩니다.

## 설계 항목

### D-1: PR 게이트 워크플로 (FR-1, FR-4, FR-5, FR-6, FR-7, NFR-1)

- `.github/workflows/pr-gate.yml`의 트리거는 필터가 없는 `pull_request`입니다. 경로 필터를 두면 필터에 걸린 PR에서 집계 job이 결과를 보고하지 않습니다.
- job 구성은 다음과 같습니다. 워크플로 최상위에는 `permissions: {}`를 지정합니다.

  | job | 실행 내용 | 권한 |
  | --- | --- | --- |
  | `lint` | 체크아웃 후 `$/actions/lint` | `contents: read` |
  | `security-scan` | 체크아웃 후 `$/actions/security-scan` | `contents: read`, `security-events: write` |
  | `tests` | `$/.github/workflows/internal-test-actions.yml` 호출 | `contents: read` |
  | `pr-gate` | `if: always()`, `$/actions/check-needs`에 `toJSON(needs)` 전달 | `pull-requests: write` |

- 호출된 워크플로의 토큰 권한은 호출한 job의 권한을 넘을 수 없습니다. 부품 테스트 job은 모두 `contents: read`만 사용하므로 `tests` job에도 이 권한만 줍니다.
- `pr-gate` job에는 `allowed-skips`와 `allowed-failures`를 지정하지 않습니다. 부품 테스트의 건너뜀은 호출된 워크플로 안에서 일어나고, `tests` job 자체는 항상 실행됩니다. 어떤 이유로든 `tests` job의 결과가 `success`가 아니면 게이트가 실패합니다.
- 워크플로 수준의 `concurrency` 그룹은 `${{ github.workflow }}-${{ github.event.pull_request.number }}`이고 `cancel-in-progress: true`입니다. 호출된 워크플로에서 `github.workflow`는 호출한 워크플로의 이름이 되므로, `internal-test-actions.yml`에 같은 그룹을 두면 게이트가 취소됩니다. 이 파일에는 `concurrency`를 두지 않습니다.
- 쓰기 권한이 없는 PR에서 보안 검사 액션은 업로드 대신 annotation을 남깁니다. `check-needs`는 코멘트를 남기지 못해도 판정 결과를 바꾸지 않으므로, 게이트에 별도의 분기를 두지 않습니다.

### D-2: 부품 테스트 워크플로 (FR-2, FR-3)

- `internal-test-actions.yml`의 트리거를 `workflow_call`로 바꿉니다. 호출된 워크플로에서도 `github.event`는 호출한 `pull_request` 이벤트이므로 `BASE_SHA`는 그대로 사용할 수 있습니다.
- 경로 판정을 `tests/repo-ci/detect-changes.sh`로 옮깁니다. 이 스크립트는 바뀐 파일 목록을 표준 입력으로 받아 부품별 플래그를 출력합니다.
- 부품별 경로는 부품이나 그 테스트가 사용하는 파일을 모두 포함합니다. 현재 패턴에서 빠진 경로를 다음과 같이 추가합니다.

  | 부품 | 추가하는 경로 |
  | --- | --- |
  | check-needs | `actions/pr-comment/` |
  | security-scan | `actions/setup-mise/`, `scripts/run.sh` |

- `pr-gate.yml`, `internal-test-actions.yml`, `tests/repo-ci/detect-changes.sh`가 바뀌면 모든 플래그가 `true`입니다.
- 바뀐 파일은 `git -c core.quotePath=false diff --name-only --no-renames`로 구합니다. 이름 변경을 추적하면 부품 디렉터리 밖으로 옮긴 파일의 원래 경로가 목록에 나오지 않습니다.
- `detect-changes` job은 판정하기 전에 `tests/repo-ci/detect-changes.test.sh`를 항상 실행합니다. 판정 스크립트의 결함 때문에 그 결함을 찾는 테스트까지 건너뛰는 일을 막습니다.
- mise 확인 step의 `find | grep -q`(SC2337)는 `find -print -quit`의 출력이 비어 있는지 확인하는 방식으로 고칩니다.

### D-3: 이 레포의 설정 테스트 (FR-10, FR-11, FR-12)

- `tests/repo-ci/run.sh`가 다음을 확인하고, `internal-test-actions.yml`의 `test-repo-ci` job이 실행합니다. 워크플로, lint 예외, 개발용 훅 설정, 훅 정의, `tests/repo-ci/`, `mise.toml`이 바뀐 PR에서 실행합니다.
  - 개발용 훅의 정의가 `.pre-commit-hooks.yaml`의 정의와 같습니다.
  - lint 예외의 각 항목 묶음 위에 도구의 이슈 링크가 있습니다.
  - `move-tags.yml`의 내용을 메모리에서 바꾸어 actionlint의 표준 입력으로 넘기면, 존재하지 않는 `concurrency` 키, 정의되지 않은 액션 입력, 버전이 없는 서드파티 액션 참조가 각각 보고됩니다.

### D-4: lint 예외 (FR-11, FR-12)

- `.github/actionlint.yaml`에 다음 예외만 둡니다. 모든 패턴은 오류 메시지의 시작 부분부터 일치시킵니다.

  | 적용 파일 | 제외하는 오류 | 이슈 |
  | --- | --- | --- |
  | 모든 워크플로 | `$/actions/`로 시작하는 액션 참조와 `$/.github/workflows/`로 시작하는 워크플로 참조의 형식 오류 | rhysd/actionlint#711 |
  | `move-tags.yml` | `concurrency`의 `queue` 키 | rhysd/actionlint#657 |
  | `move-tags.yml` | `create-github-app-token@v3`의 `client-id`, `app-id` 입력 | rhysd/actionlint#648 |

- 다른 lint 훅에는 예외를 두지 않습니다.

### D-5: 개발용 훅 (FR-10, NFR-2)

- `.pre-commit-config.yaml`에 `repo: local`로 lint 훅 다섯 개를 정의합니다. `entry`는 `scripts/lint/`의 래퍼이므로 커밋하지 않은 수정도 바로 적용됩니다.
- 훅의 `id`, `types`, `files`, `exclude_types`, `entry`는 `.pre-commit-hooks.yaml`과 같게 유지합니다. 두 파일이 달라지면 D-3의 테스트가 실패합니다.

### D-6: main의 보안 검사 (FR-8, FR-9, NFR-1)

- `.github/workflows/security-scan.yml`은 main 브랜치의 `push`와 매주 월요일 00:17 UTC의 `schedule`로 실행합니다. 매시 정각에는 GitHub의 부하가 몰려 실행이 지연되기 쉬우므로 정각을 피합니다.
- job은 게이트의 `security-scan` job과 같은 step과 권한을 사용합니다.
- `concurrency`를 두지 않습니다. 커밋마다 분석이 남아야 하므로 이전 실행을 취소하지 않습니다.

### D-7: 자동 갱신 대기 기간 (FR-13)

- `.github/dependabot.yml`에 `cooldown.default-days: 7`을 지정합니다. GitHub의 기본 대기 기간은 3일이고, zizmor는 7일보다 짧은 기간을 발견 항목으로 보고합니다. `cooldown`은 보안 업데이트에 적용되지 않습니다.
- `github-actions` 생태계는 SemVer 단위별 기간을 지원하지 않으므로 `default-days`만 사용합니다.

### D-8: 문서 (FR-14)

- `actions/check-needs/README.md`의 사용 예시를 lint, 보안 검사, 자체 테스트, 집계 job으로 구성한 PR 게이트 예시로 확장합니다. 조립할 때 지켜야 할 조건으로 다음을 적습니다.
  - 집계 job의 `if: always()`와 `toJSON(needs)`
  - `needs`에 모든 검사 job을 나열
  - 경로에 따라 건너뛸 검사는 `on.pull_request.paths` 대신 job의 `if`로 판정하고, 건너뛸 수 있는 job만 `allowed-skips`에 지정
  - 호출하는 reusable workflow에 게이트와 같은 `concurrency` 그룹을 두지 않음
  - 보안 발견 항목은 게이트를 실패시키지 않으며, merge를 막으려면 code scanning 규칙이 필요
- 루트 `README.md`에는 이 예시로 연결하는 링크만 추가합니다.
- `AGENTS.md`에는 이 레포 전용 워크플로와 개발용 훅의 위치, `tests/repo-ci/`의 역할, 두 훅 정의를 함께 고쳐야 한다는 규칙을 추가합니다. actionlint 예외에 대한 기존 문단은 D-4의 내용에 맞게 고칩니다.

## 기술 선택과 이유

| 결정 | 선택 | 기각한 대안 | 이유 |
| --- | --- | --- | --- |
| 변경 판정의 위치 | 부품 테스트 워크플로 안의 `detect-changes` | 게이트에 판정 job을 두고 테스트 호출을 건너뜀(회사 레포의 방식) | 이미 부품 단위로 판정하고 있어 판정이 중복되지 않습니다. `tests` job이 항상 실행되므로 건너뜀 허용 목록도 필요하지 않습니다. |
| 판정 로직의 형태 | 표준 입력을 받는 스크립트 | 워크플로의 `run` 블록 | 러너 없이 여러 파일 목록으로 AC-2와 AC-3을 확인할 수 있습니다. |
| 개발용 훅의 참조 | `repo: local` | 이 레포를 `rev`로 참조 | `rev`는 커밋된 버전을 실행하므로, 훅을 고치는 중에는 수정 전 버전으로 검사합니다. |
| 훅 정의의 중복 | 두 파일의 일치를 테스트로 확인 | 한 파일에서 다른 파일을 생성 | 생성 단계가 있으면 개발자가 설치 전에 명령을 한 번 더 실행해야 합니다. |
| AC-1, AC-4, AC-5의 확인 장소 | 이 레포에서 변경 브랜치를 base로 하는 임시 PR | 별도의 검증용 저장소 | `$/` 참조는 워크플로가 있는 레포를 가리키므로, 이 레포의 게이트는 다른 레포에서 그대로 실행할 수 없습니다. |

## 플랫폼별 차이

| 항목 | Linux | Windows(Git Bash) |
| --- | --- | --- |
| 레포 전체 lint | `scripts/lint/all.sh` 또는 개발용 훅 | 개발용 훅. `all.sh`는 임시 디렉터리와 레포의 드라이브가 다르면 실패합니다. |
| 보안 검사 | 두 도구 모두 실행 | zizmor만 실행. poutine은 Windows용 배포본이 없습니다. |

## 검증 방법

| AC | 방법 | 시점 |
| --- | --- | --- |
| AC-1 | 변경 브랜치를 base로 하는 임시 PR에서 `LICENSE`만 고친 커밋을 실행하고, job별 결과를 확인합니다. | PR 생성 후, merge 전 |
| AC-2, AC-3 | `tests/repo-ci/detect-changes.test.sh`를 로컬과 CI에서 실행합니다. | 구현 중 |
| AC-4 | AC-1의 임시 PR에 lint 위반만 있는 커밋과 부품 테스트가 실패하는 커밋을 차례로 push하고, 매번 집계 job이 실패하는지 확인합니다. | PR 생성 후, merge 전 |
| AC-5 | 같은 임시 PR에 커밋 두 개를 연달아 push하고, 이전 실행의 취소와 새 실행의 집계 결과를 확인합니다. | PR 생성 후, merge 전 |
| AC-6 | Dependabot이 이 레포에 여는 첫 PR에서 집계 job의 결과를 확인합니다. | main 반영 후 |
| AC-7 | main 반영으로 시작된 실행과 code scanning의 main 분석을 확인합니다. | main 반영 후 |
| AC-8 | 워크플로 파일의 일정을 확인하고, 첫 월요일의 `schedule` 실행이 main을 검사했는지 확인합니다. | main 반영 후 |
| AC-9 | Linux 컨테이너와 Windows의 Git Bash에서 개발용 훅을 전체 파일에 실행합니다. 임시 사본에 훅을 설치하고 위반이 있는 스크립트를 커밋하여 중단되는지 확인합니다. | 구현 중 |
| AC-10 | Linux 컨테이너에서 `scripts/lint/all.sh`를 실행하고, `tests/repo-ci/run.sh`로 이슈 링크를 확인합니다. PR의 `lint` job에서도 확인합니다. | 구현 중, PR 생성 후 |
| AC-11 | `tests/repo-ci/run.sh`를 실행합니다. | 구현 중 |
| AC-12, AC-14 | Linux 컨테이너에서 `scripts/security-scan/scan.sh`를 실행해 발견 항목을 확인하고, 워크플로의 권한을 읽어서 확인합니다. GitHub API를 조회하는 검사는 PR의 `security-scan` job에서 확인합니다. | 구현 중, PR 생성 후 |
| AC-13 | 예시를 임시 디렉터리에 옮겨 actionlint, yamllint, 워크플로 스키마 검증, zizmor, poutine을 실행하고, 예시를 D-8의 조립 조건과 대조합니다. 다른 레포에서 실제로 실행하지는 않습니다. | merge 전 |

- AC-6, AC-7, AC-8은 기본 브랜치에 있는 워크플로나 Dependabot에 의존하므로 merge 전에 확인할 수 없습니다. `tasks.md`의 검수 결과에는 "반영 후 확인"으로 기록하고, 확인한 결과는 이 변경의 PR에 코멘트로 남깁니다. 기대와 다르면 결함으로 처리합니다.
- AC-6의 구성 요소는 이미 확인되어 있습니다. 보안 검사 액션은 Dependabot PR에서 성공했고(change 005의 AC-11), `check-needs`는 쓰기 권한이 없어도 판정을 유지했습니다(change 002의 AC-13).
- 닫은 PR과 실행 기록은 지울 수 없습니다. AC-1, AC-4, AC-5를 확인한 임시 PR 외에는 시험용 PR이나 실패를 유도하는 실행을 만들지 않습니다.

기존 AC 가운데 부품 테스트 워크플로에서 확인하는 항목(pr-comment, check-needs, tool-runtime, security-scan, lint의 테스트)은 이 변경의 PR에서 모든 부품 테스트를 실행해 확인합니다.

## 위험 요소

- **호출된 워크플로의 결과 (미확인)**: 호출된 워크플로에서 일부 job만 건너뛰었을 때 호출한 job의 결과가 `success`인지 GitHub 문서에서 확인하지 못했습니다. `success`가 아니면 AC-1에서 게이트가 실패하므로 바로 드러납니다. 그 경우 호출된 워크플로 안에 결과를 판정하는 job을 추가하는 안으로 plan 수정을 제안합니다. 허용 목록에 `tests`를 넣으면 테스트 전체가 실행되지 않은 경우도 통과하므로 이 방법은 쓰지 않습니다.
- **code scanning의 첫 분석**: main에 분석이 없는 상태에서 첫 PR 분석이 업로드됩니다. `jdx/mise-action`에 대한 poutine의 참고 알림이 PR에 표시될 수 있지만 집계 job에는 영향을 주지 않습니다.
- **예약 실행의 중단과 지연**: GitHub는 활동이 없는 레포의 예약 워크플로를 60일 뒤에 비활성화하고, 부하가 높으면 예약 실행을 늦추거나 건너뛸 수 있습니다. main에 커밋이 반영될 때마다 별도로 검사하므로 중단되어도 변경된 내용의 검사는 빠지지 않습니다. 비활성화되면 Actions 화면에서 다시 활성화합니다.
- **경로 패턴의 누락**: 부품이 새 파일을 사용하기 시작했는데 패턴을 고치지 않으면 필요한 테스트를 건너뜁니다. `AGENTS.md`에 부품을 추가하거나 의존 파일을 바꿀 때 패턴도 고치도록 적습니다.
- **actionlint의 오류 문구 변경**: actionlint의 버전을 올려 오류 문구가 바뀌면 예외가 적용되지 않아 `lint` job이 실패합니다. 실패로 드러나므로 버전을 올리는 PR에서 패턴을 고칩니다. 오탐이 해결되어 쓰이지 않게 된 예외는 자동으로 드러나지 않으므로, 버전을 올릴 때 연결된 이슈를 확인합니다.
- **다른 레포에서의 예시 실행 (미확인)**: 예시는 정적 검사로만 확인하므로, 다른 레포에서 실행할 때만 드러나는 문제를 놓칠 수 있습니다. 예시의 세 액션은 이전 변경에서 다른 레포의 PR을 통해 각각 호출했고(change 002, 005, 006), 같은 조립 구조는 이 레포의 게이트에서 실행되므로 남은 위험은 작습니다. 첫 소비 레포에 적용할 때 결과를 확인합니다.
- **merge 차단 시점**: ruleset에 `pr-gate`를 required status check로 지정하기 전에는 게이트가 실패해도 merge할 수 있습니다. 지정은 이 변경을 반영한 뒤 별도로 합니다.
