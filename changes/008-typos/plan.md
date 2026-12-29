---
id: "008"
change: ./change.md
status: done
---

# 008 오타 검사 구현 계획

## 접근 방식

기존 lint 훅과 같은 구조를 사용합니다. `scripts/lint/typos.sh`가 `scripts/run.sh`를 거쳐 고정한 버전의 typos를 실행하고, `.pre-commit-hooks.yaml`에 `typos` 훅을 추가합니다. `scripts/lint/all.sh`의 훅 목록에 `typos`를 넣으면 lint 액션도 같은 검사를 실행합니다.

오타가 있으면 typos의 종료 코드로 훅이 실패하므로, 결과를 해석하는 코드는 추가하지 않습니다.

## 설계 항목

### D-1: 도구 버전 (lint NFR-1)

- `mise.toml`에 `"aqua:crate-ci/typos" = "1.53.0"`을 추가합니다. aqua 레지스트리에 등록되어 있고 Linux, macOS, Windows용 배포본이 있습니다.

### D-2: 훅과 래퍼 (lint FR-9, FR-13, NFR-2, NFR-3)

- `.pre-commit-hooks.yaml`과 `.pre-commit-config.yaml`에 `typos` 훅을 추가합니다. 대상은 `types: [text]`로 제한하므로 바이너리 파일은 검사하지 않습니다.
- `scripts/lint/typos.sh`는 다음 옵션으로 typos를 실행합니다.
  - `-c defaults/_typos.toml`: 기본 설정입니다. typos는 이 설정과 소비 레포의 설정을 병합하며, 목록은 합치고 같은 항목은 기본 설정을 우선합니다. 기본 설정에는 목록 하나만 두므로 소비 레포의 설정과 충돌하지 않습니다. Git Bash에서는 `cygpath`로 경로를 변환합니다.
  - `--force-exclude`: pre-commit이 파일 이름을 인자로 넘기면 typos는 설정의 `extend-exclude`를 적용하지 않습니다. 이 옵션을 지정해야 제외한 경로가 적용됩니다.
  - `--color never`: 출력에 색상 코드가 섞여 problem matcher가 줄을 읽지 못하는 문제를 막습니다.

### D-3: 기본 설정 (lint FR-8)

- `defaults/_typos.toml`의 `extend-ignore-re`에 `spellchecker:disable-line` 주석이 있는 줄을 제외하는 패턴을 둡니다. typos에는 내장된 인라인 예외 주석이 없습니다. `#`, `//`, `<!--` 주석을 지원하며, 문구는 주석 기호 바로 뒤에 있어야 합니다.
- 특정 단어나 형식의 예외는 두지 않습니다.

### D-4: 전체 실행과 annotation (lint FR-10, FR-12)

- `scripts/lint/all.sh`의 훅 목록 끝에 `typos`를 추가합니다.
- `actions/lint/typos-matcher.json`은 typos의 기본 출력에서 오타 메시지 줄과 그다음의 위치 줄을 함께 읽습니다. 메시지는 `should be`가 있는 교정 제안과, 소비 레포가 설정에서 금지한 단어의 `is disallowed` 두 형식을 읽습니다. 위치 줄의 기호는 실행 환경에 따라 `-->` 또는 `╭▸`로 출력되므로 둘 다 허용합니다.
- 파일 이름의 오타는 출력에 줄 번호가 없으므로 annotation으로 표시하지 않습니다. 로그에는 파일 경로가 표시됩니다.

### D-5: 이 레포의 적용 (repo-ci FR-10, FR-11)

- 루트에 `_typos.toml`을 두고, 이 레포에서 확인된 오탐 두 종류를 이유 주석과 함께 제외합니다.
  - 단어 `alls`: 서드파티 액션의 이름 `alls-green`
  - 백틱으로 감싼 7~40자리 16진수: 커밋 SHA
- `AGENTS.md`의 "이 레포 전용 CI" 표에 `_typos.toml`을 추가합니다.

### D-6: 매뉴얼과 카탈로그

- `actions/lint/README.md`에 훅의 검사 대상, 예외 처리 방법, 실패 조건을 추가하고, "다섯 개"로 적힌 설명을 고칩니다. 루트 `README.md`의 액션과 훅 표도 고칩니다.

### D-7: 테스트와 CI (lint의 모든 대상 AC, repo-ci FR-2)

- `tests/lint/run.sh`에 `typos` 그룹을 추가하고, `scope`, `exceptions`, `versions`, `all` 그룹을 확장합니다. 테스트 파일 자체가 오타로 보고되지 않도록 오타는 실행할 때 조립합니다.
- `all` 그룹은 `typos-matcher.json`의 정규식을 Node.js로 실제 출력에 적용해 파일, 줄, 열, 메시지를 확인합니다(AC-16). 두 종류의 위치 기호와 두 종류의 메시지를 모두 확인합니다.
- `tests/repo-ci/detect-changes.sh`의 `lint` 패턴에 `defaults/_typos.toml`을 추가하고 `detect-changes.test.sh`도 함께 고칩니다. 루트의 `_typos.toml`은 PR마다 실행하는 lint job이 사용하므로 부품 테스트의 대상이 아닙니다.

## 기술 선택과 이유

| 결정 | 선택 | 기각한 대안 | 이유 |
| --- | --- | --- | --- |
| 출력 형식 | 기본 형식(여러 줄)과 두 줄을 읽는 problem matcher | 한 줄로 출력하는 `--format brief` | `brief`는 파일 이름의 오타를 보고할 때 경로를 출력하지 않아 어느 파일인지 알 수 없습니다. |
| 인라인 예외의 구현 | 기본 설정의 제외 패턴 | 소비 레포가 직접 설정 | 레포마다 같은 패턴을 적지 않아도 다른 린터처럼 줄 단위로 제외할 수 있습니다. |
| 커밋 SHA 예외의 위치 | 이 레포의 `_typos.toml` | `defaults/_typos.toml` | 문서에 짧은 SHA를 적는 것은 이 레포의 관례입니다. 기본 설정에 넣으면 모든 소비 레포의 검사가 약해집니다. |

## 검증 방법

실패를 확인하는 시나리오는 모두 로컬의 임시 레포에서 실행합니다. 시험용 PR과 시험용 커밋, 실패를 유도하는 Actions 실행은 만들지 않습니다.

| AC | 방법 |
| --- | --- |
| lint AC-6~AC-8, AC-14, AC-15 | `tests/lint/run.sh`를 Linux와 Windows의 Git Bash에서 실행합니다. |
| lint AC-11, AC-16 | `tests/lint/run.sh`의 `all` 그룹을 Linux에서 실행합니다. |
| lint AC-12 | 이 변경의 PR에서 `test-lint` job의 액션 step이 성공하는지 확인합니다. |
| repo-ci AC-2 | `tests/repo-ci/detect-changes.test.sh`를 실행합니다. |
| repo-ci AC-9 | Linux와 Windows의 Git Bash에서 개발용 훅으로 모든 파일을 검사합니다. 커밋 중단은 이 변경의 영향을 받지 않으므로 다시 확인하지 않습니다. |
| repo-ci AC-10 | `scripts/lint/all.sh`와 `tests/repo-ci/run.sh`를 실행하고, `_typos.toml`의 예외마다 이유 주석이 있는지 확인합니다. |

## 위험 요소

- **annotation의 실제 표시 미확인**: GitHub의 PR 화면에 typos의 annotation이 표시되는지는 오타가 있는 실행에서만 볼 수 있습니다. 기록이 남는 시험 실행을 만들지 않으므로 정규식이 실제 출력과 맞는지만 확인합니다. 표시되지 않더라도 판정과 로그에는 영향이 없습니다.
- **출력 형식의 변경**: typos의 새 버전에서 출력 형식이 바뀌면 annotation이 표시되지 않습니다. 버전을 올리는 PR에서 AC-16의 테스트가 실패하여 알 수 있습니다.
- **사전의 변경**: typos의 버전을 올리면 사전도 바뀌어, 소비 레포에서 고치지 않은 파일이 새로 실패할 수 있습니다.
- **소비 레포의 검사 해제**: 소비 레포는 설정으로 검사를 끌 수 있고, 이 사실은 표시되지 않습니다(Q-3).
- **macOS 미확인**: 기존 lint 훅과 같이 macOS에서는 실행하지 않습니다.
