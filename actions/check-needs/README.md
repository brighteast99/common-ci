# check-needs

`needs`에 나열한 job의 결과를 판정하여, 모든 job이 통과하면 성공하고 하나라도 통과하지 못하면 실패합니다. 이 액션을 호출하는 job 하나만 required status check로 지정하면, job 구성이 바뀌어도 브랜치 보호 설정을 고치지 않아도 됩니다.

건너뛴 job과 실패하거나 취소된 job은 허용 목록에 넣은 job만 통과로 판정합니다. 앞선 job이 실패해서 건너뛴 job까지 통과로 처리되지 않게 하기 위해서입니다.

PR에서는 호출 설정의 오류(허용 목록에 `needs`에 없는 이름이 있거나, 결과 맵 입력이 잘못된 경우)를 PR 코멘트로도 안내합니다.

## 사용 예시

```yaml
jobs:
  lint:
    runs-on: ubuntu-latest
    steps:
      - run: ./lint.sh

  test:
    if: github.event_name == 'pull_request'
    runs-on: ubuntu-latest
    steps:
      - run: ./test.sh

  all-green:
    if: always()
    needs: [lint, test]
    runs-on: ubuntu-latest
    permissions:
      pull-requests: write
    steps:
      - uses: brighteast99/common-ci/actions/check-needs@v1
        with:
          jobs: ${{ toJSON(needs) }}
          allowed-skips: test
```

- 집계 job에는 `if: always()`를 지정합니다. 이 조건이 없으면 앞선 job이 실패하거나 워크플로가 취소되었을 때 집계 job이 건너뛰어지고, GitHub은 건너뛴 required status check를 통과로 보고합니다.
- `jobs`에는 `${{ toJSON(needs) }}`를 넘깁니다.
- 브랜치 보호나 ruleset의 required status check에는 집계 job(위 예시의 `all-green`)만 지정합니다.

`re-actors/alls-green`과 입력 이름이 같으므로, `uses:` 경로만 바꾸면 옮길 수 있습니다.

## 입력

| 이름 | 필수 | 기본값 | 설명 |
| ---- | ---- | ------ | ---- |
| `jobs` | :o: | | 집계 대상 job의 결과 맵입니다. `${{ toJSON(needs) }}`를 지정합니다. |
| `allowed-skips` | :x: | `""` | 건너뛰어도(`skipped`) 통과로 판정할 job ID 목록입니다. 쉼표, 공백, 줄바꿈으로 구분합니다. |
| `allowed-failures` | :x: | `""` | 실패하거나(`failure`) 취소되어도(`cancelled`) 통과로 판정할 job ID 목록입니다. 쉼표, 공백, 줄바꿈으로 구분합니다. |

출력은 없습니다.

## 필요한 권한과 조건

- PR 코멘트로 안내하려면 집계 job에 `permissions: pull-requests: write`가 필요합니다. 권한이 없거나 fork에서 연 PR처럼 기본 토큰에 쓰기 권한이 없으면, 코멘트 대신 warning을 남기고 판정 결과는 그대로 유지합니다. 이때 pr-comment가 남기는 error annotation(`Resource not accessible by integration`)도 함께 표시되지만, 집계 job은 실패하지 않습니다.
- 액션 자체는 체크아웃이 필요하지 않습니다.

## 판정 규칙

| 결과 | 판정 |
| --- | --- |
| `success` | 통과 |
| `skipped` | `allowed-skips`에 있을 때만 통과 |
| `failure`, `cancelled` | `allowed-failures`에 있을 때만 통과 |
| 그 밖의 값 | 통과하지 못함 |

- job ID는 대소문자를 구분하여 비교합니다.
- 두 허용 목록은 서로를 대신하지 않습니다. 예를 들어 `allowed-skips`에만 있는 job이 실패하면 통과하지 못합니다.
- 매트릭스 job은 `needs`에서 job 하나의 결과로 합쳐지므로, 특정 조합만 허용할 수는 없습니다.
- job마다 이름, 결과, 판정을 실행 로그와 실행 요약(job summary)에 표시하고, 통과하지 못한 job은 error annotation으로 표시합니다.

## 안내 코멘트

`pull_request` 이벤트에서 다음 오류를 찾으면 원인과 고치는 방법을 PR 코멘트로 남깁니다. 다른 이벤트에서는 annotation으로만 알립니다.

- **허용 목록에 `needs`에 없는 이름이 있는 경우:** 이름을 잘못 적었거나 job 이름을 바꾸고 목록을 고치지 않은 경우입니다. 이 이름은 판정에 쓰이지 않으므로 집계 job은 판정을 계속하며, warning annotation도 함께 남깁니다.
- **결과 맵 입력이 잘못된 경우:** `jobs`가 비어 있거나, JSON 객체가 아니거나, job이 없거나, 결과 값(`result`)이 없는 job이 있는 경우입니다. 집계 job은 판정하지 않고 실패합니다.

안내 코멘트는 [pr-comment](../pr-comment/README.md)로 관리하며, 다음 규칙을 따릅니다.

- 코멘트는 호출한 워크플로 파일과 집계 job의 ID로 구분합니다. 새로 실행하면 같은 집계 job이 남긴 이전 코멘트를 정리하여 최신 코멘트 하나만 남기고, 오류가 없어지면 코멘트를 지웁니다. 같은 reusable workflow를 한 워크플로에서 두 번 호출하면 두 집계 job의 구분 기준이 같아지므로, 서로의 안내 코멘트를 정리합니다.
- 👀 리액션이 달린 코멘트는 정리하거나 지우지 않습니다.

## 실패 조건

- 통과하지 못한 job이 하나라도 있는 경우
- 결과 맵 입력이 잘못된 경우

안내 코멘트를 남기거나 지우지 못한 경우는 실패로 처리하지 않습니다.
