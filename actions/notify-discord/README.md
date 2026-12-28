# notify-discord

Discord 웹훅으로 채널에 알림 메시지 하나를 보냅니다.

메시지는 다음 순서로 표시됩니다.

- 레포 이름(`<owner>/<repo>`): 자동으로 표시합니다.
- 제목과 요약
- 상세 항목: 접힌 상태로 표시되고, 이름을 누르면 내용이 펼쳐집니다.
- 링크 버튼

레포 이름을 제외한 내용은 호출할 때 지정합니다. 제목 외에는 모두 생략할 수 있습니다.

## 준비

1. Discord에서 알림을 받을 채널의 설정을 열고, 연동(Integrations) 메뉴에서 웹훅을 만든 뒤 주소를 복사합니다. 채널의 웹훅 관리 권한이 필요합니다.
2. 복사한 주소를 레포의 시크릿으로 등록합니다. 아래 예시에서는 `DISCORD_WEBHOOK_URL`이라는 이름을 사용합니다.

웹훅 주소를 아는 사람은 누구나 그 채널에 메시지를 보낼 수 있습니다. 워크플로에 주소를 직접 적으면 실행 로그에도 드러나므로, 반드시 시크릿으로 전달합니다.

GitHub는 실행 로그에 나온 시크릿만 가립니다. `title`, `body`, `details` 파일처럼 메시지에 넣은 내용에 시크릿이 들어 있으면 채널에 그대로 표시됩니다. 도구의 출력을 보낼 때는 시크릿이 섞이지 않는지 먼저 확인합니다.

## 사용 예시

### 릴리스 알리기

```yaml
name: notify-release

on:
  release:
    types: [published]

permissions: {}

jobs:
  notify:
    runs-on: ubuntu-latest
    steps:
      - uses: brighteast99/common-ci/actions/notify-discord@v1
        with:
          webhook-url: ${{ secrets.DISCORD_WEBHOOK_URL }}
          status: success
          title: ${{ github.event.release.tag_name }} 릴리스
          buttons: |
            릴리스 노트 | ${{ github.event.release.html_url }}
```

### 검사 실패를 상세 내용과 함께 알리기

검사 결과를 파일로 저장하고, 앞 step이 실패했을 때만 알림을 보냅니다.

```yaml
name: weekly-check

on:
  schedule:
    - cron: "17 0 * * 1"

permissions: {}

jobs:
  check:
    runs-on: ubuntu-latest
    permissions:
      contents: read
    steps:
      - uses: actions/checkout@v7
        with:
          persist-credentials: false

      - run: ./check-links.sh > links.md
        shell: bash

      - run: ./check-licenses.sh > licenses.md
        if: ${{ !cancelled() }}
        shell: bash

      - uses: brighteast99/common-ci/actions/notify-discord@v1
        if: ${{ failure() }}
        with:
          webhook-url: ${{ secrets.DISCORD_WEBHOOK_URL }}
          status: failure
          title: 주간 검사 실패
          body: 링크 또는 라이선스 검사에서 문제를 찾았습니다.
          details: |
            링크 검사 | links.md
            라이선스 검사 | licenses.md
          buttons: |
            실행 로그 확인 | ${{ github.server_url }}/${{ github.repository }}/actions/runs/${{ github.run_id }}
            code scanning 확인 | ${{ github.server_url }}/${{ github.repository }}/security/code-scanning
```

## 입력

| 이름 | 필수 | 기본값 | 설명 |
| ---- | ---- | ------ | ---- |
| `webhook-url` | :o: | | Discord 웹훅 주소입니다. 일반 채널의 웹훅을 사용합니다. |
| `title` | :o: | | 제목입니다. Markdown 서식을 적용하지 않고 글자 그대로 표시합니다. |
| `body` | :x: | `""` | 제목 아래에 표시할 요약(Markdown)입니다. |
| `status` | :x: | `info` | 메시지 왼쪽 선의 색을 정합니다. `success`(초록), `failure`(빨강), `warning`(노랑), `info`(파랑) 중 하나입니다. |
| `details` | :x: | `""` | 상세 항목입니다. 한 줄에 하나씩 `이름 \| 파일 경로` 형식으로 적습니다. 파일 내용은 Markdown으로 표시합니다. 상대 경로는 작업 디렉터리(`github.workspace`) 기준입니다. |
| `buttons` | :x: | `""` | 링크 버튼입니다. 한 줄에 하나씩 `이름 \| 주소` 형식으로 다섯 개까지 적습니다. 주소는 512자 이하의 `http` 또는 `https` 주소여야 합니다. |

`details`와 `buttons`의 한 줄에 `|`가 여러 개 있으면 마지막 `|`를 기준으로 나눕니다. 출력은 없습니다.

`${{ job.status }}`는 취소된 job에서 `cancelled`가 되는데, `status`는 이 값을 허용하지 않습니다. job의 결과를 `status`로 넘기려면 `${{ job.status == 'cancelled' && 'warning' || job.status }}`처럼 다른 값으로 바꿉니다.

## 필요한 권한과 조건

- `GITHUB_TOKEN` 권한이 필요하지 않습니다.
- 액션 자체는 체크아웃이 필요하지 않습니다. 저장소에 있는 파일을 `details`로 넘길 때만 호출 job에서 체크아웃합니다.
- 포럼 채널과 미디어 채널의 웹훅은 지원하지 않습니다.

## 동작

- **웹훅 주소가 비어 있는 경우:** 알림을 보내지 않고 warning을 남긴 뒤 성공합니다. fork에서 연 PR과 Dependabot이 연 PR의 실행은 레포의 시크릿을 읽을 수 없어 이 경우에 해당합니다. 시크릿을 등록하지 않았거나 이름을 잘못 적은 경우에도 같으므로, 알림이 오지 않으면 warning을 확인합니다.
- **길이 제한:** 메시지의 글은 레포 이름과 제목을 포함해 4,000자까지입니다. 넘으면 상세 내용, 요약 순서로 뒷부분을 자르고, 잘렸다는 표시와 warning을 남깁니다. 제목은 256자, 상세 항목의 이름은 100자, 버튼의 이름은 80자까지 표시합니다.
- **상세 항목의 개수:** 10개까지 표시합니다. 넘으면 표시하지 않은 항목의 수를 메시지에 적고 warning을 남깁니다.
- **상세 파일이 없는 경우:** 그 항목에 "내용을 읽지 못했습니다."를 표시하고 warning을 남긴 뒤 알림을 보냅니다. 검사가 중간에 멈춰 결과 파일을 만들지 못해도 실패 알림은 도착합니다.
- **멘션:** 메시지에 `@everyone`이나 멘션 형식의 문자열이 있어도 아무도 호출하지 않습니다.
- **재시도:** 요청 한도 초과, Discord 서버 오류, 연결 실패는 최대 네 번까지 전송을 시도하고, 전체 시간은 2분을 넘지 않습니다. Discord가 메시지를 저장한 뒤 응답만 끊기면 같은 알림이 두 번 표시될 수 있습니다.

## 실패 조건

- 입력이 잘못된 경우(Discord 웹훅 주소가 아닌 값, 빈 제목, 허용하지 않는 `status`, 형식이 잘못된 `details`와 `buttons`). 알림을 보내기 전에 실패합니다.
- 알림을 보내지 못한 경우(삭제된 웹훅, 재시도 후에도 계속되는 오류 등). 원인은 error annotation으로 표시됩니다.

알림 실패가 job 결과에 영향을 주지 않게 하려면 step에 `continue-on-error: true`를 지정합니다.
