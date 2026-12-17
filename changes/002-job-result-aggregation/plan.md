---
id: "002"
change: ./change.md
status: approved
---

# 002 job 결과 집계 구현 계획

## 접근 방식

공개 composite action `actions/check-needs`가 세 step으로 동작합니다. 첫 step은 GitHub 공식 `actions/github-script`에서 같은 디렉터리의 `check.js`를 실행하여 결과 맵을 검증하고 판정하며, 판정 근거를 로그, 실행 요약, annotation으로 남깁니다. 이 step은 판정 결과와 관계없이 성공으로 끝나고, 판정 결과와 안내 코멘트 본문을 출력으로 넘깁니다. 두 번째 step은 이 레포의 `pr-comment` 액션을 `$/`로 호출하여 안내 코멘트를 남기거나 지우고, 실패해도 액션이 실패하지 않도록 `continue-on-error`를 지정합니다. 마지막 step은 코멘트 실패를 warning으로 알리고, 첫 step의 판정 결과에 따라 액션을 성공 또는 실패로 끝냅니다.

`check.js`는 `core`와 입력을 인자로 받는 함수로 작성하여, 가짜 객체로 판정, 입력 검증, 표시, 코멘트 본문을 단위 테스트합니다. 실제 `needs` 컨텍스트의 형식, step 사이의 출력 전달, `$/` 참조, `continue-on-error` 동작, PR 코멘트는 별도의 검증용 저장소에 열어 둔 PR에서 이 저장소의 액션을 호출하여 확인합니다.

## 설계 항목

### D-1: 액션 진입점과 입력 (FR-1, FR-6, NFR-1)

- `actions/check-needs/action.yml`의 입력은 `jobs`(필수), `allowed-skips`, `allowed-failures`입니다(Q-1). `jobs`에는 호출자가 `${{ toJSON(needs) }}`를 넘깁니다. 출력은 두지 않습니다.
- 입력은 모두 `env`로 넘기고, 변수 이름에는 `CHECK_NEEDS_` 접두사를 붙입니다. `github-script`가 자기 입력으로 읽는 `INPUT_*` 이름과 겹치지 않게 하기 위해서이며, `pr-comment`와 같은 방식입니다.
- step 구성:
  1. `evaluate`: `actions/github-script@v9`로 `check.js`를 실행합니다. 출력은 `verdict`(`pass` | `fail` | `invalid`), `comment-body`(안내할 내용이 없으면 빈 문자열), `comment-key`입니다.
  2. `comment`: `github.event_name == 'pull_request'`일 때만 `$/actions/pr-comment`를 실행합니다. `continue-on-error: true`를 지정합니다.
  3. `conclude`: `comment` step의 `outcome`이 `failure`이면 warning을 남기고, `verdict`가 `pass`가 아니면 실패로 끝냅니다.

### D-2: 결과 맵 검증 (FR-8)

판정하기 전에 다음을 확인하고, 하나라도 맞지 않으면 원인을 error annotation으로 남기고 `verdict=invalid`를 냅니다.

1. 입력이 비어 있거나 공백뿐인지 확인합니다.
2. JSON으로 해석되는지, 해석한 값이 배열이나 `null`이 아닌 객체인지 확인합니다.
3. 집계 대상 job이 하나 이상인지 확인합니다.
4. 모든 집계 대상 job의 값이 객체이고, 그 `result`가 비어 있지 않은 문자열인지 확인합니다. `outputs` 같은 다른 필드는 읽지 않습니다.

### D-3: 판정 (FR-1, FR-2, FR-3, FR-4, FR-5, FR-6, FR-9)

- 허용 목록은 쉼표와 공백 문자(줄바꿈 포함)로 나누고 빈 항목을 버립니다. 이름은 대소문자를 구분하여 그대로 비교합니다.
- job마다 결과가 `success`이면 통과, `skipped`이면 skip 허용 목록에 있을 때만 통과, `failure`나 `cancelled`이면 실패 허용 목록에 있을 때만 통과, 그 밖의 값은 통과하지 못한 것으로 판정합니다. 모든 job이 통과하면 `verdict=pass`, 아니면 `fail`입니다.
- 두 허용 목록에서 집계 대상 job이 아닌 이름을 목록별로 모아 warning annotation으로 남깁니다. 이 이름은 판정에 쓰지 않습니다.

### D-4: 판정 근거 표시와 인젝션 방지 (FR-7, NFR-1)

- 실행 로그에는 job마다 이름, 결과, 판정을 한 줄씩 쓰고, 실행 요약에는 같은 내용을 표로 씁니다. 통과하지 못한 job은 이름과 결과를 담은 error annotation으로 남깁니다.
- 로그를 쓰는 동안에는 실행마다 무작위로 만든 토큰으로 `::stop-commands::`를 걸고, 끝나면 해제합니다. 입력값에 워크플로 명령 형식(`::error::` 등)이 있어도 로그에서 명령으로 해석되지 않습니다.
- annotation은 `core.error`와 `core.warning`으로 남깁니다. 이 함수들은 메시지를 명령의 데이터 부분으로 이스케이프하므로, 입력값이 별도의 명령이 되지 않습니다.
- 실행 요약과 코멘트 본문에 넣는 이름과 결과는 HTML 이스케이프한 뒤 `<code>`로 감쌉니다. 표의 `|`나 백틱이 들어간 값도 표와 서식을 깨뜨리지 않습니다.
- 입력값은 셸을 거치지 않습니다. 셸을 쓰는 `conclude` step도 입력값이 아닌 `evaluate`의 출력(`verdict`, 고정된 세 값)과 `comment` step의 `outcome`만 `env`로 받습니다.

### D-5: 안내 코멘트 (FR-10, FR-11, FR-12)

- `comment-key`는 `check-needs/<워크플로 파일 경로>/<job ID>`입니다(Q-3). 워크플로 파일 경로는 `github.workflow_ref`에서 저장소 이름과 `@` 뒤의 ref를 떼어 얻습니다. reusable workflow 안에서 호출해도 이 값은 최상위 호출 워크플로를 가리킵니다. job ID는 `github.job`입니다. `pr-comment`의 key에 쓸 수 없는 문자는 `-`로 바꿉니다.
- `verdict`가 `invalid`이면 입력 오류의 원인과 `jobs: ${{ toJSON(needs) }}`로 고치는 방법을, 집계 대상이 아닌 이름이 있으면 그 이름과 목록, `needs`의 job ID와 맞추는 방법을 `comment-body`로 냅니다. 둘 다 아니면 빈 문자열을 냅니다.
- `comment` step은 `comment-body`가 있으면 `body`로 넘기고 `upsert: same-commit`, `delete-previous: "true"`로 호출합니다. 비어 있으면 `clear: "true"`로 호출합니다. 👀 리액션이 달린 코멘트를 남기는 동작은 `pr-comment`의 규칙을 그대로 따릅니다(C-3).
- `pull_request`가 아닌 이벤트에서는 `comment` step을 건너뜁니다. `pr-comment`는 다른 이벤트에서 실패하기 때문입니다.
- `pr-comment`가 실패하면(권한 부족, fork PR 등) `conclude` step이 원인 확인 방법을 담은 warning을 남기고, 액션의 성공과 실패는 `verdict`로만 정합니다.

### D-6: 문서 (FR-1부터 FR-12)

- `actions/check-needs/README.md`에 사용 예시, 입력, 필요한 권한, 판정 규칙, 안내 코멘트, 실패 조건을 적습니다.
- 사용 예시의 집계 job에는 `if: always()`를 지정하고, 이 조건이 없으면 앞선 job이 실패하거나 워크플로가 취소될 때 집계 job이 건너뛰어지고 GitHub이 건너뛴 required check를 통과로 보고한다는 사실을 안내합니다(C-4 관련).
- `re-actors/alls-green`과 입력 이름이 같아 `uses:` 경로만 바꾸면 옮길 수 있다는 사실을 적습니다.
- 루트 `README.md`의 composite action 카탈로그에 한 줄을 추가합니다.

## 기술 선택과 이유

| 결정 | 선택 | 기각한 대안 | 이유 |
| --- | --- | --- | --- |
| 실행 방식 | 공식 `actions/github-script`에서 별도 파일의 함수 실행 | bash와 `jq` 스크립트, JavaScript 액션(`using: node24`) | JSON 해석과 annotation, 실행 요약을 `core`로 다룰 수 있고, `pr-comment`와 같은 구조와 테스트 방식을 쓸 수 있습니다. bash는 입력값을 다루는 과정에서 인젝션을 막기 어렵고, JavaScript 액션은 빌드 산출물 관리가 필요합니다. |
| 판정 실패 처리 | `evaluate`는 성공으로 끝내고 마지막 step에서 실패 처리 | `evaluate`에서 바로 실패시키고 코멘트 step에 `if: always()` 지정 | 앞 step이 실패하면 뒤 step을 건너뛰는 기본 동작을 그대로 쓰므로, 판정 결과가 실패인 경우에는 코멘트 step이 실행되고, `check.js`가 예상하지 못한 오류로 중단된 경우에는 코멘트 step을 건너뛰어 이전 안내 코멘트가 남습니다. 대안에서는 중단된 실행의 빈 출력이 "안내할 내용 없음"으로 해석되어 이전 안내 코멘트를 지웁니다. 실행 화면에는 판정 step이 아니라 마지막 step이 실패로 표시되지만, 원인은 error annotation으로 확인할 수 있습니다. |
| 코멘트 실패 처리 | `pr-comment` step에 `continue-on-error: true`, 이후 step에서 warning | 코멘트 로직을 `check.js`에 직접 구현 | `pr-comment`의 이전 코멘트 정리, 👀 보존, 길이 상한 처리를 그대로 재사용합니다. composite action step의 `continue-on-error`는 공식 문서로 확인했습니다. |
| 코멘트 key의 워크플로 식별 | `github.workflow_ref` | `job.workflow_file_path` | `job.workflow_file_path`는 reusable workflow 안에서 그 reusable workflow 파일을 가리켜, 서로 다른 워크플로가 같은 reusable workflow를 호출하면 key가 겹칩니다. |
| 로그 인젝션 방지 | `::stop-commands::`와 무작위 토큰 | 로그에 쓰는 값의 `::`를 치환 | 표시값을 바꾸지 않고, 명령 형식이 새로 늘어나도 따로 대응할 필요가 없습니다. |
| 단위 테스트와 CI | `node --test`, `tests/check-needs/run.sh`, `internal-test-actions.yml`에 `check-needs` 변경 플래그와 `test-check-needs` job 추가 | 별도 워크플로 파일 | change 003에서 정한 유형별 테스트 워크플로 구성을 따릅니다. |

## 검증 방법

단위 테스트는 `tests/check-needs/`에 두고 `tests/check-needs/run.sh`로 실행합니다. CI에서는 `internal-test-actions.yml`의 `test-check-needs` job이 이 스크립트를 실행합니다.

E2E는 별도의 검증용 저장소에 check-needs 전용 브랜치와 상시 PR을 두고 실행합니다. 검증 워크플로는 이 저장소의 액션을 소비 레포와 같은 방식인 `brighteast99/common-ci/actions/check-needs@<ref>`로 직접 호출합니다. `uses:`에는 변수를 쓸 수 없으므로, 시험할 ref를 바꿀 때는 워크플로의 ref를 고쳐 push합니다. 검증 워크플로는 일부러 성공, 실패, 건너뜀, 취소되는 job을 두고 집계 job을 여러 설정으로 `pull_request`와 `push` 이벤트에서 호출합니다. job 결과와 annotation, PR 코멘트를 GitHub API로 조회하여 검증용 PR 본문에 적은 job별 기대 결과와 비교합니다. 설정을 바꿔야 하는 시나리오(AC-8, AC-12)는 검증 워크플로를 고친 커밋을 차례로 push하여 확인하고, 마지막에 처음 설정으로 되돌립니다.

| 수용 기준 | 검증 방법 |
| --- | --- |
| AC-1 | 단위: 두 job이 `success`인 맵에서 `pass`를 확인합니다. E2E: 실제 `toJSON(needs)`로 집계 job이 성공하는지 확인합니다. |
| AC-2 | 단위: `skipped` job이 목록에 있을 때와 없을 때를 확인합니다. E2E: 실제로 건너뛴 job으로 두 경우를 확인합니다. |
| AC-3 | 단위: `failure`, `cancelled` job의 두 경우를 확인합니다. E2E: 실제로 실패한 job과 취소된 job으로 확인합니다. |
| AC-4 | 단위: 목록을 바꿔 지정한 두 경우가 모두 `fail`인지 확인합니다. |
| AC-5 | 단위: 알 수 없는 결과 값을 두 목록에 모두 넣어도 `fail`인지 확인합니다. |
| AC-6 | 단위: 쉼표, 공백, 줄바꿈이 섞인 목록과 목록 미지정을 확인합니다. |
| AC-7 | 단위: 가짜 `core`로 error annotation 두 개와 로그, 실행 요약의 세 행을 확인합니다. E2E: 실제 annotation이 표시되는지 확인합니다. |
| AC-8 | 단위: 다섯 가지 잘못된 입력에서 `invalid`, error annotation, 입력 오류 코멘트 본문을 확인합니다. E2E: AC-11 뒤에 빈 입력으로 실행하여 집계 job이 실패하고 입력 오류 코멘트 하나만 남는지 확인합니다. |
| AC-9 | 단위: 입력값에 `$(touch <파일>)`과 `::error::`를 넣고 파일이 생기지 않는지, 로그 출력이 `::stop-commands::` 안에 있는지 확인합니다. 정적 검사: `action.yml`의 `inputs.` 참조가 모두 `env`의 `CHECK_NEEDS_*` 정의인지 확인합니다. E2E: 실제 실행에서 그 문자열로 인한 annotation이 생기지 않는지 확인합니다. |
| AC-10 | 단위: `ghost`의 warning과 판정 두 경우를 확인합니다. |
| AC-11 | E2E: 같은 PR에서 두 번 실행한 뒤 이 key의 코멘트가 하나인지 확인합니다. |
| AC-12 | E2E: `ghost`를 지우고 실행한 뒤 이 key의 코멘트가 없는지 확인합니다. |
| AC-13 | E2E: `pull-requests` 권한 없이 실행하여 warning과 집계 job 성공을 확인하고, `push` 이벤트로 실행하여 코멘트 step이 건너뛰어지는지 확인합니다. |
| AC-14 | 단위: 워크플로 경로와 job ID가 다르면 key가 다른지 확인합니다. E2E: 검증용 PR의 서로 다른 워크플로 두 개에서 실행하여 코멘트가 각각 남고, 한쪽만 고친 뒤 그쪽 코멘트만 사라지는지 확인합니다. |

## 위험 요소

- **`needs` 컨텍스트의 형식:** `toJSON(needs)`가 job ID를 키로, `result`와 `outputs`를 값으로 담는다는 사실은 문서로 알고 있지만 이 레포에서 실제로 확인하지 않았습니다(미확인). E2E의 AC-1부터 AC-3에서 확인합니다.
- **composite action 안의 `$/` 참조:** 공식 문서에서 composite action이 `$/`로 같은 저장소의 액션을 참조할 수 있다는 사실을 확인했습니다. 다른 저장소가 태그로 이 액션을 호출할 때 `pr-comment`도 같은 커밋으로 해석되는지는 E2E에서 확인합니다. actionlint는 `$/`를 오류로 보고하므로, 그 오류만 무시합니다.
- **fork PR:** fork에서 연 PR에서는 코멘트 작성이 실패하므로 안내 코멘트 대신 warning만 남습니다(FR-12). 매뉴얼에 적습니다.
- **key가 겹치는 구성:** 같은 reusable workflow를 한 워크플로에서 두 번 호출하면 두 집계 job의 key가 같아 서로의 안내 코멘트를 정리합니다(Q-3에서 감수한 제약). 매뉴얼에 적습니다.

## 참고 자료

- [GitHub Docs: Metadata syntax reference (composite action의 `continue-on-error`, `$/` 참조)](https://docs.github.com/en/actions/reference/workflows-and-actions/metadata-syntax)
- [GitHub Docs: Contexts reference (`needs`, `github.workflow_ref`, `job.workflow_file_path`)](https://docs.github.com/en/actions/reference/workflows-and-actions/contexts)
- [re-actors/alls-green](https://github.com/re-actors/alls-green)
