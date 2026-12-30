---
id: "011"
plan: ./plan.md
status: approved
analyze: passed
---

# 011 실행되지 않은 검사가 통과로 처리되는 문제 작업 목록

모든 확인은 로컬에서 하며, 확인용 PR이나 워크플로 실행은 만들지 않습니다. change 010의 구현을 마친 뒤에 시작합니다. T-1부터 T-3까지는 서로 독립적입니다.

- [x] T-1 (D-1, D-4): lint 액션이 `SKIP` 환경 변수를 무시하고 모든 훅을 실행하게 합니다.
  - 대상 파일: `scripts/lint/all.sh`, `tests/lint/run.sh`, `actions/lint/README.md`
  - 순서:
    1. `tests/lint/run.sh`의 `all` 그룹에 AC-17 테스트를 추가하고, 수정 전 코드에서 `yamllint`와 `typos`의 실패가 표시되지 않아 테스트가 실패하는지 확인합니다.
    2. `all.sh`에서 `SKIP`을 해제하고 매뉴얼에 이 동작을 추가합니다.
  - 완료 조건: `SKIP=yamllint,typos`를 지정해도 종료 코드와 실패로 표시된 훅의 목록이 지정하지 않았을 때와 같습니다.
  - 검증 방법: `tests/lint/run.sh`를 실행합니다(lint AC-11, AC-12, AC-13, AC-16, AC-17).
  - 선행 작업: 없음
- [x] T-2 (D-2, D-4): CI 설정 테스트가 사용하는 스크립트를 변경 판정에 추가합니다.
  - 대상 파일: `tests/repo-ci/detect-changes.sh`, `tests/repo-ci/detect-changes.test.sh`
  - 순서:
    1. `scripts/run.sh`의 기대값을 고치고 `scripts/lint/actionlint.sh`의 기대값을 추가한 뒤, 수정 전 코드에서 두 항목이 실패하는지 확인합니다.
    2. `repo-ci`의 경로 패턴에 두 파일을 추가합니다.
  - 완료 조건: 두 파일을 각각 바꾼 목록에서 `repo-ci`가 실행 대상이 되고, 다른 파일의 판정은 바뀌지 않습니다.
  - 검증 방법: `tests/repo-ci/detect-changes.test.sh`를 실행합니다(repo-ci AC-1, AC-2, AC-3).
  - 선행 작업: 없음
- [x] T-3 (D-3, D-4): `check-needs`의 매뉴얼에 변경 판정 job의 조립 조건을 추가합니다.
  - 대상 파일: `actions/check-needs/README.md`, `tests/check-needs/check.test.js`
  - 순서:
    1. 안내할 조립 방법의 집계 결과를 확인하는 테스트를 추가합니다. 액션의 코드는 바꾸지 않으므로 이 테스트는 처음부터 통과합니다.
    2. 조립 조건 목록에 안내를 추가합니다.
  - 완료 조건: 변경 판정 job을 `needs`에 넣는 조건, `allowed-skips`에 검사 job만 지정하는 조건, 판정 job을 빠뜨렸을 때의 결과가 모두 매뉴얼에 있습니다. 판정 job이 실패하고 검사 job이 건너뛰어진 입력의 판정은 `fail`입니다.
  - 검증 방법: `tests/check-needs/run.sh`를 실행하고 매뉴얼을 읽어 확인합니다(repo-ci AC-15). 추가한 조건이 매뉴얼의 게이트 예시와 모순되지 않는지 확인합니다(repo-ci AC-13).
  - 선행 작업: 없음
- [x] T-4 (D-1, D-2, D-3, D-4): 전체 변경을 검증하고 셀프리뷰합니다.
  - 대상 파일: 발견한 결함이 있는 파일, `changes/011-skipped-checks/tasks.md`
  - 순서:
    1. change 010이 main에 반영되어 있으면 이 브랜치를 최신 `origin/main`으로 rebase합니다. `check-needs`의 매뉴얼이나 테스트에서 충돌이 생기면 두 change의 내용을 모두 유지합니다. 010이 아직 반영되지 않았으면 그대로 진행하고, 반영된 뒤에 rebase하여 2번을 다시 실행합니다.
    2. `tests/lint/run.sh`, `tests/repo-ci/detect-changes.test.sh`, `tests/repo-ci/run.sh`, `tests/check-needs/run.sh`와 이 레포의 lint 검사를 실행합니다.
    3. 커밋한 브랜치를 임시 디렉터리에 복제하고 `all.sh`와 `detect-changes.sh`를 하나씩 수정 전의 내용으로 되돌려, lint AC-17과 repo-ci AC-2의 테스트가 각각 실패하는지 확인합니다. T-3의 매뉴얼에는 되돌릴 코드가 없으므로 이 확인에서 제외합니다.
    4. senior-engineer-mindset과 이 변경에 해당하는 하위 스킬(fresh-context-review, surgical-change, simplicity-budget, premortem, verify-before-claiming)의 본문을 읽고 `git diff origin/main...HEAD` 전체를 검토합니다. 결함을 고치면 2번부터 다시 확인합니다.
  - 완료 조건: 모든 테스트와 검사가 통과하고, 되돌린 코드마다 관련 테스트가 실패하며, 셀프리뷰에서 찾은 결함이 남아 있지 않습니다.
  - 검증 방법: 위 순서의 실행 결과를 읽고 확인합니다. AC별 결과와 실제 러너에서 확인하지 못한 항목을 검수 결과에 기록합니다.
  - 선행 작업: T-1, T-2, T-3

push와 PR 생성은 이 목록에 포함하지 않습니다. 모든 작업을 마친 뒤 사용자에게 각각 명시적으로 승인받아 진행합니다.

## analyze 결과

| 점검 | 결과 | 내용 |
| --- | --- | --- |
| 추적 | 통과 | lint FR-10과 AC-17은 D-1, D-4와 T-1에, repo-ci FR-2와 AC-2는 D-2, D-4와 T-2에, FR-14와 AC-15는 D-3, D-4와 T-3에 연결됩니다. 깨질 수 있는 기존 AC도 각 작업의 검증 방법에 있습니다. |
| 모순 | 통과 | `SKIP`을 무시하는 범위는 change의 C-2, plan의 D-1, T-1에서 모두 lint 액션입니다. `scripts/run.sh`와 `scripts/lint/actionlint.sh`의 실행 대상은 AC-2와 T-2의 기대값이 같습니다. |
| 요구사항 충돌 | 통과 | lint FR-10은 예외 처리를 정한 FR-8, FR-9와 대상이 다르므로 함께 만족할 수 있습니다. FR-14의 안내는 건너뛴 검사를 허용하는 repo-ci FR-5와 충돌하지 않습니다. |
| 용어 | 통과 | "CI 설정 테스트"에는 변경 판정을 확인하는 테스트가 포함되지 않으며, plan과 작업에서도 `tests/repo-ci/run.sh`만 가리킵니다. |
| 남은 결정 | 통과 | 미결이나 보류 항목이 없습니다. |
| 범위 | 통과 | 근거가 없는 작업이나 빠진 요구사항이 없습니다. rebase와 충돌 처리는 plan의 위험 요소에 근거합니다. |

## 검수 결과

change 010이 반영된 main(db4ab56)으로 rebase한 뒤 모두 로컬의 Linux에서 확인했습니다. lint 59건, check-needs 19건, 변경 판정 37건, CI 설정 테스트 6건이 통과했고, 이 레포의 lint도 위반 없이 통과했습니다.

| AC | 결과 | 근거 |
| --- | --- | --- |
| lint AC-11~AC-13, AC-16 | 통과 | `tests/lint/run.sh`의 기존 테스트 통과. GitHub 호스트 러너에서의 실행과 annotation 표시(AC-12, AC-13)는 다시 확인하지 않음 |
| lint AC-17 | 통과 | `SKIP=yamllint,typos`를 지정해도 종료 코드와 실패로 표시된 훅의 목록이 AC-11과 같음 |
| repo-ci AC-1~AC-3 | 통과 | `tests/repo-ci/detect-changes.test.sh` 통과. PR에서의 실행(AC-1)은 다시 확인하지 않음 |
| repo-ci AC-13 | 통과 | 매뉴얼의 게이트 예시에는 변경 판정 job과 `allowed-skips`가 없어 추가한 조건과 모순되지 않음. 예시는 바꾸지 않음 |
| repo-ci AC-15 | 통과 | 매뉴얼에 조건 두 가지와 판정 job을 빠뜨렸을 때의 결과가 있음. 단위 테스트에서 안내한 조립의 판정은 `fail`이고, 판정 job을 뺀 입력의 판정은 `pass`임을 따로 확인 |

수정 코드를 되돌린 복제본에서 관련 테스트가 실패하는 것을 확인했습니다.

| 되돌린 내용 | 실패한 테스트 |
| --- | --- |
| `scripts/lint/all.sh`를 수정 전으로 되돌림 | lint AC-17의 훅 목록 1건 |
| `tests/repo-ci/detect-changes.sh`를 수정 전으로 되돌림 | repo-ci AC-2의 2건 |

rebase할 때 충돌은 없었습니다. change 010과 함께 수정한 `actions/check-needs/README.md`와 `tests/check-needs/check.test.js`에는 두 변경의 내용이 모두 있습니다.

실제 러너에서 job에 `SKIP`을 지정하여 lint 액션을 실행하는 경우는 확인하지 않았습니다.
