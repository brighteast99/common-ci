---
id: "003"
plan: ./plan.md
status: approved
analyze: passed
---

# 003 PR 코멘트 작업 목록

로컬에는 Node.js가 없으므로, 단위 테스트는 `docker run --rm -v "$PWD:/w" -w /w node:24-alpine sh tests/pr-comment/run.sh`로 실행합니다. 아래에서는 이 명령을 "단위 테스트 실행"이라고 부릅니다.

- [x] T-1 (D-2, D-3, D-4): 입력 검증, 관리 코멘트 식별, 쓰기 동작을 구현하고 단위 테스트를 작성합니다.
  - 대상 파일: `actions/pr-comment/comment.js`, `tests/pr-comment/comment.test.js`
  - 완료 조건: `comment.js`가 `{ github, context, core, inputs, readFile }`를 받는 함수를 내보내고, 가짜 객체로 작성한 테스트가 모두 통과합니다.
  - 검증 방법: 단위 테스트 실행. pr-comment AC-1, AC-2, AC-3, AC-4, AC-5, AC-6, AC-7, AC-8, AC-9, AC-11, AC-12, AC-13, AC-14의 단위 검증 항목을 테스트 케이스로 작성하고 모두 통과하는지 확인합니다.
  - 선행 작업: 없음
- [x] T-2 (D-5): 본문 길이 제한을 구현하고 단위 테스트를 추가합니다.
  - 대상 파일: `actions/pr-comment/comment.js`, `tests/pr-comment/comment.test.js`
  - 완료 조건: 상한을 넘는 본문이 상한 안으로 잘리고, 열린 코드 블록이 닫히며, 잘림 표시와 warning이 남습니다.
  - 검증 방법: 단위 테스트 실행. pr-comment AC-10
  - 선행 작업: T-1
- [x] T-3 (D-1): 액션 진입점을 만들고, 단위 테스트를 CI에서 실행하는 job을 추가합니다.
  - 대상 파일: `actions/pr-comment/action.yml`, `tests/pr-comment/run.sh`, `tests/pr-comment/comment.test.js`(action.yml 정적 검사), `.github/workflows/internal-test-actions.yml`(`detect-changes`, `test-pr-comment` job)
  - 완료 조건: 입력이 모두 `env`로 전달되고, `actions/github-script@v9`가 `comment.js`를 실행합니다. `detect-changes` job이 pr-comment 관련 경로나 이 워크플로 파일이 바뀐 PR에서 `pr-comment` 플래그를 `true`로 내고, `test-pr-comment` job이 그때만 `actions/setup-node`로 Node.js 24를 설치한 뒤 `tests/pr-comment/run.sh`를 실행합니다.
  - 검증 방법: `docker run --rm -v "$PWD:/repo" -w /repo rhysd/actionlint:latest -color`를 실행하여, `$/` 형식에 대한 오류 외에는 보고가 없는지 확인합니다. `grep -n 'inputs\.' actions/pr-comment/action.yml`로 `${{ inputs.* }}`가 `env` 블록에만 있는지 확인합니다. pr-comment NFR-2와 AC-13의 액션 수준 검증이며, 같은 검사를 단위 테스트에도 넣습니다.
  - 선행 작업: T-2
- [x] T-4 (D-1, D-3, D-4): 검증용 저장소에서 실제 GitHub 동작을 한 번 확인합니다.
  - 대상: `brighteast99/test-repository`의 검증용 브랜치와 PR. 이 저장소에는 파일을 추가하지 않습니다.
  - 완료 조건: 검증용 PR에서 이 저장소의 액션을 커밋 SHA로 호출하여 파일 본문 생성, 같은 커밋 갱신, 👀 리액션 뒤 갱신과 정리, 전체 삭제를 차례로 실행하고 GitHub API로 판정합니다. 끝날 때 `if: always()`인 step에서 시험용 코멘트를 모두 지웁니다.
  - 검증 방법: 검증용 워크플로 실행이 성공하는지, 실행 뒤 PR에 시험용 코멘트가 남지 않는지 확인합니다. pr-comment AC-3, AC-4, AC-5, AC-6, AC-9의 E2E 검증 항목입니다.
  - 선행 작업: T-3
- [x] T-5 (D-6): 매뉴얼과 카탈로그를 작성합니다.
  - 대상 파일: `actions/pr-comment/README.md`, `README.md`
  - 완료 조건: 매뉴얼에 사용 예시, 입력, 필요한 권한, 동작 규칙, 실패 처리, 결과에 따라 본문과 `clear`를 바꾸는 예시와 앞 step 실패 시 실행하지 않는 조건이 있습니다. 루트 카탈로그에 pr-comment 행이 있고 매뉴얼로 링크됩니다.
  - 검증 방법: 매뉴얼의 입력 표를 `action.yml`의 입력 목록과 비교하여 이름, 기본값, 필수 여부가 같은지 확인합니다. 카탈로그 링크 경로의 파일이 있는지 확인합니다.
  - 선행 작업: T-3

## analyze 결과

| 점검 | 결과 | 내용 |
| --- | --- | --- |
| 추적 | 통과 | FR-1부터 FR-15, NFR-1, NFR-2가 D-1부터 D-6에 연결되고, D-n은 모두 T-1부터 T-5에서 구현됩니다. AC-1부터 AC-14는 plan의 검증 방법과 T-1, T-2, T-3, T-4의 검증 방법에 모두 있습니다. E2E에서 뺀 AC-1, AC-13, AC-14는 단위 테스트와 정적 검사로 검증합니다. |
| 모순 | 통과 | 빈 본문(FR-8, D-4), 전체 삭제와 다른 입력의 관계(FR-7, D-4), 이벤트 제한(FR-13, D-2), 작성 실패(FR-15, D-4)의 동작이 문서마다 같습니다. |
| 요구사항 충돌 | 통과 | 새 기능이라 기존 요구사항이 없고, 이번 요구사항끼리 동시에 만족할 수 있습니다. |
| 용어 | 통과 | 키, 관리 코멘트, 보존 표시, 현재 커밋을 spec, plan, tasks에서 같은 뜻으로 씁니다. |
| 남은 결정 | 통과 | 미결이나 보류 상태인 의사결정 항목이 없습니다. |
| 범위 | 통과 | T-3의 테스트 워크플로, 변경 판정 job, `run.sh` 진입점과 T-4의 검증용 저장소 확인은 plan의 기술 선택과 검증 방법에 근거가 있습니다. spec에 없는 기능 추가는 없습니다. |

### 참고

- FR-9는 "이 기능이 아닌 작성자"의 코멘트를 제외한다고 정합니다. D-3은 작성자를 `github-actions[bot]`으로 판별하므로, 같은 저장소의 다른 워크플로가 기본 토큰으로 마커와 같은 형식의 코멘트를 남기면 관리 코멘트로 봅니다. 사람이 남긴 코멘트를 보호하는 AC-8에는 영향이 없고, 마커 형식을 흉내 내는 다른 워크플로는 이 레포가 다룰 범위 밖이므로 기록만 남깁니다.

## 검수 결과

단위 테스트는 "단위 테스트 실행" 명령으로 실행했고 15개가 모두 통과했습니다. E2E는 검증용 저장소 `brighteast99/test-repository`의 PR에서 이 저장소의 커밋 `a40f6ab`을 SHA로 호출해 확인했습니다(실행 49898045029, 모든 step 성공, 실행 뒤 남은 코멘트 0개). 첫 실행 49897349034는 검증 조건이 본문 파일 끝의 줄바꿈을 고려하지 않아 실패했고, 조건만 고쳐 다시 실행했습니다.

| AC | 결과 | 근거 |
| --- | --- | --- |
| pr-comment AC-1 | 통과 | 단위 테스트 `AC-1` 통과 |
| pr-comment AC-2 | 통과 | 단위 테스트 `AC-2` 통과 |
| pr-comment AC-3 | 통과 | 단위 테스트 `AC-3` 통과. E2E: `body-file`로 남긴 코멘트의 본문과 작성자 `github-actions[bot]` 확인 |
| pr-comment AC-4 | 통과 | 단위 테스트 `AC-4` 통과. E2E: 같은 커밋에서 다시 호출하자 같은 코멘트 ID의 본문이 바뀜 |
| pr-comment AC-5 | 통과 | 단위 테스트 `AC-5` 통과. E2E: 정리 후 👀가 없는 이전 코멘트가 남지 않음 |
| pr-comment AC-6 | 통과 | 단위 테스트 `AC-6` 통과. E2E: 전체 삭제 후 👀 코멘트 하나만 남음 |
| pr-comment AC-7 | 통과 | 단위 테스트 `AC-7` 통과 |
| pr-comment AC-8 | 통과 | 단위 테스트 `AC-8` 통과 |
| pr-comment AC-9 | 통과 | 단위 테스트 `AC-9` 통과. E2E: API로 👀를 단 코멘트가 갱신과 정리, 전체 삭제 뒤에도 본문이 바뀌지 않고 남음 |
| pr-comment AC-10 | 통과 | 단위 테스트 `AC-10` 통과: 70,000자 본문, 열린 코드 블록, 서로게이트 쌍 |
| pr-comment AC-11 | 통과 | 단위 테스트 `AC-11` 통과: `push`, `pull_request_target`, 일부 삭제 실패 |
| pr-comment AC-12 | 통과 | 단위 테스트 `AC-12` 통과: 코멘트 151개 |
| pr-comment AC-13 | 통과 | 단위 테스트 `AC-13` 두 개 통과: 입력 문자열 미실행, action.yml의 env 전달 정적 검사 |
| pr-comment AC-14 | 통과 | 단위 테스트 `AC-14` 통과 |
