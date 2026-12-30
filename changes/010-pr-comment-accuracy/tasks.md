---
id: "010"
plan: ./plan.md
status: approved
analyze: passed
---

# 010 PR 코멘트의 결과 정확성 작업 목록

테스트는 Node.js 24로 `tests/pr-comment/run.sh`와 `tests/check-needs/run.sh`를 실행합니다. 모든 확인은 로컬에서 하며, 확인용 PR이나 워크플로 실행은 만들지 않습니다. change 011보다 먼저 구현합니다.

- [x] T-1 (D-3): 잘린 본문에서 열린 코드 블록을 여는 기호와 같은 열, 같은 기호로 닫습니다.
  - 대상 파일: `actions/pr-comment/comment.js`, `tests/pr-comment/comment.test.js`
  - 순서:
    1. AC-10 테스트의 구분 기호 짝수 검사를 닫는 줄의 비교로 바꾸고, plan에 적은 본문 형식을 추가합니다. 수정 전 코드에서 새 형식의 테스트가 실패하는지 확인합니다.
    2. 닫는 줄을 구하는 함수를 추가하고 `truncate()`의 자리 확보와 닫기 처리를 바꿉니다.
  - 완료 조건: 모든 형식에서 잘렸다는 표시가 코드 블록 밖에 있고, 코멘트가 65,536자를 넘지 않습니다. 닫는 줄이 100자를 넘는 본문에서도 상한을 지킵니다.
  - 검증 방법: `tests/pr-comment/run.sh`를 실행합니다(pr-comment AC-1부터 AC-14). 테스트에 쓴 본문의 결과를 GitHub의 Markdown 렌더링 API로 변환하여 표시의 위치를 확인합니다(pr-comment AC-10).
  - 선행 작업: 없음
- [x] T-2 (D-1, D-2): `check-needs`가 현재 head 커밋의 실행에서만 안내 코멘트를 남기거나 지우게 합니다.
  - 대상 파일: `actions/check-needs/head.js`, `actions/check-needs/action.yml`, `tests/check-needs/check.test.js`
  - 순서:
    1. 다음 테스트를 추가하고 실패하는지 확인합니다.
       - 조회가 실패하면 예외 없이 끝나고, `current`가 `false`이며, warning에 원인이 있습니다.
       - `check.js`, `head.js`, `comment.js`를 이어서 실행했을 때, 이전 커밋의 실행은 두 방향 모두에서 코멘트를 바꾸지 않고, 남길 안내가 있을 때만 warning을 남깁니다.
       - 같은 방법으로 같은 커밋을 다시 실행하면 코멘트가 갱신되어 하나만 남고, 안내가 없으면 삭제됩니다.
       - `action.yml`에서 `head` step이 `evaluate`와 `comment` 사이에 있고 `pull_request` 이벤트에서만 실행되며, `comment` step은 `head.js`가 설정하는 출력이 `true`일 때만 실행됩니다.
    2. `head.js`를 추가하고 `action.yml`에 연결합니다.
  - 완료 조건: 추가한 테스트가 통과하고, `check.js`와 `conclude` step은 바뀌지 않습니다.
  - 검증 방법: `tests/check-needs/run.sh`를 실행합니다(job-result-aggregation AC-8부터 AC-17). 이 레포의 lint와 보안 검사 스크립트를 실행하여 `action.yml`에 새 위반이나 발견 항목이 없는지 확인합니다.
  - 선행 작업: 없음
- [x] T-3 (D-4): 두 액션의 매뉴얼에 이전 커밋의 실행을 처리하는 방법을 추가합니다.
  - 대상 파일: `actions/pr-comment/README.md`, `actions/check-needs/README.md`
  - 완료 조건: `pr-comment`의 매뉴얼에 호출하는 쪽에서 확인하는 두 가지 기준과, head 커밋을 확인하는 예시가 있습니다. `check-needs`의 매뉴얼에 이전 커밋의 실행과 조회 실패에서의 동작이 있습니다. change 011이 고치는 조립 조건 목록은 바꾸지 않습니다.
  - 검증 방법: 매뉴얼의 설명을 T-1, T-2의 구현과 대조합니다. 고친 예시를 레포 밖의 임시 디렉터리에 워크플로로 저장하고, 이 레포의 lint와 보안 검사 스크립트로 검사합니다. 임시 파일을 만드는 작업은 별도의 승인을 받은 뒤에 진행합니다.
  - 선행 작업: T-1, T-2
- [x] T-4 (D-1, D-2, D-3, D-4): 전체 변경을 검증하고 셀프리뷰합니다.
  - 대상 파일: 발견한 결함이 있는 파일, `changes/010-pr-comment-accuracy/tasks.md`
  - 순서:
    1. `tests/pr-comment/run.sh`, `tests/check-needs/run.sh`, `tests/repo-ci/detect-changes.test.sh`와 이 레포의 lint, 보안 검사 스크립트를 실행합니다.
    2. 커밋한 브랜치를 임시 디렉터리에 복제하고 다음을 하나씩 적용하여, 관련 테스트가 실패하는지 확인합니다.
       - `comment.js`를 수정 전의 내용으로 되돌리면 pr-comment AC-10의 테스트가 실패합니다.
       - `action.yml`을 수정 전의 내용으로 되돌리면 step의 연결을 확인하는 테스트가 실패합니다.
       - `head.js`에서 커밋 비교를 없애면 job-result-aggregation AC-15의 테스트가, 오류 처리를 없애면 AC-17의 테스트가 실패합니다.
    3. senior-engineer-mindset과 이 변경에 해당하는 하위 스킬(fresh-context-review, surgical-change, simplicity-budget, premortem, verify-before-claiming)의 본문을 읽고 `git diff origin/main...HEAD` 전체를 검토합니다. 결함을 고치면 1번부터 다시 확인합니다.
  - 완료 조건: 모든 테스트와 검사가 통과하고, 되돌린 코드마다 관련 테스트가 실패하며, 셀프리뷰에서 찾은 결함이 남아 있지 않습니다.
  - 검증 방법: 위 순서의 실행 결과를 읽고 확인합니다. AC별 결과와 실제 러너에서 확인하지 못한 항목을 검수 결과에 기록합니다.
  - 선행 작업: T-3

push와 PR 생성은 이 목록에 포함하지 않습니다. 모든 작업을 마친 뒤 사용자에게 각각 명시적으로 승인받아 진행합니다.

## analyze 결과

| 점검 | 결과 | 내용 |
| --- | --- | --- |
| 추적 | 통과 | job-result-aggregation FR-13, FR-14는 D-1, D-2, D-4를 거쳐 T-2, T-3에 연결되고, pr-comment AC-10의 근거인 FR-12는 D-3을 거쳐 T-1에 연결됩니다. 수정하거나 추가한 AC-10, AC-15, AC-16, AC-17과 깨질 수 있는 기존 AC는 plan의 검증 방법과 T-1, T-2의 검증 방법에 있습니다. |
| 모순 | 통과 | 이전 커밋의 실행에서 warning을 남기는 조건(남길 안내가 있을 때)과 조회 실패에서 warning을 남기는 조건(항상)이 spec, plan의 표, 작업에서 같습니다. 커밋을 비교하는 기준도 모두 이벤트의 head 커밋과 현재 PR의 head 커밋입니다. |
| 요구사항 충돌 | 통과 | FR-13과 FR-14는 FR-10, FR-11의 작업을 하지 않는 조건을 정하며, 판정 결과를 바꾸지 않는다는 점에서 FR-12와 양립합니다. 같은 커밋의 재실행은 FR-13의 대상이 아니므로 AC-11, AC-12와 충돌하지 않습니다. |
| 용어 | 통과 | "이전 커밋의 실행"은 spec의 용어 정의와 같은 뜻으로만 씁니다. pr-comment의 "이전 코멘트 정리"와는 대상이 다르며, 문서에서 구분됩니다. |
| 남은 결정 | 통과 | Q-1은 결정되었고 미결이나 보류 항목은 없습니다. |
| 범위 | 통과 | 근거가 없는 작업이나 빠진 요구사항이 없습니다. `pr-comment`에 새 요구사항을 추가하지 않고 매뉴얼로 안내한다는 Q-1의 결정과 T-3이 일치합니다. |

## 검수 결과

모두 로컬에서 Node.js 24로 확인했습니다. 단위 테스트는 pr-comment 35건, check-needs 18건, 변경 판정 36건이 통과했습니다. 이 레포의 lint는 위반 없이 통과했습니다. 보안 검사의 발견 항목은 이 변경과 관계없는 `actions/setup-mise/action.yml`의 poutine 항목 1건뿐입니다.

| AC | 결과 | 근거 |
| --- | --- | --- |
| pr-comment AC-1~AC-9, AC-11~AC-14 | 통과 | 기존 단위 테스트 통과 |
| pr-comment AC-10 | 통과 | 단위 테스트 21개 통과. 코드 블록 형식 20가지의 결과를 GitHub의 Markdown 렌더링 API로 변환하여, 처리 대상인 19가지에서 잘렸다는 표시와 👀 안내가 코드 블록 밖에 있는 것을 확인. 나머지 하나는 처리하지 않는 본문(닫는 줄이 100자를 넘는 블록)이며 길이 상한만 확인 |
| job-result-aggregation AC-8~AC-14 | 통과 | 기존 단위 테스트와 `action.yml`의 step 순서, 실행 조건 테스트 통과. 권한이 없을 때 표시되는 warning(AC-13)은 실제 러너에서 다시 확인하지 않음 |
| job-result-aggregation AC-15 | 통과 | 단위 테스트 2개 통과: 두 방향의 코멘트 상태와 warning, 판정 결과 |
| job-result-aggregation AC-16 | 통과 | 단위 테스트 통과: 코멘트 갱신과 삭제 |
| job-result-aggregation AC-17 | 통과 | 단위 테스트 통과: 안내가 있는 경우와 없는 경우의 조회 실패 |

수정 코드를 되돌린 복제본에서 관련 테스트가 실패하는 것을 확인했습니다.

| 되돌린 내용 | 실패한 테스트 |
| --- | --- |
| `comment.js`를 수정 전으로 되돌림 | pr-comment AC-10의 13건 |
| `comment.js`에서 닫는 줄을 붙이지 않음 | pr-comment AC-10의 16건 |
| `check-needs/action.yml`을 수정 전으로 되돌림 | step 연결, AC-15, AC-16, AC-17의 5건 |
| `head.js`에서 커밋 비교를 없앰 | AC-15의 2건 |
| `head.js`에서 오류 처리를 없앰 | AC-17의 1건 |

매뉴얼의 예시는 임시 저장소에서 lint를 통과했습니다. 보안 검사에서는 원래 있던 체크아웃 step에 `persist-credentials: false`가 없다는 참고 수준의 항목 1건이 나왔고, 이 변경의 범위가 아니므로 고치지 않았습니다.

다음은 실제 러너에서 확인하지 않은 항목입니다.

- `head` step의 출력에 따라 `comment` step이 실행되거나 건너뛰어지는 동작
- 이전 커밋의 실행을 재실행했을 때 이벤트에 담긴 head 커밋이 처음 실행될 때의 값인지 여부
- 조회가 실패했을 때의 warning 표시
