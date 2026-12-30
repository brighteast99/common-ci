---
id: "011"
change: ./change.md
status: approved
---

# 011 실행되지 않은 검사가 통과로 처리되는 문제 구현 계획

## 접근 방식

lint 액션이 실행하는 스크립트에서 `SKIP` 환경 변수를 해제하여, 호출한 job의 설정과 관계없이 모든 훅을 실행합니다. 변경 판정에는 CI 설정 테스트가 사용하는데도 빠져 있던 스크립트 두 개의 경로를 추가합니다. `check-needs`의 매뉴얼에는 변경 판정 job을 집계 대상에 넣는 조건을 추가합니다.

세 결함은 서로 독립적이며, 새 구성 요소나 의존성은 추가하지 않습니다.

## 설계 항목

### D-1: lint 액션에서 `SKIP` 무시 (lint FR-10)

- `scripts/lint/all.sh`에서 훅을 실행하기 전에 `unset SKIP`을 실행합니다.
- 이 스크립트는 lint 액션만 사용하고, 환경 변수의 해제는 이 스크립트와 그 하위 프로세스에만 적용됩니다. 따라서 개발자가 로컬에서 커밋할 때 실행하는 훅에는 `SKIP`이 그대로 적용됩니다.
- `actions/lint/README.md`의 "CI에서 사용" 절에서 hook 여섯 개를 항상 실행한다는 항목에, `SKIP` 환경 변수를 지정해도 건너뛰지 않는다는 내용을 추가합니다.

### D-2: CI 설정 테스트의 변경 판정 (repo-ci FR-2)

- `tests/repo-ci/detect-changes.sh`의 `repo-ci` 패턴에 `scripts/run.sh`와 `scripts/lint/actionlint.sh`를 추가합니다. `tests/repo-ci/run.sh`는 `actionlint.sh`를 실행하고, `actionlint.sh`는 `scripts/run.sh`를 실행합니다.
- 이 스크립트가 바뀌면 모든 테스트가 실행되는 기존 기준은 그대로입니다.

### D-3: 변경 판정 job의 조립 조건 안내 (repo-ci FR-14)

- `actions/check-needs/README.md`의 조립 조건에서 바뀐 경로에 따라 검사를 건너뛰는 항목 뒤에 다음 내용을 추가합니다.
  - 바뀐 경로를 판정하는 job을 집계 job과 같은 워크플로에 두면, 그 job도 집계 job의 `needs`에 넣습니다.
  - `allowed-skips`에는 건너뛸 검사 job만 지정하고, 판정 job은 지정하지 않습니다.
  - 판정 job을 빠뜨리면, 판정 job이 실패하여 검사가 건너뛰어져도 게이트가 통과합니다.
- `check-needs`의 코드는 바꾸지 않습니다. `needs`에 없는 job은 입력에 나타나지 않으므로 액션이 누락을 알 수 없습니다.

### D-4: 회귀 테스트 (lint FR-10, repo-ci FR-2, FR-14)

- `tests/lint/run.sh`의 `all` 그룹에서 AC-11의 레포에 `SKIP=yamllint,typos`를 지정하여 한 번 더 실행합니다. 훅의 종료 결과와 실패로 표시된 훅의 목록을 AC-11과 비교합니다.
- `tests/repo-ci/detect-changes.test.sh`에서 `scripts/run.sh`의 기대값에 `repo-ci`를 추가하고, `scripts/lint/actionlint.sh`의 기대값 `lint repo-ci`를 추가합니다.
- `tests/check-needs/check.test.js`에 판정 job이 `failure`, 검사 job이 `skipped`이고 `allowed-skips`에 검사 job만 있을 때 판정이 `fail`인 테스트를 추가합니다.

## 기술 선택과 이유

| 결정 | 선택 | 기각한 대안 | 이유 |
| --- | --- | --- | --- |
| `SKIP`을 해제하는 위치 | `scripts/lint/all.sh` | `actions/lint/action.yml`의 `env`에 빈 값 지정 | 적용 범위는 두 방법 모두 lint 액션으로 같습니다. 스크립트에 두면 러너 없이 테스트할 수 있습니다. |
| `SKIP`이 지정되었을 때의 동작 | 무시하고 모든 훅을 실행 | 오류를 내고 실패 | AC-17은 `SKIP`이 없을 때와 같은 결과를 요구합니다. 다른 목적으로 `SKIP`을 쓰는 job도 실패하지 않습니다. |

## 검증 방법

모든 확인은 로컬에서 합니다. 확인용 PR이나 실패를 유도하는 워크플로 실행은 만들지 않습니다.

| AC | 방법 |
| --- | --- |
| lint AC-17 | 자동: D-4의 `all` 그룹 테스트로 확인합니다. |
| lint AC-11~AC-13, AC-16 | 자동: `tests/lint/run.sh`의 기존 테스트를 실행합니다. |
| repo-ci AC-2 | 자동: `tests/repo-ci/detect-changes.test.sh`를 실행합니다. |
| repo-ci AC-1, AC-3 | 자동: 같은 스크립트의 기존 항목으로, 부품과 관련 없는 파일과 게이트 정의 파일의 판정이 바뀌지 않는지 확인합니다. |
| repo-ci AC-13 | 수동: 매뉴얼의 게이트 예시와 추가한 조립 조건이 서로 맞는지 읽고 확인합니다. 예시에는 변경 판정 job이 없으므로 예시는 바꾸지 않습니다. |
| repo-ci AC-15 | 자동: `tests/check-needs/run.sh`로 집계 결과를 확인합니다. 수동: 매뉴얼에 D-3의 조건이 모두 있는지 확인합니다. |

- 회귀 테스트의 유효성: 커밋한 브랜치를 임시 디렉터리에 복제하고, `all.sh`와 `detect-changes.sh`를 각각 수정 전의 내용으로 되돌려 해당 테스트가 실패하는지 확인합니다.
- 매뉴얼의 누락에는 되돌릴 코드가 없습니다. AC-15의 자동 테스트는 안내한 조립 방법의 결과를 고정하지만, 안내 문구가 지워져도 실패하지 않습니다.
- `tests/repo-ci/run.sh`와 이 레포의 lint 검사도 실행합니다.

## 위험 요소

- **기존 소비 레포의 실패**: `SKIP`으로 위반을 숨기던 호출은 lint가 실패하기 시작합니다. 실패한 훅의 이름이 error annotation으로 표시되므로 원인을 알 수 있습니다. v1.0.0을 발행하기 전에 반영합니다.
- **다른 방법으로 훅을 건너뛰는 경우**: pre-commit 4.7.0에서 실행할 훅을 줄이는 환경 변수는 `SKIP`뿐임을 소스에서 확인했습니다. pre-commit을 갱신할 때 새 변수가 추가되면 이 테스트는 알아차리지 못합니다.
- **변경 판정의 누락 재발**: CI 설정 테스트가 다른 파일을 새로 사용하면 패턴도 함께 고쳐야 합니다. 이 규칙은 `detect-changes.sh`의 주석에 이미 있으며, 의존 파일을 자동으로 찾는 기능은 추가하지 않습니다.
- **다른 change와의 충돌**: 010도 `check-needs`의 매뉴얼과 테스트를 고칩니다. 수정하는 절은 다르지만, 나중에 반영하는 브랜치에서 충돌이 생길 수 있습니다.
- **실제 러너에서의 동작 (미확인)**: job에 지정한 `SKIP`이 composite action의 step으로 전달되는 경로는 로컬에서 실행하지 않습니다. 해제는 스크립트 안에서 이루어지므로, 전달 여부와 관계없이 결과는 같습니다.
