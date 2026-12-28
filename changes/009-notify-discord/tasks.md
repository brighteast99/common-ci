---
id: "009"
plan: ./plan.md
status: done
analyze: passed
---

# 009 Discord 알림 작업 목록

단위 테스트는 `tests/notify-discord/run.sh`로 실행합니다. Node.js가 없는 환경에서는 `docker run --rm -v "$PWD:/w" -w /w node:24-alpine sh tests/notify-discord/run.sh`를 사용합니다.

- [x] T-1 (D-2, D-3): 입력 검증과 메시지 구성을 구현하고 단위 테스트를 작성합니다.
  - 대상 파일: `actions/notify-discord/notify.js`, `tests/notify-discord/notify.test.js`, `tests/notify-discord/run.sh`
  - 완료 조건: 올바른 입력은 D-3의 구성으로 메시지가 되고, 잘못된 입력은 요청 없이 실패합니다.
  - 검증 방법: 단위 테스트 실행. notify-discord AC-1, AC-2, AC-3, AC-4, AC-5, AC-7, AC-8, AC-9, AC-12, AC-15, AC-16
  - 선행 작업: 없음
- [x] T-2 (D-4): 길이 제한을 구현하고 단위 테스트를 추가합니다.
  - 대상 파일: `actions/notify-discord/notify.js`, `tests/notify-discord/notify.test.js`
  - 완료 조건: 어떤 입력에서도 글의 합계가 4,000자를 넘지 않고, 자른 곳에 표시와 warning이 남습니다.
  - 검증 방법: 단위 테스트 실행. notify-discord AC-6
  - 선행 작업: T-1
- [x] T-3 (D-5): 전송과 재시도를 구현하고 단위 테스트를 추가합니다.
  - 대상 파일: `actions/notify-discord/notify.js`, `tests/notify-discord/notify.test.js`
  - 완료 조건: 일시적인 오류는 정해진 횟수와 시간 안에서 다시 시도하고, 그 밖의 오류는 바로 실패하며, 출력에 웹훅 주소가 없습니다.
  - 검증 방법: 단위 테스트 실행. notify-discord AC-10, AC-11, AC-13
  - 선행 작업: T-1
- [x] T-4 (D-1, D-6): 액션 진입점을 만들고 테스트를 CI에 연결합니다.
  - 대상 파일: `actions/notify-discord/action.yml`, `tests/notify-discord/notify.test.js`, `.github/workflows/internal-test-actions.yml`, `tests/repo-ci/detect-changes.sh`, `tests/repo-ci/detect-changes.test.sh`
  - 완료 조건: `action.yml`의 스크립트가 환경 변수로 받은 입력으로 동작하고, 이 액션의 파일이 바뀐 PR에서만 `test-notify-discord` job이 실행됩니다.
  - 검증 방법: 단위 테스트(notify-discord AC-14)와 `tests/repo-ci/detect-changes.test.sh`를 실행합니다. 레포의 lint와 보안 검사를 실행하여 새 발견 항목이 없는지 확인합니다.
  - 선행 작업: T-2, T-3
- [x] T-5 (D-7): 매뉴얼과 카탈로그를 작성합니다.
  - 대상 파일: `actions/notify-discord/README.md`, `README.md`
  - 완료 조건: 매뉴얼만 읽고 웹훅 등록부터 알림 전송까지 설정할 수 있습니다.
  - 검증 방법: 입력 표를 `action.yml`과 비교하고, 예시 워크플로를 actionlint와 yamllint로 검사합니다. 카탈로그 링크의 파일이 있는지 확인합니다.
  - 선행 작업: T-4
- [x] T-6 (D-3, D-5): 모든 요소를 넣은 메시지를 실제 채널로 한 번 보냅니다.
  - 대상: 사용자가 정한 Discord 일반 채널. 전송 방법과 시점은 실행하기 전에 사용자에게 확인합니다.
  - 완료 조건: 밑줄과 별표가 들어 있는 제목, 요약, 상세 항목 두 개, 버튼 두 개가 의도대로 표시되고, 버튼을 누르면 지정한 주소가 열립니다.
  - 검증 방법: `notify.js`로 전송하고 화면을 확인합니다. notify-discord AC-1, AC-3, AC-4, AC-14의 표시 확인 항목입니다.
  - 선행 작업: T-3

## analyze 결과

| 점검 | 결과 | 내용 |
| --- | --- | --- |
| 추적 | 통과 | FR-1부터 FR-18, NFR-1부터 NFR-4가 D-1부터 D-6에 연결되고, D-1부터 D-7은 T-1부터 T-6에서 구현됩니다. AC-1부터 AC-16은 plan의 검증 방법과 작업의 검증 방법에 모두 있습니다. |
| 모순 | 통과 | 자르는 순서(FR-8, D-4), 항목 개수 초과(FR-9, D-3), 읽지 못한 파일(FR-18, D-3), 재시도 시간(NFR-4의 2분, D-5의 110초)이 문서마다 양립합니다. |
| 요구사항 충돌 | 통과 | FR-10은 형식이 잘못된 줄을 실패로, FR-18은 형식이 맞지만 파일을 읽을 수 없는 항목을 전송으로 처리하므로 대상이 겹치지 않습니다. FR-11과 FR-12는 웹훅 주소가 비어 있는지에 따라 나뉩니다. |
| 용어 | 통과 | spec의 요약과 상세 항목은 plan에서 입력 `body`와 `details`로 대응하며, 다른 뜻으로 쓰지 않습니다. |
| 남은 결정 | 통과 | 미결이나 보류 상태인 의사결정 항목이 없습니다. |
| 범위 | 통과 | spec이나 plan에 근거가 없는 작업은 없습니다. |

## 검수 결과

단위 테스트는 Node.js 24에서 `tests/notify-discord/run.sh`로 실행했고 22개가 모두 통과했습니다. 실제 전송은 T-6에 따라 모든 요소를 넣은 메시지를 일반 채널로 한 번 보내 화면에서 확인했습니다. 레포의 actionlint, yamllint, shellcheck, 스키마 검증, zizmor(오프라인)에서 새 발견 항목이 없고, `tests/repo-ci/detect-changes.test.sh`가 통과했습니다. poutine과 zizmor의 온라인 검사는 PR의 `security-scan` job에서 확인합니다.

| AC | 결과 | 근거 |
| --- | --- | --- |
| notify-discord AC-1 | 통과 | 단위 테스트 `AC-1` 두 개 통과. 실제 전송: 레포 이름이 맨 위에 제목보다 크게 표시됨 |
| notify-discord AC-2 | 통과 | 단위 테스트 통과: 잘못된 입력 10가지 |
| notify-discord AC-3 | 통과 | 단위 테스트 통과. 실제 전송: 두 항목이 접힌 상태로 표시되고, 누르면 코드 블록과 목록을 포함한 내용이 펼쳐짐 |
| notify-discord AC-4 | 통과 | 단위 테스트 두 개 통과. 실제 전송: 버튼 두 개가 각각 지정한 주소를 엶 |
| notify-discord AC-5 | 통과 | 단위 테스트 통과 |
| notify-discord AC-6 | 통과 | 단위 테스트 `AC-6` 두 개 통과: 긴 상세 내용, 긴 요약, 열린 코드 블록, 서로게이트 쌍, 긴 제목과 이름 |
| notify-discord AC-7 | 통과 | 단위 테스트 통과: 상세 항목 12개 |
| notify-discord AC-8 | 통과 | 단위 테스트 통과. 러너에서 웹훅 주소를 비운 호출은 PR의 `test-notify-discord` job에서 확인 |
| notify-discord AC-9 | 통과 | 단위 테스트 통과: 잘못된 주소 6가지, 허용하는 주소 3가지 |
| notify-discord AC-10 | 통과 | 단위 테스트 통과: 서버 오류, 연결 실패, 본문과 헤더로 대기 시간을 알려 주는 요청 한도 초과 |
| notify-discord AC-11 | 통과 | 단위 테스트 `AC-11` 세 개 통과: 계속되는 서버 오류, 삭제된 웹훅, 거절된 본문, 긴 대기 시간, 전체 시간 제한, 요청별 시간 제한, 리디렉션 |
| notify-discord AC-12 | 통과 | 단위 테스트 통과: 전송 요청이 모든 멘션의 호출을 막도록 지정함. 받는 기기에서 알림이 울리지 않는 것까지는 확인하지 않음 |
| notify-discord AC-13 | 통과 | 단위 테스트 통과: 성공, 거절, 연결 실패, 주소가 섞인 오류 문구, 잘못된 주소 |
| notify-discord AC-14 | 통과 | 단위 테스트 `AC-14` 두 개 통과. 실제 전송: 제목의 밑줄과 별표가 그대로 표시됨 |
| notify-discord AC-15 | 통과 | 단위 테스트 통과 |
| notify-discord AC-16 | 통과 | 단위 테스트 통과 |
