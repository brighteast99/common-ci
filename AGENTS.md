# AGENTS.md

이 문서는 AI 에이전트가 이 저장소에서 작업할 때 따르는 지침입니다.

## 목적

`common-ci`는 도메인과 무관하게 재사용하는 GitHub Actions 공통 부품(composite action, reusable workflow, pre-commit hook)을 제공합니다. `terraform-ci` 같은 도메인별 CI 레포도 이 레포의 부품을 기반으로 동작합니다.

소비 레포가 어떤 방식으로 참조할지는 정할 수 없으므로, 릴리스에 포함된 모든 내용은 공개 계약으로 취급합니다. 입력과 출력, 동작, 경로를 호환되지 않게 바꾸는 작업은 breaking change이므로 major 버전을 올려야 합니다.

## 개발 방식

reusable workflow, composite action, pre-commit hook을 추가하거나 동작을 변경할 때는 `/sdd` 스킬을 기반으로 개발합니다. 문서 정리나 레포 설정처럼 부품의 동작이 바뀌지 않는 작업에는 사용하지 않습니다.

변경 브랜치는 로컬에서 main에 병합하지 않습니다. 브랜치를 push하고 PR을 만들어 GitHub에서 squash merge로 반영합니다.

개발 과정에서 정의하는 스펙은 `/sdd`의 규칙을 따릅니다. 각 `README.md`는 부품을 사용하는 소비자를 위한 매뉴얼이므로, 요구사항이나 수용 기준, 설계 결정을 적지 않습니다.

## 디렉터리 구성

| 부품 | 위치 | 매뉴얼 |
| --- | --- | --- |
| 공개 composite action (step 단위) | `actions/<name>/action.yml` | `actions/<name>/README.md` |
| 내부 composite action | `actions/internal/<name>/action.yml` | 작성하지 않습니다. |
| reusable workflow (job 단위) | `.github/workflows/<name>.yml` (`on: workflow_call`) | `.github/workflows/README.md`에 모든 워크플로의 매뉴얼을 모읍니다. |
| pre-commit hook | 루트의 `.pre-commit-hooks.yaml` | |

- **내부 composite action:** 외부에 공개할 목적이 아니라, 이 레포의 여러 reusable workflow에 반복되는 로직을 한곳에 모으기 위한 액션입니다. 이 레포의 워크플로와 액션은 내부 액션을 `$/`로 참조하므로, 항상 같은 커밋의 내부 액션을 실행합니다. 다만 외부 사용을 의도하지 않더라도 릴리스에 포함되어 소비 레포가 직접 참조할 수 있으므로, 공개 계약 원칙은 그대로 적용됩니다.
- **루트 `README.md`:** 레포 소개와 전체 카탈로그(부품 목록과 한 줄 소개)만 담습니다. 상세한 사용법은 위 표의 매뉴얼에 작성하고, 카탈로그에서 링크합니다. 부품을 추가하거나 삭제하면 카탈로그도 함께 갱신합니다.

### 이 레포 전용 CI

다음 파일은 이 레포를 검사하는 데만 사용합니다. 소비 레포에 제공하는 부품이 아니므로 카탈로그와 매뉴얼에 적지 않습니다.

| 파일 | 역할 |
| --- | --- |
| `.github/workflows/pr-gate.yml` | PR에서 lint, 보안 검사, 부품 테스트를 실행하고 `pr-gate` job 하나로 결과를 판정합니다. |
| `.github/workflows/internal-test-actions.yml` | `pr-gate.yml`이 호출하는 부품 테스트입니다. 바뀐 부품의 테스트만 실행합니다. |
| `.github/workflows/security-scan.yml` | main에 커밋이 반영될 때와 매주 한 번 보안 검사를 실행합니다. |
| `.pre-commit-config.yaml` | 이 레포를 수정할 때 사용하는 개발용 훅입니다. 작업 디렉터리의 `scripts/lint/`와 `scripts/secret-detection/`을 실행합니다. |
| `.github/actionlint.yaml` | 이 레포의 워크플로에 적용하는 actionlint 예외입니다. |
| `_typos.toml` | 이 레포에 적용하는 typos 예외입니다. 확인된 오탐만 추가하고, 예외마다 단어나 형식의 뜻을 주석으로 적습니다. |
| `tests/repo-ci/` | 바뀐 파일로 실행할 테스트를 정하는 `detect-changes.sh`와, 이 레포의 CI 설정을 확인하는 테스트입니다. |

- 부품을 추가하거나 부품이 사용하는 파일을 바꾸면 `tests/repo-ci/detect-changes.sh`의 경로 패턴과 `detect-changes.test.sh`도 함께 고칩니다. 패턴에서 빠진 파일만 바꾼 PR에서는 필요한 테스트를 건너뜁니다.
- `.pre-commit-hooks.yaml`과 `.pre-commit-config.yaml`의 훅 정의는 함께 고칩니다. 두 파일의 정의가 다르면 `tests/repo-ci/run.sh`가 실패합니다.

### 지원 파일

부품이 공통으로 사용하는 도구 버전과 스크립트, 설정, 테스트는 다음 위치에 둡니다.

| 파일 | 위치 | 역할 |
| --- | --- | --- |
| 도구 버전 고정 | 루트의 `mise.toml` | 부품이 실행하는 도구의 버전을 한곳에 정의합니다. 로컬 훅과 CI는 모두 이 파일에 정의된 버전을 사용합니다. 도구는 체크섬과 서명을 검증하는 aqua 백엔드(`aqua:<owner>/<repo>`)로 지정하고, aqua 레지스트리에 없는 도구만 다른 백엔드를 사용하되 그 이유를 주석으로 남깁니다. |
| 도구 실행 헬퍼 | `scripts/run.sh` | `mise.toml`에 고정한 버전으로 도구를 실행합니다. 호출 형식은 `scripts/run.sh <도구 키>[,<도구 키>...] <명령> [인자...]`이고, 도구 키는 `mise.toml`의 키입니다. `mise --no-config`로 실행하므로 소비 레포와 사용자 전역의 mise 설정은 읽지 않습니다. |
| 부품 스크립트 | `scripts/<name>/` | 액션과 훅이 함께 사용하는 로직, 그리고 도구 버전과 설정을 강제하는 훅 래퍼를 둡니다. pre-commit hook의 `entry`와 composite action이 이 스크립트를 실행합니다. |
| 기본 설정 | `defaults/` | 부품이 소비 레포의 설정 대신 적용하는 도구 설정 파일(예: yamllint, zizmor 설정)을 둡니다. |
| 테스트 | `tests/<name>/` | 부품의 동작을 검증하는 픽스처와 테스트 스크립트를 둡니다. 이 레포의 CI가 실행합니다. |

- 지원 파일은 소비자가 직접 호출하는 부품이 아니지만 릴리스에 포함되므로, 공개 계약 원칙이 그대로 적용됩니다.
- 부품은 도구를 mise로 실행합니다. 따라서 훅을 사용하는 개발자의 로컬 환경과 액션을 실행하는 러너에는 mise가 설치되어 있어야 합니다. 러너에는 `actions/setup-mise`로 mise를 설치합니다.

## 버전 정책

SemVer를 따르며, 릴리스마다 고정 태그 `vX.Y.Z`와 이동 태그 `vX.Y`(해당 minor의 최신 patch), `vX`(해당 major의 최신 릴리스)를 제공합니다.

검사 도구의 버전이나 검사 규칙을 갱신하면 소비 레포에서 새 위반이 보고될 수 있습니다. 이런 갱신은 breaking change로 보지 않으며, patch가 아닌 minor 릴리스에 포함합니다.

## 참조 고정 정책

이 레포의 액션과 워크플로가 다른 액션이나 워크플로를 참조할 때는 다음 규칙을 따릅니다.

| 대상 | 고정 방식 | 근거 |
| --- | --- | --- |
| 이 레포의 부품 | self repository reference (`$/actions/<name>`, `$/.github/workflows/<name>.yml`) | 호출한 워크플로와 같은 커밋의 부품 실행 |
| 다른 자체 레포의 부품 (`brighteast99/*`) | 이동 태그 (`@vX`) | 태그 이동 주체의 직접 통제, 업데이트 자동 전파 |
| GitHub 공식 액션 (`actions/*`, `github/*`) | ref | 신뢰 가능한 배포 주체 |
| 그 외 서드파티 | 전체 commit SHA와 `# vX.Y.Z` 버전 주석 | 태그 임의 이동에 따른 공급망 공격 대비 |

actionlint는 아직 `$/` 형식을 지원하지 않아 오류로 보고합니다([rhysd/actionlint#711](https://github.com/rhysd/actionlint/issues/711)).
이 오류를 포함한 actionlint의 오탐은 `.github/actionlint.yaml`에서 제외합니다. 확인된 오탐만 추가하고, 예외마다 근거가 되는 이슈의 링크를 주석으로 적습니다. actionlint의 버전을 올릴 때는 연결된 이슈를 확인하고, 해결된 예외를 지웁니다.

## composite action 작성 규칙

- 액션 하나당 디렉터리 하나를 사용합니다. 공개 액션에는 매뉴얼인 `README.md`를 함께 두고, 사용 예시, 입력, 출력, 필요한 권한을 적습니다.
- 디렉터리 이름이 곧 공개 경로이므로, 이름을 바꾸는 작업은 breaking change입니다.
- `run` step에는 `shell: bash`를 명시합니다.
- 입력값은 `run` 본문에 `${{ inputs.* }}`로 직접 넣지 않고 `env`로 전달합니다. 표현식이 셸 코드로 해석되는 스크립트 인젝션을 막기 위해서입니다.

## 파일 규칙

- `.gitattributes`로 줄 끝을 LF로 고정합니다. CRLF로 저장된 셸 스크립트는 러너에서 "bad interpreter" 오류를 일으키므로, Windows에서 스크립트를 만들 때 유의해야 합니다.
- `.editorconfig`: UTF-8, 들여쓰기 공백 2칸, 파일 끝 개행, 줄 끝 공백 제거. 단, `*.md`는 줄 끝 공백 2칸으로 줄바꿈하는 문법을 쓰기 때문에 줄 끝 공백을 유지합니다.
- `.claude/settings.json` 같은 공유용 Claude 설정은 git으로 추적하고, 개인 설정인 `.claude/settings.local.json`은 제외합니다.
- Codex 프로젝트 공용 설정은 `.codex/config.toml`에 두고 Git으로 추적합니다.
- 문서와 주석은 한국어로 작성합니다.
- 주석 문체: 명사형 개조식
