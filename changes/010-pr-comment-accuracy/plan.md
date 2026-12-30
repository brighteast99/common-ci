---
id: "010"
change: ./change.md
status: approved
---

# 010 PR 코멘트의 결과 정확성 구현 계획

## 접근 방식

`check-needs`의 판정 step과 코멘트 step 사이에 head 커밋 확인 step을 추가합니다. 이 step은 `pull_request` 이벤트에서만 실행되며, 이벤트에 담긴 head 커밋이 현재 PR의 head 커밋과 같은지를 출력으로 알립니다. 코멘트 step은 두 커밋이 같을 때만 실행됩니다. 커밋이 다르거나 조회에 실패하면 코멘트를 건드리지 않고, 필요한 경우 warning만 남깁니다. 판정 step과 마지막 step은 바꾸지 않으므로 판정 결과는 달라지지 않습니다.

`pr-comment`에서는 본문을 자른 뒤 코드 블록을 닫는 부분만 고칩니다. 구분 기호의 개수를 세는 대신 본문을 줄 단위로 읽어 마지막에 열려 있는 코드 블록을 찾고, 그 블록을 연 기호와 같은 기호, 같은 들여쓰기로 닫습니다. 직접 호출하는 워크플로를 위해 매뉴얼에 확인 기준과 예시를 추가합니다.

## 설계 항목

### D-1: head 커밋 확인 step (job-result-aggregation FR-13, FR-14)

- `actions/check-needs/head.js`를 추가하고, `action.yml`의 `evaluate`와 `comment` 사이에서 `actions/github-script@v9`로 실행합니다. step의 id는 `head`이고, 조건은 `github.event_name == 'pull_request'`입니다.
- `github.rest.pulls.get`으로 현재 PR을 조회하고, 응답의 `head.sha`를 이벤트의 `pull_request.head.sha`와 비교하여 다음과 같이 처리합니다.

  | 상황 | `current` 출력 | annotation |
  | --- | --- | --- |
  | 두 커밋이 같음 | `true` | 없음 |
  | 두 커밋이 다르고 남길 안내가 있음 | `false` | 이전 커밋의 실행이므로 안내 코멘트를 생략했다는 warning |
  | 두 커밋이 다르고 남길 안내가 없음 | `false` | 없음 |
  | 조회 실패 | `false` | 안내 코멘트를 처리하지 못한 사실과 원인을 담은 warning |

- 조회 오류는 `head.js` 안에서 잡습니다. composite action에서 step이 실패하면 뒤의 step을 건너뛰고 액션 전체가 실패하므로, 오류를 잡지 않으면 판정 결과가 바뀝니다.
- 남길 안내가 있는지는 본문을 넘기지 않고 `steps.evaluate.outputs.comment-body != ''`의 결과만 환경 변수로 넘깁니다.
- 조회에는 `pull-requests: write` 권한으로 충분하므로 필요한 권한은 바뀌지 않습니다.

### D-2: 코멘트 step의 실행 조건 (job-result-aggregation FR-10, FR-11, FR-12, FR-13, FR-14)

- `comment` step의 조건을 `steps.head.outputs.current == 'true'`로 바꿉니다. `pull_request`가 아닌 이벤트에서는 `head` step이 실행되지 않아 출력이 비어 있으므로, 코멘트 step도 실행되지 않습니다.
- `pr-comment`에 넘기는 입력, `continue-on-error`, 마지막 `conclude` step은 그대로 둡니다. 코멘트 step을 건너뛰면 `outcome`이 `skipped`이므로 권한을 확인하라는 기존 warning은 표시되지 않습니다.

### D-3: 잘린 본문의 코드 블록 닫기 (pr-comment FR-12)

- `comment.js`에 본문 끝에서 열려 있는 코드 블록의 닫는 줄을 구하는 약 15줄의 함수를 추가합니다. 본문을 줄 단위로 읽으면서 열린 블록의 기호와 그 기호가 시작하는 열만 기억합니다.
  - 여는 기호는 백틱 또는 `~` 세 개 이상입니다. 앞에는 공백과 목록 기호만 올 수 있습니다. 백틱으로 연 줄의 뒷부분에 백틱이 있으면 여는 기호가 아닙니다.
  - 닫는 기호는 여는 기호와 같은 문자이고 길이가 같거나 길며, 그 줄에 다른 글자가 없어야 합니다. 여는 기호보다 네 칸 이상 더 들여쓴 기호는 블록의 내용으로 봅니다.
- 닫는 줄은 여는 기호와 같은 열에 같은 기호로 붙입니다. 목록 안의 블록을 줄 맨 앞에서 닫으면 새 코드 블록이 열리기 때문입니다.
- 본문을 자를 때 닫는 줄의 자리로 100자를 확보합니다. 닫는 줄이 이보다 길면 붙이지 않으므로, 코멘트는 항상 상한 안에 들어갑니다.
- 인용(`>`) 안의 코드 블록은 잘렸다는 표시 앞에서 인용과 함께 끝나므로 처리하지 않습니다.
- 시제품을 최상위, 목록, 중첩 목록, 인용, CRLF 등 36가지 본문에 적용하고 GitHub의 Markdown 렌더링으로 변환했습니다. 자르는 위치와 상한을 바꾼 76건에서 모두, 잘렸다는 표시와 그 뒤의 안내가 코드 블록 밖에 표시되었습니다.

### D-4: 매뉴얼 (pr-comment의 범위, job-result-aggregation FR-13, FR-14)

- `actions/pr-comment/README.md`에 최신 결과인지 호출하는 쪽에서 확인해야 한다는 안내와, `change.md`에 정한 두 가지 기준을 추가합니다.
- "검사 결과에 따라 코멘트를 남기거나 지우기" 예시의 검사 step과 코멘트 step 사이에 다음 step을 넣습니다.

  ```yaml
  # 현재 PR의 head 커밋 조회
  - id: head
    shell: bash
    env:
      GH_TOKEN: ${{ github.token }}
      PR: ${{ github.event.pull_request.number }}
    run: |
      sha="$(gh api "repos/$GITHUB_REPOSITORY/pulls/$PR" --jq .head.sha)"
      echo "sha=$sha" >> "$GITHUB_OUTPUT"
  ```

- 예시의 코멘트 step 조건은 `steps.head.outputs.sha == github.event.pull_request.head.sha`로 바꿉니다. 상태 함수가 없는 조건에는 앞 step이 모두 성공해야 한다는 조건이 함께 적용됩니다. 따라서 검사하지 못한 실행이 이전 코멘트를 지우지 않는 기존 동작이 유지됩니다. 조건에 대한 설명도 이에 맞게 고칩니다.
- `actions/check-needs/README.md`의 "안내 코멘트" 절에 이전 커밋의 실행과 조회 실패에서의 동작을 추가합니다. "필요한 권한과 조건" 절에는 비공개 저장소에서 권한이 없으면 조회 단계에서 warning이 남는다는 내용을 추가합니다.

## 기술 선택과 이유

| 결정 | 선택 | 기각한 대안 | 이유 |
| --- | --- | --- | --- |
| 조회 위치 | 판정과 분리한 step | 판정 스크립트(`check.js`) 안에서 조회 | 판정 스크립트가 네트워크를 사용하지 않는 상태를 유지하고, 조회의 결함이 판정 결과를 정하는 코드에 섞이지 않습니다. |
| 조회 오류 처리 | 스크립트에서 잡아 warning으로 남김 | step에 `continue-on-error: true` 지정 | FR-14에 따라 warning에 원인을 담아야 하는데, 마지막 step에서는 실패 여부만 알 수 있습니다. |
| 열린 코드 블록 찾기 | 여는 기호와 시작하는 열만 기억하는 약 15줄의 함수 | 목록의 범위까지 추적하는 약 30줄의 함수, Markdown 파서 추가 | 목록의 범위를 추적해야만 처리되는 본문은 대부분 자르기 전에도 코드 블록이 의도와 다르게 표시됩니다. 파서는 의존성을 추가해야 합니다. |
| 닫는 줄의 자리 | 100자를 고정으로 확보 | 닫는 줄의 길이에 맞추어 반복해서 다시 자름 | 반복 없이 상한을 지킬 수 있습니다. 본문이 최대 100자 덜 표시되지만, 상한이 65,536자이므로 영향이 작습니다. |
| 예시의 조회 실패 처리 | 조회 step을 실패시킴 | 코멘트만 생략하고 성공으로 끝냄 | 코멘트를 갱신하지 못한 사실이 드러납니다. `pr-comment`도 코멘트를 남기지 못하면 실패하므로 기준이 같습니다. |

## 검증 방법

모든 확인은 로컬에서 합니다. 확인용 PR이나 실패를 유도하는 워크플로 실행은 만들지 않습니다.

| AC | 방법 |
| --- | --- |
| pr-comment AC-10 | 단위: 백틱 네 개 이상, `~~~`, 들여쓴 기호, 목록 안, 블록 안에 다른 구분 기호나 더 들여쓴 기호가 있는 본문, CRLF에서 닫는 줄과 전체 길이를 확인합니다. 기존 테스트의 구분 기호 짝수 검사는 닫는 줄의 비교로 바꿉니다. 같은 본문의 결과를 GitHub의 Markdown 렌더링 API(`POST /markdown`)로 변환하여, 잘렸다는 표시와 👀 안내가 코드 블록 밖에 있는지도 수동으로 확인합니다. 이 API는 저장소에 기록을 남기지 않습니다. |
| pr-comment AC-1~AC-9, AC-11~AC-14 | 기존 단위 테스트를 실행합니다. |
| job-result-aggregation AC-15 | 단위: 가짜 GitHub에서 `check.js`, `head.js`, `comment.js`를 이어서 실행하고, 이전 커밋의 이벤트로 두 방향의 코멘트 상태와 warning의 유무를 확인합니다. 재실행과 늦게 끝난 실행은 모두 이벤트의 커밋이 현재 커밋과 다른 경우이므로 같은 테스트로 확인합니다. |
| job-result-aggregation AC-16 | 단위: 같은 방법으로 같은 커밋의 이벤트를 두 번 실행하여, 코멘트가 갱신되고 하나만 남는지와 안내가 없으면 삭제되는지 확인합니다. |
| job-result-aggregation AC-17 | 단위: 조회가 오류를 던질 때 `head.js`가 예외 없이 끝나고, `current`가 `false`이며, warning에 원인이 있는지 확인합니다. |
| job-result-aggregation AC-8~AC-14 | 기존 단위 테스트를 실행합니다. `action.yml`의 step 순서, 실행 조건, 출력 이름은 파일의 내용을 읽어 확인합니다. |

- `tests/check-needs/check.test.js`의 `inputs.` 참조 검사로 입력이 스크립트에 직접 들어가지 않는지도 확인합니다.
- 회귀 테스트의 유효성: 커밋한 브랜치를 임시 디렉터리에 복제하고, `comment.js`와 `check-needs`의 구현만 각각 수정 전의 내용으로 되돌려 추가한 테스트가 실패하는지 확인합니다.
- 매뉴얼의 예시는 임시 저장소의 워크플로로 저장하여 이 레포의 lint와 보안 검사 스크립트로 검사합니다.
- 전체 테스트로 `tests/pr-comment/run.sh`, `tests/check-needs/run.sh`를 실행하고, 이 레포의 lint 검사도 실행합니다.

## 위험 요소

- **실제 러너에서의 동작 (미확인)**: composite action에서 `head` step의 출력에 따라 `comment` step을 실행하거나 건너뛰는 동작은 로컬에서 실행할 수 없습니다. 조건의 문구만 테스트로 확인합니다. 같은 커밋의 정상 경로는 이 레포의 PR 게이트가 실행될 때 확인할 수 있습니다. 이전 커밋의 재실행과 조회 실패는 실제 러너에서 확인하지 않은 항목으로 남깁니다.
- **재실행의 이벤트 정보 (일부 미확인)**: GitHub 문서는 재실행이 원래 이벤트의 `GITHUB_SHA`와 `GITHUB_REF`를 사용한다고 설명합니다. 이벤트에 담긴 PR의 head 커밋도 그대로인지는 문서에 명시되어 있지 않습니다. 값이 새 커밋으로 바뀐다면 이전 커밋의 결과가 다시 최신 코멘트를 바꿀 수 있습니다.
- **조회 결과의 지연 (미확인)**: push 직후에 조회 API가 이전 head 커밋을 응답하면 이전 커밋의 안내가 남을 수 있습니다. `change.md`에서 제외한, 확인 직후에 push되는 경우와 같은 결과이며, 새 커밋의 실행이 끝나면 정리됩니다.
- **조회 응답 지연**: 별도의 시간 제한은 두지 않습니다. 응답이 늦으면 집계 job도 그만큼 늦게 끝나며, 이미 있는 코멘트 목록 조회와 같은 조건입니다.
- **처리하지 않는 본문**: 목록 안 코드 블록의 내용을 들여쓰지 않았거나 블록을 닫지 않은 본문, 들여쓰기로 만든 코드 블록 안에 짝이 없는 구분 기호가 있는 본문, 닫는 줄이 100자를 넘는 본문, 탭으로 들여쓴 구분 기호, HTML 주석이나 `<pre>` 안의 구분 기호는 처리하지 않습니다. 이런 본문이 잘리면 잘렸다는 표시가 코드 블록 안에 들어갈 수 있지만, 코멘트의 길이 상한과 warning은 그대로 적용됩니다.
- **자체 호스트 러너의 `gh`**: 예시는 GitHub 호스트 러너에 설치된 `gh`를 사용합니다. `gh`가 없는 러너에서는 조회 step이 실패하여 바로 드러납니다.

## 참고 자료

- [GitHub REST API: Get a pull request](https://docs.github.com/en/rest/pulls/pulls#get-a-pull-request)
- [GitHub Actions: Re-running workflows and jobs](https://docs.github.com/en/actions/how-tos/manage-workflow-runs/re-run-workflows-and-jobs)
- [GitHub Flavored Markdown: Fenced code blocks](https://github.github.com/gfm/#fenced-code-blocks)
