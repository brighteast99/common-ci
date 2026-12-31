---
id: "012"
change: ./change.md
status: approved
---

# 012 시크릿 검사 구현 계획

## 접근 방식

기존 lint 훅과 같은 구조를 사용합니다. `scripts/secret-detection/gitleaks.sh`가 `scripts/run.sh`를 거쳐 고정한 버전의 gitleaks를 실행하고, `.pre-commit-hooks.yaml`에 `gitleaks` 훅을 추가합니다. stage한 변경을 읽고 레포 설정과 예외를 적용하는 일은 gitleaks의 기능을 그대로 사용합니다.

래퍼가 추가로 하는 일은 두 가지입니다. 레포 설정이 기본 규칙을 상속하는지 확인하고, 검사 결과를 바꾸는 개발자 환경의 설정을 무효로 만듭니다. 두 경우 모두 gitleaks가 시크릿을 찾지 못하고도 통과하기 때문입니다.

## 설계 항목

### D-1: 도구 버전 (NFR-1)

- `mise.toml`에 `"aqua:gitleaks/gitleaks" = "8.30.1"`을 추가합니다. 가장 최근 릴리스이고(Q-1), aqua 레지스트리에 등록되어 있습니다.

### D-2: 훅 정의 (FR-1, FR-2)

- `.pre-commit-hooks.yaml`과 `.pre-commit-config.yaml`의 끝에 `gitleaks` 훅을 추가합니다.
- `pass_filenames: false`: gitleaks가 stage한 변경을 Git에서 직접 읽으므로 파일 목록을 받지 않습니다.
- `always_run: true`: 이 항목이 없으면 pre-commit 설정의 `exclude`에 해당하는 파일만 커밋할 때 훅이 건너뛰어집니다. 예외는 gitleaks의 방식(FR-5, FR-7, FR-8)으로만 지정합니다.
- `stages: [pre-commit]`: push 단계처럼 stage한 변경이 없는 시점에는 실행하지 않습니다.
- lint 액션이 실행하는 훅은 `scripts/lint/all.sh`에 이름으로 지정되어 있으므로 `gitleaks`는 포함되지 않습니다.

### D-3: 래퍼 (FR-1~FR-5, FR-7, FR-8, NFR-2)

- `scripts/secret-detection/gitleaks.sh`는 `gitleaks git --pre-commit --staged`를 다음 옵션으로 실행합니다.
  - `--verbose`: 규칙, 파일, 줄 번호, 식별자를 표시합니다. 이 옵션이 없으면 발견한 개수만 표시합니다.
  - `--redact`: 시크릿의 값을 가립니다.
  - `--no-banner`, `--no-color`: 로그에 필요 없는 출력을 뺍니다.
- `.gitleaks.toml`, `.gitleaksignore`, `gitleaks:allow`는 gitleaks가 스스로 적용하므로 옵션을 지정하지 않습니다. pre-commit이 훅을 레포 루트에서 실행하므로 경로는 모두 루트 기준 상대 경로이며, Windows에서도 변환하지 않습니다.
- 받은 인자는 gitleaks에 그대로 넘깁니다. 기존 래퍼와 같은 방식입니다.

### D-4: 상속 확인 (FR-6)

- 레포 루트에 `.gitleaks.toml`이 있으면 `mise --no-config config get --file .gitleaks.toml extend.useDefault`로 값을 읽습니다. 값이 `true`가 아니면 추가할 설정을 안내하고 실패합니다.
- 키가 없거나 파일이 비어 있거나 TOML 문법이 잘못된 경우에도 값을 읽을 수 없으므로 실패합니다. mise의 오류 메시지를 그대로 출력하여 원인을 구분할 수 있게 합니다.
- mise가 없으면 이 확인을 건너뛰고 `scripts/run.sh`가 설치 방법을 안내하며 실패합니다.

### D-5: 개발자 환경의 영향 차단 (NFR-3)

- `color.diff=never`를 Git의 환경 변수 설정(`GIT_CONFIG_COUNT`, `GIT_CONFIG_KEY_<n>`, `GIT_CONFIG_VALUE_<n>`)으로 추가합니다. 이미 지정된 환경 변수 설정이 있으면 그 뒤에 덧붙입니다. 이 방식은 gitleaks가 실행하는 `git diff`에만 적용되고 레포와 사용자의 Git 설정 파일은 바꾸지 않습니다.
- `GITLEAKS_CONFIG`와 `GITLEAKS_CONFIG_TOML`을 해제합니다. gitleaks는 이 변수를 레포 설정보다 먼저 적용합니다.

### D-6: 이 레포의 적용 (repo-ci FR-10)

- D-2에 따라 개발용 훅에도 `gitleaks`가 추가됩니다. 이 레포에는 `.gitleaks.toml`을 두지 않습니다. `tests/notify-discord/notify.test.js`의 가짜 토큰이 시크릿으로 보고되지만, 이미 커밋된 줄이므로 그 줄을 고칠 때만 해당합니다.

### D-7: 매뉴얼과 카탈로그

- `scripts/secret-detection/README.md`에 설치 방법, 예외 처리, 실패 조건과 다음 한계를 적습니다.
  - CI의 `pre-commit run --all-files`는 시크릿을 검사하지 않습니다.
  - pre-commit 설정의 `exclude`는 적용되지 않습니다.
  - 훅을 건너뛴 커밋은 push protection으로 보완하며, 비공개 레포에서는 보완할 수 없습니다.
- 루트 `README.md`의 훅 표에 `gitleaks`를 추가하고 매뉴얼에 연결합니다.

### D-8: 테스트와 CI (secret-detection의 모든 AC, repo-ci FR-2)

- `tests/secret-detection/run.sh`는 임시 레포의 pre-commit 설정에서 이 레포의 HEAD 커밋을 참조하여 훅을 실행합니다. 토큰과 개인 키는 실행할 때 조립하므로 이 레포의 파일에는 시크릿 형식의 문자열이 남지 않습니다.
- `tests/repo-ci/detect-changes.sh`에 `secret-detection`을 추가합니다. 대상은 `scripts/secret-detection/`, `tests/secret-detection/`, `scripts/run.sh`, `mise.toml`, `.pre-commit-hooks.yaml`입니다. `detect-changes.test.sh`도 함께 고칩니다.
- `internal-test-actions.yml`에 `test-secret-detection` job을 추가합니다.

## 기술 선택과 이유

| 결정 | 선택 | 기각한 대안 | 이유 |
| --- | --- | --- | --- |
| 상속 여부를 읽는 방법 | mise의 TOML 조회 | `grep`으로 `useDefault = true` 찾기 | 테이블, 점 표기, 인라인 테이블 형식을 모두 읽고 주석이나 다른 테이블의 같은 이름과 구분합니다. mise는 이미 필수 도구이므로 의존성이 늘지 않습니다. |
| 스크립트의 위치 | 별도 디렉터리 `secret-detection` | `scripts/lint/`에 추가 | 검사 대상과 CI 제공 여부가 lint 훅과 다릅니다. |
| 매뉴얼의 위치 | `scripts/secret-detection/README.md` | 루트 `README.md`, `actions/lint/README.md` | 루트에는 카탈로그만 둡니다. lint 매뉴얼에 넣으면 lint 액션이 시크릿도 검사한다고 오해할 수 있습니다. |

## 검증 방법

실패를 확인하는 시나리오는 모두 로컬의 임시 레포에서 실행합니다. 시험용 PR과 시험용 커밋, 실패를 유도하는 Actions 실행은 만들지 않습니다.

| AC | 방법 |
| --- | --- |
| secret-detection AC-1~AC-8, AC-10 | `tests/secret-detection/run.sh`를 로컬 Linux에서 실행하고, 이 변경의 PR에서 `test-secret-detection` job으로 다시 확인합니다. |
| secret-detection AC-9 | 같은 테스트에서 래퍼로 실행한 gitleaks의 버전을 `mise.toml`과 비교합니다. Windows는 Windows PC에서 같은 테스트를 실행합니다. |
| repo-ci AC-2 | `tests/repo-ci/detect-changes.test.sh`를 실행합니다. |
| repo-ci AC-9 | 이 레포의 복제본에 개발용 훅을 설치하고 모든 파일을 검사한 뒤, 토큰이 있는 파일을 커밋하여 중단되는지 확인합니다. Windows는 Windows PC에서 확인합니다. |
| 기존 lint AC | `tests/lint/run.sh`의 `all` 그룹을 실행하여 훅을 추가한 뒤에도 lint 액션의 검사 결과가 같은지 확인합니다. |

래퍼의 상속 확인, 색상 설정, 환경 변수 해제를 각각 지운 복제본에서 관련 테스트가 실패하는지도 확인합니다.

## 위험 요소

- **Windows 확인**: 작업 환경이 Linux이므로 Windows의 Git Bash에서 실행하려면 Windows PC가 필요합니다. 실행하지 못하면 검수 결과에 미확인으로 적습니다. macOS도 기존 훅과 같이 확인하지 않습니다.
- **조용한 통과**: gitleaks는 `git diff`의 출력을 해석하지 못해도 통과합니다. 확인된 원인은 색상 설정이며 D-5에서 막습니다. 접두사, 외부 diff, 경로 표기, 이름 변경 설정은 결과에 영향을 주지 않는 것을 확인했습니다.
- **diff를 끈 파일**: Git 속성에 `-diff`나 `binary`를 지정한 파일은 검사하지 않습니다. spec의 제외 범위에 있으며 매뉴얼에도 적습니다.
- **오탐**: 기본 규칙이 테스트용 값을 시크릿으로 보고할 수 있습니다. 예외 방법 세 가지를 매뉴얼에 안내합니다.
- **`mise config get`의 동작 변경**: mise의 설정이 아닌 TOML 파일을 읽는 데 사용하므로, mise의 새 버전에서 동작이 바뀔 수 있습니다. 값을 읽지 못하면 훅이 실패하므로 검사가 누락되지는 않으며, AC-4의 테스트로 알 수 있습니다.
