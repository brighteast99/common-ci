# pr-comment

PR에 주어진 본문을 코멘트로 남깁니다.

코멘트에는 호출할 때 지정한 key가 붙습니다. 같은 key로 남긴 이전 코멘트는 다음과 같이 정리할 수 있습니다.

- 같은 커밋에서 다시 실행하면 새 코멘트 대신 이전 코멘트를 고칩니다(`upsert`).
- 코멘트를 남긴 뒤 이전 코멘트를 지웁니다(`delete-previous`).
- 코멘트를 남기지 않고 이전 코멘트를 모두 지웁니다(`clear`).

## 사용 예시

### 검사 결과에 따라 코멘트를 남기거나 지우기

검사에서 문제를 찾으면 결과 코멘트를 하나만 유지하고, 문제가 없으면 결과 코멘트를 모두 지웁니다. 같은 커밋에서 다시 실행하면 기존 코멘트를 고치고, 새 커밋에서 실행하면 새 코멘트를 남긴 뒤 이전 코멘트를 지웁니다. 이전 커밋의 실행은 코멘트를 바꾸지 않습니다.

```yaml
jobs:
  check:
    runs-on: ubuntu-latest
    permissions:
      contents: read
      pull-requests: write
    steps:
      - uses: actions/checkout@v7
        with:
          persist-credentials: false

      # 검사 결과를 report.md에 쓰고, 문제가 있으면 found=true 출력
      - id: check
        shell: bash
        run: |
          if ./check.sh > report.md; then
            echo "found=false" >> "$GITHUB_OUTPUT"
          else
            echo "found=true" >> "$GITHUB_OUTPUT"
          fi

      # 현재 PR의 head 커밋 조회
      - id: head
        shell: bash
        env:
          GH_TOKEN: ${{ github.token }}
          PR: ${{ github.event.pull_request.number }}
        run: |
          sha="$(gh api "repos/$GITHUB_REPOSITORY/pulls/$PR" --jq .head.sha)"
          echo "sha=$sha" >> "$GITHUB_OUTPUT"

      - uses: brighteast99/common-ci/actions/pr-comment@v1
        if: steps.head.outputs.sha == github.event.pull_request.head.sha
        with:
          key: my-check
          body-file: ${{ steps.check.outputs.found == 'true' && 'report.md' || '' }}
          clear: ${{ steps.check.outputs.found != 'true' }}
          upsert: same-commit
          delete-previous: "true"
```

- 본문과 `clear: true`는 함께 지정할 수 없으므로, 결과에 따라 `body-file`과 `clear`를 함께 바꿉니다.
- `if`에서 실행을 일으킨 커밋이 현재 PR의 head 커밋인지 확인하여, 이전 커밋의 실행이면 코멘트 step을 건너뜁니다. 자세한 기준은 [최신 결과인지 확인하기](#최신-결과인지-확인하기)에 있습니다.
- 앞 step이 하나라도 실패하면 코멘트 step을 건너뜁니다. `if`에 `always()`나 `!cancelled()`를 넣으면, 결과를 만들지 못한 실행이 "문제 없음"으로 처리되어 이전 결과 코멘트가 지워질 수 있습니다.

### 항상 새 코멘트 남기기

```yaml
- uses: brighteast99/common-ci/actions/pr-comment@v1
  with:
    key: deploy-preview
    body: "미리보기 주소: https://example.com/pr-${{ github.event.pull_request.number }}"
```

## 최신 결과인지 확인하기

이전 커밋의 실행을 재실행하거나 그 실행이 새 커밋의 실행보다 늦게 끝나면, 이전 결과가 최신 결과 코멘트를 바꿀 수 있습니다. 이 액션은 본문이 무엇을 검사한 결과인지 알 수 없으므로, 호출하는 워크플로에서 검사 대상에 맞게 확인합니다.

- **커밋의 내용을 검사하는 경우:** 실행을 일으킨 커밋(`github.event.pull_request.head.sha`)이 현재 PR의 head 커밋과 같을 때만 호출합니다. [위의 예시](#검사-결과에-따라-코멘트를-남기거나-지우기)가 이 방법을 사용합니다.
- **PR의 제목이나 본문을 검사하는 경우:** 이벤트에 담긴 값 대신 현재 값을 API로 조회하여 검사합니다.

## 입력

| 이름 | 필수 | 기본값 | 설명 |
| ---- | ---- | ------ | ---- |
| `key` | :o: | | 코멘트를 구분하는 식별자입니다. 영문, 숫자, `.`, `_`, `/`, `-`만 쓸 수 있습니다. |
| `body` | :x: | `""` | 코멘트 본문(Markdown)입니다. `body-file`과 함께 지정할 수 없습니다. |
| `body-file` | :x: | `""` | 코멘트 본문 파일의 경로입니다. 상대 경로는 작업 디렉터리(`github.workspace`) 기준입니다. `body`와 함께 지정할 수 없습니다. |
| `upsert` | :x: | `none` | `none`이면 항상 새 코멘트를 남깁니다. `same-commit`이면 현재 PR head 커밋에서 남긴 같은 key의 가장 최근 코멘트를 고치고, 그런 코멘트가 없으면 새로 남깁니다. |
| `delete-previous` | :x: | `"false"` | `"true"`이면 코멘트를 남기거나 고친 뒤 같은 key의 나머지 코멘트를 삭제합니다. |
| `clear` | :x: | `"false"` | `"true"`이면 코멘트를 남기지 않고 같은 key의 코멘트를 모두 삭제합니다. 이때 `upsert`와 `delete-previous`는 무시합니다. `body`, `body-file`과 함께 지정할 수 없습니다. |

출력은 없습니다.

## 필요한 권한과 조건

- `pull_request` 이벤트에서만 동작합니다. `pull_request_target`, `push` 등 다른 이벤트에서 호출하면 실패합니다.
- 호출 job에 `permissions: pull-requests: write`가 필요합니다. 액션은 워크플로의 기본 토큰(`github.token`)으로 코멘트를 남깁니다.
- fork에서 연 PR에서는 기본 토큰에 쓰기 권한이 없어 코멘트를 남기지 못하고 실패합니다.
- 액션 자체는 체크아웃이 필요하지 않습니다. 저장소에 있는 파일을 `body-file`로 넘길 때만 호출 job에서 체크아웃합니다.

## 동작

- **관리 대상:** 이 액션은 본문 첫 줄에 `<!-- pr-comment:<key>:<커밋 SHA> -->` 형식의 HTML 주석을 넣습니다. 본문이 이 주석으로 시작하고 작성자가 `github-actions[bot]`인 코멘트만 고치거나 삭제합니다.
- **👀 리액션 보존:** 👀 리액션이 달린 코멘트는 고치거나 삭제하지 않으므로, `upsert: same-commit`에서 고칠 코멘트에 👀가 있으면 새 코멘트를 남깁니다. 리액션을 누가 달았는지는 구분하지 않습니다. 리뷰어가 이전 결과를 남겨 두고 싶을 때 사용합니다. `delete-previous: "true"`이면 코멘트 끝에 이 방법을 안내하는 문구를 붙입니다.
- **빈 본문:** `clear`가 `"true"`가 아닌데 본문이 비어 있거나 공백뿐이면, 어떤 코멘트도 남기거나 고치거나 삭제하지 않고 notice만 남긴 뒤 성공으로 끝납니다. 본문을 만들다 실패해서 빈 값이 넘어와도 마지막 결과 코멘트가 지워지지 않습니다.
- **길이 상한:** 본문이 GitHub 코멘트 상한(65,536자)을 넘으면 상한 안에 들어가도록 자르고, 잘렸다는 표시와 warning을 남깁니다. 잘린 위치 때문에 코드 블록이 열린 채 끝나면 코드 블록을 닫습니다.

## 실패 조건

- 입력이 잘못된 경우(잘못된 key, 허용하지 않는 값, 함께 지정할 수 없는 입력, 없는 `body-file`). 어떤 코멘트도 바꾸기 전에 실패합니다.
- 코멘트를 남기거나 고치지 못한 경우(권한 부족 등). 이 실패가 job 결과에 영향을 주지 않게 하려면 step에 `continue-on-error: true`를 지정합니다.

이전 코멘트 일부를 지우지 못한 경우는 실패로 처리하지 않습니다. 코멘트마다 warning을 남기고 나머지 삭제를 계속합니다.
