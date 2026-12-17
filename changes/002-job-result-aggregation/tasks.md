---
id: "002"
plan: ./plan.md
status: approved
analyze: passed
---

# 002 job 결과 집계 작업 목록

단위 테스트는 `docker run --rm -v "$PWD:/w" -w /w node:24-alpine sh tests/check-needs/run.sh`로 실행합니다. CI와 같은 Node.js 메이저 버전을 쓰기 위해서입니다. 아래에서는 이 명령을 "단위 테스트 실행"이라고 부릅니다.

- [x] T-1 (D-2, D-3, D-4, D-5): 결과 맵 검증, 판정, 판정 근거 표시, 코멘트 key와 본문 생성을 구현하고 단위 테스트를 작성합니다.
  - 대상 파일: `actions/check-needs/check.js`, `tests/check-needs/check.test.js`, `tests/check-needs/run.sh`
  - 완료 조건: `check.js`가 `{ core, inputs, workflowRef, job }`를 받아 `verdict`, `comment-body`, `comment-key` 출력을 설정하는 함수를 내보냅니다. 판정이 실패하거나 입력이 잘못되어도 함수는 오류를 던지지 않습니다. 가짜 `core`로 작성한 테스트가 모두 통과합니다.
  - 검증 방법: 단위 테스트 실행. job-result-aggregation AC-1부터 AC-10과 AC-14의 단위 검증 항목을 테스트 케이스로 작성하고 모두 통과하는지 확인합니다.
  - 선행 작업: 없음
- [x] T-2 (D-1, D-5): 액션 진입점을 만들고, 단위 테스트를 CI에서 실행하는 job을 추가합니다.
  - 대상 파일: `actions/check-needs/action.yml`, `tests/check-needs/check.test.js`(action.yml 정적 검사), `.github/workflows/internal-test-actions.yml`(`detect-changes`의 `check-needs` 플래그, `test-check-needs` job)
  - 완료 조건: 입력이 모두 `env`의 `CHECK_NEEDS_*` 변수로 전달되고, `evaluate`, `comment`, `conclude` 세 step이 plan D-1과 D-5대로 구성됩니다. `comment` step은 `pull_request` 이벤트에서만 `$/actions/pr-comment`를 `continue-on-error: true`로 실행합니다. `test-check-needs` job은 check-needs 관련 경로나 이 워크플로 파일이 바뀐 PR에서만 Node.js 24로 `tests/check-needs/run.sh`를 실행합니다.
  - 검증 방법: `docker run --rm -v "$PWD:/repo" -w /repo rhysd/actionlint:latest -color`를 실행하여 `$/` 형식에 대한 오류 외에는 보고가 없는지 확인합니다. 단위 테스트 실행으로 action.yml 정적 검사를 확인합니다. job-result-aggregation AC-9의 액션 수준 검증입니다.
  - 선행 작업: T-1
- [x] T-3 (D-1, D-4, D-5): 검증용 저장소에서 실제 GitHub 동작을 확인합니다.
  - 대상: 별도의 검증용 저장소에 둔 check-needs 전용 브랜치와 상시 PR. 시험할 이 저장소의 ref는 검증 워크플로의 `uses:`에 직접 적습니다. 이 저장소에는 파일을 추가하지 않습니다.
  - 완료 조건: 성공, 실패, 건너뜀, 취소되는 job을 둔 검증 워크플로에서 집계 job을 여러 설정으로 호출하고, 집계 job의 결과와 annotation, PR 코멘트를 GitHub API로 조회하여 검증용 PR 본문의 job별 기대 결과와 비교합니다. 설정을 바꿔야 하는 시나리오는 커밋을 차례로 push하여 확인하고, 마지막에 처음 설정으로 되돌립니다. 실행 뒤 PR에 남는 안내 코멘트도 기대 결과에 포함하므로 지우지 않습니다.
  - 검증 방법: job-result-aggregation AC-1, AC-2, AC-3, AC-7, AC-8, AC-9, AC-11, AC-12, AC-13, AC-14의 E2E 검증 항목이 모두 기대대로 나오는지 확인합니다. 실제 `toJSON(needs)` 형식, composite action 안의 `$/` 참조, `continue-on-error` 동작도 이 실행으로 확인합니다.
  - 선행 작업: T-2
- [x] T-4 (D-6): 매뉴얼과 카탈로그를 작성합니다.
  - 대상 파일: `actions/check-needs/README.md`, `README.md`
  - 완료 조건: 매뉴얼에 사용 예시(`if: always()`와 `jobs: ${{ toJSON(needs) }}` 포함), 입력, 필요한 권한, 판정 규칙, 안내 코멘트와 key가 겹치는 구성, fork PR의 동작, 실패 조건, `re-actors/alls-green`에서 옮기는 방법이 있습니다. 루트 카탈로그에 check-needs 행이 있고 매뉴얼로 링크됩니다.
  - 검증 방법: 매뉴얼의 입력 표를 `action.yml`의 입력 목록과 비교하여 이름, 기본값, 필수 여부가 같은지 확인합니다. 카탈로그 링크 경로의 파일이 있는지 확인합니다.
  - 선행 작업: T-2

## analyze 결과

| 점검 | 결과 | 내용 |
| --- | --- | --- |
| 추적 | 통과 | FR-1부터 FR-12, NFR-1이 D-1부터 D-5에 연결되고, D-1부터 D-6은 T-1부터 T-4에서 구현됩니다. AC-1부터 AC-14는 plan의 검증 방법과 T-1, T-2, T-3의 검증 방법에 모두 있습니다. AC-11, AC-12, AC-13은 PR 코멘트와 이벤트에 의존하므로 T-3의 E2E로만 검증합니다. |
| 모순 | 통과 | 입력 오류 시 안내 코멘트(FR-10, FR-11, C-2, D-5), 👀 코멘트 보존(FR-10, FR-11, C-3, D-5), 코멘트 실패 시 판정 유지(FR-12, D-1, D-5), key 구성(FR-10, Q-3, D-5)이 문서마다 같습니다. |
| 요구사항 충돌 | 통과 | 새 기능이라 기존 요구사항이 없고, 이번 요구사항끼리 동시에 만족할 수 있습니다. |
| 용어 | 통과 | 집계 job, 집계 대상 job, 두 허용 목록, 안내 코멘트(FR-10의 코멘트)를 spec, plan, tasks에서 같은 뜻으로 씁니다. |
| 남은 결정 | 통과 | 미결이나 보류 상태인 의사결정 항목이 없습니다. |
| 범위 | 통과 | T-2의 테스트 job과 T-3의 검증용 저장소 확인은 plan의 기술 선택과 검증 방법에 근거가 있습니다. spec에 없는 기능 추가는 없습니다. |

### 참고

- `change.md`의 "범위에서 제외하는 것"에 PR 코멘트 부품을 이 변경에서 만들지 않는다는 항목이 있습니다. 그 부품은 change 003으로 main에 반영되었으므로 구현 조건은 이미 충족되었고, 내용도 여전히 사실이므로 고치지 않습니다.
- D-4의 `::stop-commands::` 구간에서는 annotation 명령도 해석되지 않습니다. 구현에서는 job별 로그를 이 구간 안에서 쓰고, annotation은 구간을 해제한 뒤 남깁니다.
- T-3의 검증 방식(ref 지정, 시나리오 전환, 코멘트 처리)을 plan의 검증 방법과 함께 실제 진행 방식에 맞게 고친 뒤 다시 점검했습니다. 위 표의 결과는 바뀌지 않습니다.
- AC-13의 권한 없는 실행에서는 warning 외에 pr-comment 내부의 error annotation이 하나 더 표시됩니다. 집계 job이 성공하므로 FR-12의 판정 유지는 만족하며, 이 annotation은 매뉴얼에 적습니다. 없애려면 pr-comment를 고쳐야 하므로 별도 변경으로 다룹니다.

## 검수 결과

단위 테스트는 Docker를 쓸 수 없는 환경이어서 Node.js 22로 `bash tests/check-needs/run.sh`를 실행했고, 13개가 모두 통과했습니다. CI의 `test-check-needs` job은 Node.js 24로 같은 스크립트를 실행합니다. E2E는 별도의 검증용 저장소의 PR에서 이 브랜치의 커밋 `de5e111`을 직접 호출해 확인했습니다. 집계 job 30개의 결과가 PR 본문의 기대 결과와 모두 같았고, 실행 뒤 남은 안내 코멘트도 기대한 세 개였습니다.

| AC | 결과 | 근거 |
| --- | --- | --- |
| job-result-aggregation AC-1 | 통과 | 단위 테스트 `AC-1` 통과. E2E: `agg-all-ok` 성공 |
| job-result-aggregation AC-2 | 통과 | 단위 테스트 `AC-2` 통과. E2E: `if: false`로 건너뛴 job에 대해 `agg-skip-allowed` 성공, `agg-skip-denied` 실패 |
| job-result-aggregation AC-3 | 통과 | 단위 테스트 `AC-3` 통과. E2E: 실패한 job과 시간 초과로 `cancelled`가 된 job에 대해 `agg-fail-allowed` 성공, `agg-fail-denied` 실패 |
| job-result-aggregation AC-4 | 통과 | 단위 테스트 `AC-4` 통과 |
| job-result-aggregation AC-5 | 통과 | 단위 테스트 `AC-5` 통과 |
| job-result-aggregation AC-6 | 통과 | 단위 테스트 `AC-6` 통과 |
| job-result-aggregation AC-7 | 통과 | 단위 테스트 `AC-7` 통과. E2E: `agg-annotations`에 `skip`, `fails`의 error annotation 두 개 |
| job-result-aggregation AC-8 | 통과 | 단위 테스트 `AC-8` 통과. E2E: 다른 워크플로에 빈 `jobs`를 넘기자 집계 job이 실패하고, 그 key의 코멘트가 입력 오류 코멘트 하나로 바뀜 |
| job-result-aggregation AC-9 | 통과 | 단위 테스트 `AC-9` 세 개 통과. E2E: `agg-injection`의 파일 확인 step 성공, 입력 문자열은 warning과 코멘트에 데이터로만 표시되고 추가 annotation 없음 |
| job-result-aggregation AC-10 | 통과 | 단위 테스트 `AC-10` 통과. E2E: `agg-ghost`가 warning과 함께 성공 |
| job-result-aggregation AC-11 | 통과 | E2E: 커밋을 바꿔 다시 실행할 때마다, 그리고 같은 커밋에서 다시 실행해도 key마다 코멘트가 하나만 남음 |
| job-result-aggregation AC-12 | 통과 | E2E: 다른 워크플로의 허용 목록에서 `ghost`를 지우자 그 key의 코멘트가 지워짐 |
| job-result-aggregation AC-13 | 통과 | E2E: `permissions: {}`인 `agg-noperm`이 `pull_request`에서 코멘트 실패 warning과 함께 성공, `push`에서는 코멘트 step을 건너뛰고 성공. `pull_request`에서는 pr-comment 내부의 error annotation도 하나 표시됨(매뉴얼에 기재, analyze 참고 항목) |
| job-result-aggregation AC-14 | 통과 | 단위 테스트 `AC-14` 통과. E2E: 두 워크플로의 같은 job ID `agg-ghost`가 코멘트를 따로 남기고, 한쪽을 고치자 그쪽 코멘트만 사라짐 |

변경 검토: `git diff main...HEAD`를 다시 읽어 spec에 없는 동작이 없고 FR-1부터 FR-12, NFR-1이 모두 구현되었는지 확인했습니다. 안내 코멘트의 형식(제목, 문제 문장, 값 코드 블록, 위치)은 구현 중 사용자와 정했고, D-5의 내용(원인, 대상 이름과 목록, 고치는 방법)을 그대로 담습니다.

