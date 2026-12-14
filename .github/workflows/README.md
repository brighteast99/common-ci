# Reusable workflows

이 디렉터리의 reusable workflow는 호출 저장소의 워크플로에서 job 단위로 호출합니다.

| 이름 | 설명 |
| ---- | ---- |
| [move-tags](#move-tags) | GitHub Release를 발행하면 이동 태그 `vX.Y`와 `vX`를 갱신합니다. |

## move-tags

호출 저장소에서 안정 GitHub Release를 발행하면, 그 Release와 같은 범위의 이동 태그 `vX.Y`와 `vX`를 생성하거나 갱신합니다. 릴리스와 고정 태그 `vX.Y.Z`는 직접 만들어야 합니다.

### 사용 예시

```yaml
name: Release

on:
  release:
    types: [released]

permissions: {}

jobs:
  move-tags:
    uses: brighteast99/common-ci/.github/workflows/move-tags.yml@v1
    with:
      app-client-id: ${{ vars.RELEASE_APP_CLIENT_ID }}
    secrets:
      app-private-key: ${{ secrets.RELEASE_APP_PRIVATE_KEY }}
```

태그는 전달한 App의 토큰으로만 쓰므로, 호출 워크플로의 `GITHUB_TOKEN`에는 권한을 주지 않아도 됩니다.

### 입력

| 이름 | 필수 | 기본값 | 설명 |
| ---- | ---- | ------ | ---- |
| `app-client-id` | 아니요 | `""` | 이동 태그를 쓰는 전용 GitHub App의 Client ID입니다. 안정 Release 발행 이벤트에서 값이 없으면 실행이 실패합니다. |

### 시크릿

| 이름 | 필수 | 설명 |
| ---- | ---- | ---- |
| `app-private-key` | 아니요 | 이동 태그를 쓰는 전용 GitHub App의 개인 키(PEM)입니다. 안정 Release 발행 이벤트에서 값이 없으면 실행이 실패합니다. |

두 값은 안정 Release 발행 이벤트에서 태그를 갱신할 때만 확인합니다. 다른 이벤트로 호출하거나 갱신을 건너뛰는 Release에서는 값이 없어도 실패하지 않습니다.

### 동작

- **처리하는 이벤트:** Release가 안정 릴리스로 발행될 때 발생하는 `release` 이벤트의 `released` 작업만 처리합니다. 이 이벤트는 안정 Release를 바로 발행할 때, 초안을 안정 Release로 발행할 때, 사전 릴리스를 안정 릴리스로 전환할 때 발생합니다. 고정 태그 push, Release 초안 저장, 사전 릴리스 발행으로는 실행되지 않습니다.
- **다른 이벤트로 호출한 경우:** 수동 실행이나 `published` 작업처럼 다른 이벤트로 호출하면 warning annotation을 남기고, 태그를 바꾸지 않은 채 성공으로 끝납니다. `published`는 사전 릴리스를 안정 릴리스로 전환할 때 발생하지 않으므로, 호출 워크플로의 트리거는 `types: [released]`로 지정합니다.
- **건너뛰는 Release:** 사전 릴리스, 그리고 태그가 `vX.Y.Z` 형식이 아닌 Release는 notice annotation만 남기고 태그를 바꾸지 않습니다. 각 자리의 숫자는 앞자리에 0을 붙이지 않아야 합니다. 예를 들어 `v1.02.0`은 형식에 맞지 않습니다.
- **대상 커밋:** `vX.Y`는 같은 major와 minor에서, `vX`는 같은 major에서 SemVer로 가장 높은 안정 Release의 커밋을 가리킵니다. 발행된 Release 중 초안과 사전 릴리스가 아니고 태그가 `vX.Y.Z` 형식인 Release만 비교합니다. Release를 발행하지 않은 태그는 비교하지 않습니다.
  - 예를 들어 `v1.3.0`을 발행한 뒤 `v1.2.1`을 발행하면, `v1.2`만 `v1.2.1`의 커밋으로 이동하고 `v1`은 `v1.3.0`의 커밋에 남습니다.
  - 고정 태그가 주석 태그(annotated tag)이면 태그 객체가 가리키는 커밋을 사용합니다.
- **변경하지 않는 태그:** 이동 태그가 이미 대상 커밋을 가리키면 그대로 둡니다. 고정 태그 `vX.Y.Z`는 읽기만 하고 바꾸지 않습니다.
- **동시 실행:** 같은 저장소의 갱신 job은 한 번에 하나씩 실행되고, 나머지는 취소되지 않고 대기합니다. 대상 커밋은 job이 실행되는 시점의 Release 목록으로 계산하므로, 처리 순서가 발행 순서와 달라도 결과는 같습니다. GitHub은 한 concurrency 그룹에 최대 100개까지 대기시키고, 그보다 많은 실행은 취소합니다.
- **실행되는 워크플로 파일:** GitHub은 Release 이벤트에서 Release 태그가 가리키는 커밋의 워크플로 파일을 실행합니다. 따라서 고정 태그를 붙이는 커밋에 위 호출 워크플로가 들어 있어야 합니다.

### 준비

1. GitHub App을 만듭니다. Repository permissions에서 **Contents**를 **Read and write**로 지정합니다. 다른 권한은 필요하지 않고, webhook을 사용하지 않으므로 **Active**를 해제해도 됩니다.
2. App을 호출 저장소에 설치합니다. 설치 범위는 필요한 저장소만 선택하는 것을 권장합니다. 워크플로가 발급하는 토큰은 설치 범위와 상관없이 호출 저장소 한 곳과 Contents 쓰기 권한으로 한정됩니다.
3. 호출 저장소의 Settings > Secrets and variables > Actions에 두 값을 등록합니다.
   - Variables: App의 Client ID. 위 예시에서는 `RELEASE_APP_CLIENT_ID`입니다.
   - Secrets: App에서 발급한 개인 키 파일의 전체 내용. 위 예시에서는 `RELEASE_APP_PRIVATE_KEY`입니다.
4. 사용 예시처럼 릴리스 워크플로를 추가하고, 그 워크플로가 들어간 커밋에 고정 태그를 붙여 Release를 발행합니다.

### 권장 ruleset

- 이동 태그를 ruleset으로 보호하는 경우에는 전용 App을 그 ruleset의 bypass 목록에 추가합니다. 워크플로는 범위의 첫 Release에서 이동 태그를 생성하고, 이후에는 기존 태그를 강제로 다른 커밋으로 옮깁니다. 따라서 태그의 생성, 갱신, 강제 push를 제한하는 규칙에서 App이 제외되어 있어야 합니다.
- `main` 브랜치와 고정 태그 `vX.Y.Z`를 보호하는 ruleset에는 App을 bypass 목록에 추가하지 않습니다. 이 워크플로는 이동 태그만 쓰므로 그 권한이 필요하지 않습니다.

### 실패했을 때

- **자격 증명이 없는 경우:** error annotation에 전달되지 않은 입력이나 시크릿의 이름이 표시됩니다. 값을 등록한 뒤 실행을 다시 실행합니다.
- **태그를 쓰지 못한 경우:** 실패한 태그마다 error annotation에 태그 이름, 실패한 작업(조회, 생성, 갱신 등), HTTP 상태 코드, 원인이 표시됩니다. 두 태그 중 하나만 실패했다면 성공한 태그는 새 커밋을 계속 가리킵니다. 기존 태그의 갱신이 거부되어도 같은 이름의 태그를 새로 만들려고 하지 않습니다.
- **다시 실행하는 방법:** App 설치나 ruleset bypass처럼 원인이 된 설정을 고친 뒤, 실패한 실행에서 **Re-run jobs**를 선택합니다. 다시 실행하면 그 시점에 발행된 Release를 기준으로 두 태그를 다시 확인하고, 갱신이 필요한 태그만 처리합니다. 그 사이에 Release 목록이 바뀌지 않았다면, 오래된 실행을 다시 실행해도 이동 태그가 낮은 버전으로 돌아가지 않습니다.

### Release를 철회했을 때

이동 태그는 Release를 삭제하거나 사전 릴리스로 바꿔도 자동으로 되돌아가지 않습니다. 이동 태그를 되돌리려면 다음 순서로 진행합니다.

1. 철회할 Release를 삭제하거나 사전 릴리스로 바꿉니다. 고정 태그 `vX.Y.Z`는 남아 있어도 됩니다. 비교 대상은 발행된 안정 Release이므로, Release가 없는 태그는 대상 커밋을 계산할 때 제외됩니다.
2. 철회한 Release의 실행에서 **Re-run jobs**를 선택합니다. 그 시점의 Release 목록으로 다시 계산하므로, `vX`와 `vX.Y`가 남은 안정 Release 가운데 가장 높은 버전의 커밋으로 돌아갑니다.

- 철회한 Release가 그 minor의 유일한 안정 Release였다면, `vX.Y`가 가리킬 Release가 없으므로 태그를 그대로 두고 notice annotation만 남깁니다. 이 태그가 필요 없으면 직접 삭제합니다. 이동 태그를 ruleset으로 보호하고 있다면, ruleset을 잠시 비활성화한 뒤 삭제합니다.
- GitHub은 처음 실행한 지 30일이 지난 실행은 다시 실행할 수 없게 합니다. 이 경우에는 같은 major에 새 패치 Release를 발행하거나, 위와 같이 ruleset을 잠시 비활성화한 뒤 이동 태그를 직접 옮깁니다.
