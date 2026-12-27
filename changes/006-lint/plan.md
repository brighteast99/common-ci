---
id: "006"
change: ./change.md
status: approved
---

# 006 CI 정의와 스크립트 lint 구현 계획

## 접근 방식

훅마다 `scripts/lint/`에 래퍼 스크립트를 두고, 루트의 `.pre-commit-hooks.yaml`에서 `language: script`로 연결합니다. 래퍼는 `scripts/run.sh`를 거쳐 `mise.toml`에 고정한 버전의 도구를 실행합니다.

공개 composite action `actions/lint`는 `$/actions/setup-mise`로 mise를 준비한 뒤 `scripts/lint/all.sh`를 실행합니다. 이 스크립트는 `.pre-commit-hooks.yaml`에서 임시 pre-commit 설정을 만들어 훅 다섯 개를 실행하므로, 로컬 훅과 CI가 같은 래퍼와 같은 파일 선택 조건을 씁니다.

## 설계 항목

### D-1: 도구 버전 (NFR-1, NFR-2, tool-runtime NFR-2)

- `mise.toml`에 다음 항목을 추가합니다.
  - `aqua:koalaman/shellcheck` 0.12.0, `aqua:rhysd/actionlint` 1.7.12, `aqua:astral-sh/uv` 0.14.0
  - `pypi:yamllint` 1.38.0, `pypi:check-jsonschema` 0.40.0: aqua 레지스트리에 없는 Python 패키지입니다.
  - `pypi:pre-commit` 4.7.0: aqua 배포본은 시스템 python3에 의존하고 Windows를 지원하지 않습니다.
- `pypi:` 도구를 실행할 때는 `aqua:astral-sh/uv`를 함께 지정합니다. mise가 uv로 패키지와 Python을 설치하므로 시스템 Python이 필요하지 않습니다.
- `pypi:` 항목의 바로 윗줄에 백엔드를 바꾼 이유를 주석으로 적고, `tests/tool-runtime/run.sh`가 이 규칙을 검사합니다(tool-runtime AC-14).

### D-2: 훅 정의와 래퍼 (FR-1, FR-3~FR-9, NFR-2, NFR-3)

- `.pre-commit-hooks.yaml`: 훅마다 `types`, `files`, `exclude_types`로 대상을 제한합니다(FR-7). pre-commit이 파일 이름을 인자로 넘기고, 래퍼는 `"$@"`로 그대로 전달합니다(NFR-3).
- `yamllint.sh`: `-c`로 `defaults/.yamllint.yml`을 지정합니다. `-c`를 지정하면 yamllint는 작업 디렉터리의 설정을 찾지 않습니다(FR-1). Git Bash에서는 `cygpath`로 설정 경로를 변환합니다.
- `shellcheck.sh`: `SHELLCHECK_OPTS`를 `--severity=warning --external-sources`로 덮어씁니다. `.shellcheckrc`는 shellcheck가 스스로 찾습니다(FR-9).
- `actionlint.sh`: shellcheck를 함께 PATH에 넣고, `SHELLCHECK_OPTS`로 `run` 블록에도 warning 기준을 적용합니다(FR-4). `.github/actionlint.yaml`은 actionlint가 스스로 찾습니다(FR-9).
- `check-github-workflows.sh`, `check-github-actions.sh`: check-jsonschema에 내장된 `vendor.github-workflows`, `vendor.github-actions` 스키마를 씁니다. 실행할 때 스키마를 내려받지 않습니다.

### D-3: yamllint 기본 설정 (FR-2)

- `defaults/.yamllint.yml`: `default` 설정에서 `truthy.check-keys: false`, `document-start: disable`, `line-length` 120자 warning, `indentation.spaces: 2`, `new-lines: disable`을 적용합니다. 줄 끝 공백과 파일 끝 개행 검사는 `default` 설정의 값(error)을 유지합니다.

### D-4: 전체 실행 스크립트 (FR-10, FR-11, FR-12)

- `scripts/lint/all.sh`는 `.pre-commit-hooks.yaml`의 항목을 `repo: local` 아래로 옮기고 `entry`를 절대 경로로 바꾼 임시 설정을 만듭니다. `--config`로 이 파일을 지정하므로 소비 레포의 `.pre-commit-config.yaml`은 읽지 않습니다.
- 훅마다 `pre-commit run <훅> --all-files`를 실행하고, 실패해도 다음 훅으로 넘어갑니다. 끝난 뒤 실패한 훅마다 `::error::`를 출력하고 1로 끝냅니다.
- 줄 annotation은 도구마다 다음 방법으로 표시합니다.
  - yamllint: `GITHUB_ACTIONS`가 있으면 `-f github` 출력 형식을 씁니다. yamllint의 자동 감지는 다른 환경 변수의 유무에도 영향을 받으므로 형식을 명시합니다.
  - shellcheck: `GITHUB_ACTIONS`가 있으면 `--format=gcc`로 출력하고 problem matcher로 읽습니다.
  - actionlint: 기본 출력을 problem matcher로 읽습니다.
- problem matcher는 해당 훅을 실행하는 동안에만 등록합니다. shellcheck와 actionlint의 출력이 모두 `파일:줄:열:` 형식이라, 함께 등록하면 다른 훅의 출력에 적용될 수 있습니다.

### D-5: 액션 (NFR-4)

- `actions/lint/action.yml`: setup-mise와 `all.sh` 실행의 두 step입니다. 입력과 출력은 없습니다. aqua 도구를 내려받을 때 GitHub API의 미인증 호출 한도에 걸리지 않도록 `github.token`을 `GITHUB_TOKEN` 환경 변수로 넘깁니다.

### D-6: 매뉴얼과 카탈로그

- `actions/lint/README.md`에 액션과 훅의 사용법, 검사 대상, 예외 처리를 함께 적고, 루트 `README.md`의 액션 표와 훅 표에 추가합니다.

### D-7: 테스트와 CI (모든 AC)

- `tests/lint/run.sh`: 임시 소비 레포의 pre-commit 설정에서 이 레포의 HEAD 커밋을 참조해, 소비 레포가 훅을 받는 경로 그대로 실행합니다. 도구를 설치하는 `versions` 그룹을 먼저 실행하고 나머지 그룹은 동시에 실행합니다. 액션이 쓰는 `all.sh` 시나리오는 Linux에서만 실행합니다.
- `internal-test-actions.yml`에 `lint` 대상과 `test-lint` job을 추가합니다. job은 위반이 없는 임시 레포에 `$/actions/lint`를 실행한 뒤 테스트 스크립트를 실행합니다.
- 줄 annotation(AC-13)은 별도의 검증용 저장소의 PR에서 확인합니다.

## 기술 선택과 이유

| 결정 | 선택 | 기각한 대안 | 이유 |
| --- | --- | --- | --- |
| Python 도구 설치 | mise `pypi:` 백엔드와 uv | pre-commit `language: python`의 `additional_dependencies` | 버전을 `mise.toml` 한 곳에서 관리하고, 시스템 Python 없이 로컬과 CI에서 같은 버전을 씁니다. |
| CI의 파일 선택과 실행 | `.pre-commit-hooks.yaml`에서 만든 설정으로 pre-commit 실행 | `git ls-files`로 래퍼 직접 호출 | 확장자가 없는 셸 스크립트의 판별과 긴 인자 목록의 분할을 pre-commit이 이미 처리합니다. 로컬 훅과 대상이 달라지지 않습니다. |
| 스키마 출처 | check-jsonschema 내장 스키마 | SchemaStore에서 내려받기 | 도구 버전이 같으면 결과가 같고, 네트워크 상태에 영향을 받지 않습니다. |
| shellcheck annotation | gcc 형식과 problem matcher | JSON 출력을 스크립트로 변환 | 변환용 코드와 추가 도구가 필요하지 않습니다. |

## 검증 방법

| AC | 방법 |
| --- | --- |
| lint AC-1~AC-10 | `tests/lint/run.sh`를 Linux와 Windows의 Git Bash에서 실행합니다. |
| lint AC-11 | `tests/lint/run.sh`의 `all` 그룹(Linux)에서 종료 코드와 `::error::` 출력을 확인합니다. |
| lint AC-12 | PR CI의 `test-lint` job에서 액션 step이 성공하는지 확인합니다. |
| lint AC-13 | `all` 그룹에서 출력 형식을 확인하고, 별도의 검증용 저장소의 PR에서 annotation의 파일과 줄을 확인합니다. |
| tool-runtime AC-14 | `tests/tool-runtime/run.sh`를 실행합니다. |

## 위험 요소

- **macOS 미확인**: 테스트는 Linux와 Windows의 Git Bash에서만 실행합니다. macOS는 훅의 지원 환경(NFR-2)이지만 실행 결과를 확인하지 않습니다. 래퍼에서 macOS 기본 bash(3.2)가 지원하지 않는 문법을 쓰지 않습니다.
- **Python 전이 의존성**: `mise.toml`은 yamllint, check-jsonschema, pre-commit 자체의 버전만 고정합니다. 이 도구들이 의존하는 패키지는 설치 시점의 버전을 받으므로, 의존 패키지의 새 버전 때문에 결과가 달라질 수 있습니다.
- **스키마와 actionlint의 갱신 지연**: GitHub가 추가한 문법을 도구가 아직 모르면 올바른 파일도 실패합니다. actionlint는 소비 레포의 설정으로 제외할 수 있지만, 스키마 훅은 이 레포에서 도구 버전을 올려야 합니다(Q-1).
- **annotation 표시 한도**: GitHub는 step 하나에 종류별 annotation을 10개까지만 표시합니다. 위반이 많으면 나머지는 로그에서 확인해야 합니다.
