---
id: "005"
change: ./change.md
status: approved
---

# 005 워크플로 보안 검사 구현 계획

## 접근 방식

공개 composite action `actions/security-scan`을 추가합니다. 액션은 `$/actions/setup-mise`로 mise를 준비한 뒤, 검사 스크립트 `scripts/security-scan/scan.sh`로 zizmor(설정 분석)와 poutine(공급망 분석)을 실행합니다. 두 도구의 버전은 `mise.toml`에 고정하고 `scripts/run.sh`로 실행합니다. 검사 설정은 `defaults/`의 기본 설정만 `--config`로 넘기므로, 호출 레포의 설정 파일은 읽지 않습니다.

검사 스크립트는 두 도구를 서로 독립적으로 실행하고 SARIF 파일을 `$RUNNER_TEMP` 아래에 씁니다. 액션은 성공한 도구의 SARIF만 `github/codeql-action/upload-sarif`로 업로드합니다. job 토큰에 code scanning 쓰기 권한이 없는 실행(포크 PR, Dependabot PR)에서는 업로드 대신 `actions/github-script`로 SARIF의 발견 항목을 warning annotation으로 표시합니다. 마지막 step은 오류로 끝난 도구가 있으면 error annotation을 남기고 실행을 실패시킵니다.

## 설계 항목

### D-1: 도구 버전 (NFR-1)

- `mise.toml`에 다음 두 항목을 추가합니다.
  - `"aqua:zizmorcore/zizmor" = "1.33.1"`: aqua 레지스트리가 GitHub artifact attestation 검증을 지정한 도구입니다.
  - `"github:boostsecurityio/poutine" = "1.1.7"`: poutine은 aqua 레지스트리에 없으므로 mise의 `github` 백엔드를 씁니다. 이 백엔드는 GitHub가 보고하는 자산 digest나 릴리스의 체크섬 파일로 내려받은 파일을 검증합니다. poutine 릴리스의 cosign 서명은 검증하지 않습니다. 이 이유를 바로 윗줄 주석에 적습니다(AGENTS.md 규칙).

### D-2: 기본 설정 (FR-4, FR-5)

- `defaults/.zizmor.yml`: `unpinned-uses` 규칙의 정책을 `actions/*`, `github/*`, `brighteast99/*`는 `ref-pin`, 그 밖(`"*"`)은 `hash-pin`으로 둡니다. AGENTS.md의 참조 고정 정책과 같은 기준입니다. 그 밖의 규칙은 기본값입니다.
- `defaults/.poutine.yml`: 다음 두 규칙을 건너뜁니다.
  - `github_action_from_unverified_creator_used`에서 `pkg:githubactions/brighteast99/common-ci`: 자체 레포의 액션입니다.
  - `unpinnable_action`: zizmor의 `unpinned-uses`가 같은 대상을 더 세밀한 정책으로 검사합니다.
- 두 도구 모두 `--config <기본 설정 경로>`로 실행합니다. zizmor는 `--config`를 지정하면 그 파일 하나만 쓰고, poutine은 `--config`가 없을 때만 작업 디렉터리의 `.poutine.yml`과 `.github/poutine.yml`을 찾습니다. 따라서 호출 레포의 설정 파일은 읽지 않습니다(FR-4).

### D-3: 검사 스크립트 (FR-1, FR-2, FR-6, FR-8, FR-9, NFR-3)

- 호출 형식: `scripts/security-scan/scan.sh <출력 디렉터리>`. 작업 디렉터리를 검사 대상으로 삼고, 출력 디렉터리에 `zizmor.sarif`, `poutine.sarif`를 씁니다.
- 먼저 두 도구의 버전(`zizmor --version`, `poutine version`)을 출력합니다(AC-10).
- zizmor: `run.sh aqua:zizmorcore/zizmor zizmor --format sarif --config <기본 설정> .`. 설정 분석의 인라인 예외 주석(`# zizmor: ignore[<규칙>]`)은 zizmor가 기본으로 처리합니다(FR-6). SARIF 모드의 zizmor는 발견 항목이 있어도 0으로 끝나고, 오류일 때만 0이 아닌 코드로 끝납니다(FR-7).
- 온라인 검사: 액션이 job 토큰을 `GH_TOKEN` 환경 변수로 넘기면 zizmor가 온라인 모드로 실행되어 impostor-commit, known-vulnerable-actions, ref-confusion, stale-action-refs를 수행합니다(FR-8). 토큰은 셸 인자가 아니라 환경 변수로만 전달합니다.
- poutine: `run.sh github:boostsecurityio/poutine poutine analyze_local . --format sarif --quiet --disable-version-check --config <기본 설정>`.
- 각 도구의 종료 코드를 따로 기록합니다. 한 도구가 실패해도 다른 도구를 실행합니다. 실패한 도구의 SARIF 파일은 지워서 업로드 대상에서 빠지게 합니다(FR-9). 실패한 도구 이름은 쉼표로 이어 `$GITHUB_OUTPUT`의 `failed`에 씁니다. 스크립트 자체는 0으로 끝나서, 다음 업로드 step이 실행되게 합니다.
- 파일 이름이나 내용은 도구가 직접 읽고, 스크립트는 그것을 셸 코드로 다루지 않습니다. 인자는 모두 따옴표로 감쌉니다(NFR-3).

### D-4: 액션 구성 (FR-3, FR-7, FR-9, FR-10, NFR-2)

`actions/security-scan/action.yml`은 입력과 출력이 없습니다. step 순서는 다음과 같습니다.

1. `$/actions/setup-mise`
2. 업로드 가능 여부 판정: `github.event_name == 'pull_request'`이고 `github.event.pull_request.head.repo.full_name != github.repository`(포크 PR)이거나, `github.actor == 'dependabot[bot]'`이면 `upload=false`, 그 밖에는 `upload=true`를 출력합니다. 표현식 값은 `env`로 받아 셸에서 비교합니다.
3. 검사 스크립트 실행. `GH_TOKEN: ${{ github.token }}`과 출력 디렉터리 `$RUNNER_TEMP/security-scan`을 넘깁니다. 액션 경로는 `GITHUB_ACTION_PATH` 기준의 상대 경로로 찾습니다.
4. `upload == 'true'`이고 `zizmor.sarif`가 있으면 `github/codeql-action/upload-sarif@v4`로 `category: zizmor` 업로드
5. 같은 조건으로 `poutine.sarif`를 `category: poutine`으로 업로드. 범주가 다르므로 한쪽 업로드가 다른 쪽 분석을 대체하지 않습니다(FR-3).
6. `upload == 'false'`이면 `actions/github-script@v9`로 `annotate.js`를 실행합니다. 출력 디렉터리의 SARIF 파일마다 결과를 `core.warning`(파일, 시작 줄, 끝 줄, 제목 `<도구>: <규칙 ID>`)으로 표시하고, 업로드를 건너뛴 이유를 `core.notice`로 남깁니다(FR-10).
7. `failed`가 비어 있지 않으면 도구마다 `::error::` annotation을 남기고 `exit 1`로 끝냅니다(FR-9). 비어 있으면 발견 항목과 관계없이 성공합니다(FR-7).

- `annotate.js`는 SARIF를 읽어 annotation 목록을 만드는 순수 함수와, 그 목록을 `core`로 출력하는 부분으로 나눕니다. 순수 함수는 node 내장 테스트로 확인합니다.
- 필요한 권한은 `security-events: write`이고, private 레포에서는 upload-sarif가 요구하는 `actions: read`도 필요합니다. 매뉴얼에 적습니다.

### D-5: 매뉴얼과 카탈로그

- `actions/security-scan/README.md`: 사용 예시, 권한, 두 검사의 내용과 SARIF 범주, 예외 주석(zizmor만 가능, poutine은 불가), 기본 설정의 참조 고정 정책, 발견 항목이 있어도 성공한다는 점과 ruleset의 code scanning 규칙으로 merge를 막는 방법, 업로드 권한이 없는 실행의 동작, 지원 환경을 적습니다.
- 루트 `README.md` 카탈로그에 security-scan을 추가합니다.

### D-6: 테스트와 CI (모든 AC)

- 픽스처는 `tests/security-scan/fixtures/`에 두되, 파일 이름을 `action.yml`이나 `.github/workflows/` 경로로 두지 않습니다. 나중에 이 레포 자체를 검사할 때 픽스처의 의도된 취약점이 발견 항목으로 잡히지 않게 하기 위해서입니다. 테스트 스크립트가 임시 디렉터리에 git 저장소를 만들고 픽스처를 제 위치(`.github/workflows/`, `actions/<이름>/action.yml`, `.github/dependabot.yml`)로 복사한 뒤 검사합니다.
- `tests/security-scan/run.sh`: 시나리오마다 임시 저장소를 만들어 `scan.sh`를 실행하고, `node`로 SARIF의 규칙 ID와 파일 위치를 확인합니다. `annotate.js`의 단위 테스트도 실행합니다.
- `internal-test-actions.yml`에 `security-scan` 대상을 추가합니다. 변경 판정 경로는 `actions/security-scan/`, `scripts/security-scan/`, `defaults/.zizmor.yml`, `defaults/.poutine.yml`, `tests/security-scan/`, `mise.toml`입니다. job은 setup-mise와 setup-node를 거쳐 테스트 스크립트를 실행하고, `GITHUB_TOKEN`을 넘깁니다. 이 job은 업로드를 하지 않으므로, 이 레포의 code scanning에 픽스처 결과가 올라가지 않습니다.
- 업로드와 annotation 동작(AC-2, AC-11)은 별도의 검증용 저장소에서 확인합니다.

## 기술 선택과 이유

| 결정 | 선택 | 기각한 대안 | 이유 |
| --- | --- | --- | --- |
| poutine 백엔드 | mise `github` 백엔드 | poutine을 빼고 zizmor만 사용, aqua 레지스트리에 poutine을 먼저 등록 | poutine은 신뢰할 수 없는 체크아웃 코드 실행(untrusted_checkout_exec)처럼 zizmor와 겹치지 않는 검사를 합니다. 레지스트리 등록은 외부 레포의 리뷰를 기다려야 해서 이관 일정이 묶입니다. |
| 업로드 가능 여부 판정 | 이벤트 정보로 미리 판정 | 업로드를 시도하고 실패하면 annotation으로 전환 | 실패 후 전환은 권한 설정 누락이나 code scanning 비활성화 같은 호출 레포의 설정 오류까지 가려서, 결과가 조용히 사라집니다. |
| annotation 변환 | `actions/github-script` + `annotate.js` | zizmor의 `--format github`, jq로 변환 | poutine에는 GitHub annotation 출력 형식이 없습니다. 두 도구를 같은 방식으로 처리하고, jq를 도구 버전 목록에 추가하지 않아도 됩니다. pr-comment와 같은 구성입니다. |
| 검사 로직 위치 | `scripts/security-scan/scan.sh` | action.yml의 run step에 직접 작성 | 업로드 없이 CI에서 검사 동작을 테스트할 수 있고, 나중에 이 레포의 정기 검사 워크플로가 같은 스크립트를 쓸 수 있습니다. |
| SARIF 출력 위치 | `$RUNNER_TEMP/security-scan` | 작업 디렉터리(회사 방식) | 호출 레포의 체크아웃에 파일을 남기지 않아, 이후 step이 실수로 커밋하거나 검사 대상에 섞이지 않습니다. |

## 검증 방법

| AC | 방법 |
| --- | --- |
| AC-1 | 테스트 스크립트: 템플릿 인젝션 워크플로, 태그로 참조한 서드파티 액션을 쓰는 composite action, cooldown이 없는 Dependabot 설정을 둔 저장소를 검사하고, `zizmor.sarif`에 세 파일의 결과가, `poutine.sarif`에 인젝션 결과가 있는지 확인합니다. |
| AC-2 | 검증용 저장소의 PR에서 액션을 실행하고, code scanning API(`/code-scanning/analyses`)에 `zizmor`와 `poutine` 범주의 분석이 각각 생겼는지 확인합니다. |
| AC-3 | 테스트 스크립트: AC-1 저장소에 `template-injection`을 끄는 `zizmor.yml`과 `.github/zizmor.yml`을 두고 다시 검사하여 결과가 남는지 확인합니다. |
| AC-4 | 테스트 스크립트: 네 가지 허용 참조와 태그로 참조한 서드파티 액션을 둔 워크플로를 검사하고, `unpinned-uses` 결과가 서드파티 태그 참조 줄에만 있는지 확인합니다. |
| AC-5 | 테스트 스크립트: AC-1의 인젝션 줄에 `# zizmor: ignore[template-injection]`을 단 저장소를 검사하고, 그 줄의 결과가 없는지 확인합니다. |
| AC-6 | 테스트 스크립트에서 AC-1 검사의 `failed`가 비어 있는지 확인하고, 검증용 저장소의 실행이 성공하는지 확인합니다. |
| AC-7 | 테스트 스크립트: 서드파티 액션을 존재하지 않는 커밋 SHA로 참조한 워크플로를 토큰과 함께 검사하고, `impostor-commit` 결과가 있는지 확인합니다. CI job은 `GITHUB_TOKEN`을 넘깁니다. |
| AC-8 | 테스트 스크립트: `.gitignore`에 넣은 읽기 권한 없는 디렉터리를 둔 저장소를 검사하여 poutine만 오류로 끝나게 하고, `failed`가 `poutine`이고 `zizmor.sarif`는 있으며 `poutine.sarif`는 없는지 확인합니다. error annotation과 실행 실패는 검증용 저장소에서 같은 상태를 만들어 확인합니다. |
| AC-9 | 테스트 스크립트: `$(touch <파일>)`이 들어간 파일 이름의 워크플로와 `${{ github.token }}` 문자열이 들어간 내용으로 검사하고, 해당 파일이 생기지 않았는지, `failed`가 비어 있는지 확인합니다. |
| AC-10 | CI job의 로그에서 두 도구의 버전 출력이 `mise.toml`의 값과 같은지 테스트 스크립트가 비교합니다. |
| AC-11 | 검증용 저장소에서 Dependabot이 연 PR로 액션을 실행하고, 실행 성공, 새 code scanning 분석 없음, warning과 notice annotation 표시를 확인합니다. |

## 위험 요소

- **poutine의 `$/` 참조 처리 (미확인)**: poutine이 `$/actions/...` 형식을 알지 못해 오류를 내거나 잘못된 발견 항목을 보고할 수 있습니다. 이 레포의 액션은 `$/`를 쓰지만 소비 레포는 거의 쓰지 않습니다. 테스트 픽스처에 `$/` 참조를 넣어 확인하고, 문제가 있으면 poutine 이슈를 확인한 뒤 대응을 제안합니다.
- **mise github 백엔드의 자산 선택 (미확인)**: poutine 릴리스에는 아키텍처별 tar.gz와 체크섬, 서명 번들이 함께 있습니다. mise가 Linux x86_64 자산을 자동으로 고르지 못하면 첫 CI 실행에서 설치가 실패합니다. 그 경우 `mise.toml`의 값을 테이블 형식으로 바꿔야 하는데 실행 헬퍼가 테이블을 지원하지 않으므로, 그때 plan 수정을 제안합니다.
- **poutine의 오류 유도 방법**: poutine 소스(v1.1.7)를 확인한 결과, git 저장소가 아니거나 origin 주소가 이상해도 오류 없이 진행하고, 파일 순회(`filepath.Walk`) 중 읽기 오류가 나면 중단합니다. zizmor는 `.gitignore`에 있는 경로를 순회하지 않습니다. AC-8 테스트는 이 차이로 poutine만 오류로 끝나게 합니다. 첫 CI에서 origin 주소 방식은 poutine을 실패시키지 못해 이 방식으로 바꿨습니다.
- **annotation 표시 한도**: GitHub는 step 하나에 warning annotation을 10개까지만 표시합니다. 발견 항목이 많은 포크 PR에서는 일부만 보입니다. notice에 전체 발견 항목 수를 함께 적어 숨겨진 항목이 있다는 사실을 알립니다.
- **온라인 검사의 API 의존**: GitHub API 장애나 호출 한도 초과로 zizmor가 실패하면 FR-9에 따라 실행이 실패합니다. job 토큰의 한도는 저장소당 시간당 1,000회로, 한 번의 실행이 쓰는 양보다 충분히 큽니다.
- **Dependabot PR 판정**: 사람이 Dependabot PR의 실행을 다시 실행하면 `github.actor`가 그 사람으로 바뀔 수 있습니다. 이때 토큰이 여전히 읽기 전용이면 업로드가 권한 오류로 실패합니다. AC-11 검증 때 재실행도 함께 확인하고, 문제가 있으면 `github.event.pull_request.user.login`을 함께 보는 판정으로 바꿉니다.
