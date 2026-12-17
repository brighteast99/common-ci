---
id: "004"
change: ./change.md
status: approved
---

# 004 도구 실행 환경 구현 계획

## 접근 방식

루트의 `mise.toml`이 도구 버전 목록이고, `scripts/run.sh`가 실행 헬퍼입니다. 실행 헬퍼는 자기 위치를 기준으로 `mise.toml`을 찾고, `mise config get`으로 요청받은 도구의 버전을 읽은 뒤 `mise --no-config exec <도구>@<버전> -- <명령>`으로 도구를 실행합니다. 버전을 명시하고 설정 파일을 읽지 않으므로, 소비 레포와 사용자 전역의 mise 설정은 결과에 영향을 주지 않습니다. 버전 문자열은 회사 버전처럼 grep으로 꺼내지 않고 mise의 TOML 파서로 읽습니다.

공개 액션 `actions/setup-mise`는 이 레포가 고정한 mise 버전을 `jdx/mise-action`으로 설치합니다. 도구 설치, 캐시, 설정 파일의 환경 변수 적용은 모두 끕니다. 같은 job에서 다시 호출되어 같은 버전의 mise가 이미 PATH에 있으면 설치 step을 건너뜁니다.

이 레포의 CI는 실행 헬퍼의 단위 테스트를 `actions/setup-mise`로 mise를 준비한 job에서 실행합니다. 따라서 이 job 하나가 헬퍼의 동작과 준비 액션의 동작을 함께 검증합니다. 도구 버전 목록에는 이번 변경에서 도구를 넣지 않으므로, 테스트는 픽스처 디렉터리에 헬퍼를 복사하고 테스트용 `mise.toml`을 두어 실행합니다.

## 설계 항목

### D-1: 도구 버전 목록 (NFR-1, NFR-2)

- 루트에 `mise.toml`을 두고 `[tools]` 테이블만 씁니다. 이번 변경에서는 항목을 넣지 않습니다.
- 파일 머리 주석에 다음 규칙을 적습니다.
  - 키는 `"aqua:<owner>/<repo>"` 형식으로 씁니다. aqua 레지스트리에 없는 도구만 다른 백엔드로 쓰고, 바로 윗줄 주석에 그 이유를 적습니다.
  - 값은 버전 문자열 하나로 씁니다. 테이블이나 배열 형식은 실행 헬퍼가 읽지 않습니다.

### D-2: 실행 헬퍼의 호출 형식 (FR-1, FR-3, NFR-3)

- 호출 형식은 `scripts/run.sh <도구 키>[,<도구 키>...] <명령> [인자...]`입니다(Q-3). 도구 키는 `mise.toml`의 키(예: `aqua:jqlang/jq`)이고, 명령은 그 도구가 제공하는 실행 파일 이름입니다. 키와 실행 파일 이름이 다를 수 있어서 둘을 따로 받습니다.
- 첫 인자를 쉼표로 나누어 키 목록을 만듭니다. 명령은 그 도구들이 모두 PATH에 올라간 상태로 실행됩니다.
- 인자는 `"$@"`로 그대로 넘기고 `eval`이나 문자열 결합을 쓰지 않습니다(NFR-3).

### D-3: 버전 조회와 격리 실행 (FR-1, FR-2, FR-3, FR-5, FR-6)

1. `command -v mise`로 mise를 찾지 못하면, 설치 안내(`https://mise.jdx.dev/getting-started.html`)를 표준 오류에 쓰고 종료 코드 1로 끝냅니다(FR-4).
2. `mise.toml`의 경로는 `$(dirname "${BASH_SOURCE[0]}")/../mise.toml`로 정합니다.
3. 키마다 `mise --no-config config get --file <mise.toml> 'tools."<키>"'`로 버전을 읽습니다. 키에 `:`와 `/`가 들어가므로 TOML 규칙대로 큰따옴표로 감쌉니다. 조회가 실패하거나 값이 비어 있으면 "mise.toml에 '<키>'가 없음"을 표준 오류에 쓰고 종료 코드 1로 끝냅니다(FR-3). 이 시점까지 `mise exec`를 호출하지 않으므로 도구를 내려받지 않습니다.
4. 모든 키의 버전을 읽은 뒤 `exec mise --no-config exec "<키1>@<버전1>" "<키2>@<버전2>" ... -- "$@"`로 실행합니다. `exec`로 프로세스를 교체하므로 도구의 종료 코드가 그대로 돌아갑니다(FR-5). `--no-config`는 작업 디렉터리, 상위 디렉터리, 사용자 전역의 설정 파일을 모두 읽지 않습니다(FR-2).
5. 설치 진행 로그는 mise가 표준 오류로 씁니다. 헬퍼는 표준 출력을 따로 가공하지 않습니다(FR-6). 이 동작은 문서에서 확인하지 못했으므로 AC-6 테스트로 확인합니다.

### D-4: 준비 액션 (FR-7, FR-8, FR-9, FR-10)

- `actions/setup-mise/action.yml`에 입력과 출력을 두지 않습니다(clarify 결과).
- mise 버전은 action.yml의 step `env`에 `MISE_VERSION`으로 고정합니다(FR-9). 처음 값은 `2026.12.10`입니다.
- step 1(셸): `mise --version`의 첫 단어가 고정 버전과 같으면 `installed=true`를 출력합니다.
- step 2: `installed`가 `true`가 아닐 때만 `jdx/mise-action@409a78585f16b1cb5a75497118d8054c35839b01 # v5.6.2`를 다음 입력으로 실행합니다.
  - `version`: 고정 버전
  - `install: "false"`: 호출 레포의 도구를 설치하지 않습니다(FR-10).
  - `cache: "false"`: 실행 사이에 재사용하지 않습니다(clarify C-2).
  - `env: "false"`: 호출 레포의 mise 설정에 있는 환경 변수를 이후 step에 내보내지 않습니다.
  - 나머지는 기본값입니다. mise 바이너리는 mise-action이 서명된 체크섬으로 검증합니다.
- 같은 job에서 두 번째로 호출되면 step 2를 건너뛰므로 mise를 다시 내려받지 않습니다(FR-8).

### D-5: 매뉴얼과 카탈로그

- `actions/setup-mise/README.md`에 사용 예시, 설치되는 mise 버전, 호출 레포의 도구는 설치하지 않는다는 점, 이후 step에서 `mise exec`나 각 레포의 헬퍼로 도구를 실행하는 방법을 적습니다.
- 루트 `README.md`의 카탈로그에 setup-mise를 추가합니다.
- AGENTS.md의 "도구 실행 헬퍼" 행에 호출 형식을 맞춰 적습니다.

### D-6: 테스트와 CI (모든 AC)

- `tests/tool-runtime/run.sh`가 임시 디렉터리에 `scripts/run.sh`를 복사하고, 그 옆에 픽스처 `mise.toml`(`"aqua:jqlang/jq" = "1.8.1"`, `"aqua:mikefarah/yq" = "4.55.1"`)을 둔 뒤 AC를 하나씩 확인합니다. 실패한 AC의 이름을 출력하고 0이 아닌 코드로 끝냅니다.
- `internal-test-actions.yml`에 `tool-runtime` 대상을 추가합니다. 변경 판정 경로는 `actions/setup-mise/`, `scripts/run.sh`, `mise.toml`, `tests/tool-runtime/`입니다. job은 `$/actions/setup-mise`를 두 번 호출한 뒤 테스트 스크립트를 실행합니다.
- 도구 버전 목록의 규칙(AC-10)은 테스트 스크립트가 루트 `mise.toml`을 검사합니다.

## 기술 선택과 이유

| 결정 | 선택 | 기각한 대안 | 이유 |
| --- | --- | --- | --- |
| 버전 조회 | `mise config get --file` | 회사 버전의 grep, `-C <레포 루트>`로 실행 위치를 바꾸는 방식 | grep은 같은 줄의 주석이나 테이블 형식에서 버전을 잘못 읽습니다. 실행 위치를 바꾸면 사용자 전역 설정을 함께 읽어서 FR-2를 지키려면 환경 변수를 여러 개 더 조정해야 합니다. |
| 테스트 도구 | jq(aqua) | 실제로 옮길 도구(shellcheck 등) | 개별 도구 선정은 lint 변경의 범위입니다. jq는 작고, 버전 출력, 임의 종료 코드(`halt_error`), 인자 원문 출력을 모두 지원해 AC 판정에 맞습니다. |
| 준비 액션의 mise 설치 | `jdx/mise-action` | 설치 스크립트를 curl로 직접 실행 | 바이너리 체크섬 검증과 PATH 설정을 유지 관리되는 액션에 맡깁니다. Dependabot이 `/actions/*`의 SHA를 갱신합니다. |
| 중복 호출 처리 | 같은 버전이 있으면 설치 step 생략 | 매번 mise-action 실행 | 캐시가 없으므로 매번 실행하면 job마다 mise를 다시 내려받습니다. |

## 플랫폼별 차이

| 항목 | Linux, macOS | Windows Git Bash |
| --- | --- | --- |
| mise 실행 파일 | `mise` | `mise.exe` (Git Bash에서 `mise`로 호출) |
| `mise.toml` 경로 | 그대로 전달 | MSYS 경로(`/d/...`)를 mise.exe가 이해하지 못할 수 있어, `cygpath`가 있으면 `cygpath -m`으로 바꿔 전달 |
| 준비 액션 | Linux 러너만 지원 | 해당 없음 |

## 검증 방법

| AC | 방법 |
| --- | --- |
| AC-1 | 픽스처로 `run.sh aqua:jqlang/jq jq --version`의 출력이 `jq-1.8.1`인지 확인합니다. 키 두 개(`aqua:jqlang/jq,aqua:mikefarah/yq`)로 `jq --version`과 `yq --version`을 각각 실행해 두 버전이 모두 맞는지도 확인합니다. |
| AC-2 | 작업 디렉터리에 `[tools] jq = "1.7.1"`을 둔 `mise.toml`을 만들고 그 디렉터리에서 AC-1을 반복합니다. |
| AC-3 | `run.sh aqua:no/such-tool x`와 `run.sh aqua:jqlang/jq,aqua:no/such-tool jq`의 종료 코드가 0이 아니고 표준 오류에 키가 들어 있는지, mise 설치 디렉터리에 새 항목이 생기지 않았는지 확인합니다. |
| AC-4 | PATH를 `/usr/bin:/bin`으로 줄여 mise를 찾을 수 없게 한 뒤 실행하고, 종료 코드와 안내 문구를 확인합니다. |
| AC-5 | `jq -n 'halt_error(7)'`을 실행하여 헬퍼의 종료 코드가 7인지 확인합니다. |
| AC-6 | jq를 설치하지 않은 상태에서 `run.sh ... jq -n '"ok"'`의 표준 출력만 저장하고, 내용이 `"ok"` 한 줄인지 확인합니다. CI의 첫 실행에서는 항상 설치되지 않은 상태입니다. |
| AC-7 | CI job이 준비 액션을 호출한 뒤 테스트 스크립트를 실행하므로, 테스트 job의 성공으로 판정합니다. |
| AC-8 | 같은 job에서 준비 액션을 두 번 호출한 뒤 테스트를 실행합니다. |
| AC-9 | `jq -n --arg x '$(touch pwned); `touch pwned2`' '$x'`의 출력이 인자 원문과 같고, `pwned`와 `pwned2` 파일이 생기지 않았는지 확인합니다. |
| AC-10 | 테스트 스크립트가 루트 `mise.toml`의 `[tools]` 키를 읽어, `aqua:`로 시작하지 않는 키마다 바로 윗줄이 주석인지 확인합니다. |
| AC-11 | CI job에서 준비 액션 뒤에 `mise --version`의 첫 단어를 action.yml의 고정 버전과 비교합니다. |
| AC-12 | CI job에서 준비 액션 전에 작업 디렉터리에 `[tools] "aqua:jqlang/jq" = "1.7.1"`을 둔 `mise.toml`을 만들고, 준비 액션 뒤에 `mise --no-config ls --installed`에 jq 1.7.1이 없는지 확인합니다. |
| AC-13 | 수동 확인: Windows의 Git Bash에 mise를 설치하고 `tests/tool-runtime/run.sh`에서 AC-1, AC-3, AC-5를 실행합니다. 결과를 tasks.md의 검수 기록에 남깁니다. |

## 위험 요소

- **`--no-config`와 `config get --file`의 조합 (미확인)**: `--no-config`가 `--file`로 지정한 파일까지 막을 수 있습니다. 첫 테스트 실행에서 AC-1이 실패하면 알 수 있습니다. 그 경우 `--no-config` 없이 `config get --file`만 실행합니다. 이 명령은 지정한 파일만 읽으므로 격리에는 영향이 없습니다.
- **설치 로그의 출력 위치 (미확인)**: mise가 설치 진행 로그를 표준 출력에 쓰면 AC-6이 실패합니다. 그 경우 `exec` 전에 `mise --no-config install <키>@<버전> >&2`로 먼저 설치합니다.
- **`env: false`일 때의 mise-action 동작 (미확인)**: PATH 내보내기만으로 이후 step에서 `mise`를 찾을 수 있는지 문서로 확인하지 못했습니다. AC-7이 실패하면 알 수 있고, 그 경우 `env`를 기본값으로 되돌리고 `working_directory`를 빈 임시 디렉터리로 지정합니다.
- **GitHub API 호출 한도**: aqua 도구를 받을 때 mise가 GitHub API를 호출할 수 있는데, mise-action은 토큰을 이후 step에 남기지 않습니다. 인증 없는 호출은 시간당 60회로 제한되어 실행이 몰리면 내려받기가 실패할 수 있습니다. 테스트 job은 `GITHUB_TOKEN`을 step 환경 변수로 넘기고, 매뉴얼에 같은 방법을 안내합니다.
- **Windows 경로 변환 (미확인)**: mise.exe가 MSYS 경로를 이해하는지 확인하지 못했습니다. AC-13의 수동 확인에서 드러나며, 그 결과에 따라 `cygpath` 변환을 유지하거나 뺍니다.
- **mise 버전 갱신**: action.yml의 `MISE_VERSION`은 Dependabot이 갱신하지 않으므로 손으로 올려야 합니다. 매뉴얼이 아닌 action.yml 주석에 갱신 위치를 적습니다.
