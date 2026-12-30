---
feature: lint
last_ids: {FR: 13, NFR: 4, AC: 18}
---

# CI 정의, 스크립트, 오타 lint

## 목적

워크플로, 액션 정의, YAML, 셸 스크립트의 문법 오류와 흔한 실수는 실행해 보기 전에는 드러나지 않는 경우가 많습니다. 코드와 문서의 오타는 실행해도 드러나지 않아 그대로 남기 쉽습니다. 레포마다 린터와 설정을 따로 갖추면 검사 기준과 도구 버전도 레포마다 달라집니다.

이 기능은 이 레포가 고정한 도구 버전과 기준으로 이런 파일을 검사하는 pre-commit hook과, 같은 검사를 CI에서 실행하는 액션을 제공합니다. 개발자는 커밋하기 전에 문제를 확인하고, 훅을 설치하지 않은 개발자의 변경도 CI에서 같은 기준으로 검사됩니다.

## 용어

- **lint 훅**: 이 기능이 제공하는 pre-commit hook 여섯 개(`yamllint`, `shellcheck`, `actionlint`, `check-github-workflows`, `check-github-actions`, `typos`)입니다.
- **lint 액션**: lint 훅 여섯 개를 CI에서 실행하는 공개 composite action입니다.
- **기본 설정**: 이 레포가 린터에 적용하는 검사 설정입니다.

## 범위

- 포함: YAML 문서 스타일, 셸 스크립트 정적 분석, 워크플로 정적 분석, 워크플로와 액션 정의의 스키마 검증, 텍스트 파일의 영어 오타 검사
- 제외: 영어가 아닌 언어의 맞춤법 검사, 시크릿 검사, 커밋 메시지 검사, 워크플로 보안 검사, 파일 자동 수정, YAML이 아닌 파일의 공백 검사, 검사할 훅이나 제외할 경로를 액션에서 지정하는 일

## 사용자 시나리오

- 소비 레포의 개발자가 pre-commit 설정에 lint 훅을 추가하고 커밋하면, 바뀐 파일 가운데 각 훅의 대상만 검사합니다. 위반이 있으면 커밋이 중단되고 위반한 파일이 표시됩니다. `yamllint`, `shellcheck`, `actionlint`, `typos`의 위반은 줄 번호도 표시되고, 스키마 검증 훅의 위반은 파일 안의 항목 경로(예: `$.jobs.a`)로 표시됩니다.
- 소비 레포에 자체 yamllint 설정이 있어도 기본 설정으로 검사합니다.
- 의도한 코드가 위반으로 보고되면, 개발자가 도구의 인라인 예외 주석으로 그 줄을 제외합니다.
- 제품 이름처럼 여러 곳에서 쓰는 단어가 오타로 보고되면, 개발자가 레포의 typos 설정에 그 단어를 등록합니다. 로컬 훅과 lint 액션 모두 그 단어를 보고하지 않습니다.
- 소비 레포의 PR 워크플로가 체크아웃 뒤 lint 액션을 호출합니다. 위반이 있으면 실행이 실패하고, 실패한 훅의 이름이 표시됩니다. `yamllint`, `shellcheck`, `actionlint`, `typos`의 위반은 해당 줄에도 표시됩니다.
- PR에서 바꾸지 않은 파일에 이미 위반이 있으면, 그 위반 때문에 lint 액션이 실패합니다.

## 기능 요구사항

- **FR-1**: `yamllint` 훅은 YAML 파일의 문서 스타일을 기본 설정으로 검사합니다. 소비 레포의 yamllint 설정은 읽지 않습니다.
- **FR-2**: `yamllint`의 기본 설정은 워크플로의 `on:` 키를 위반으로 보고하지 않고, 문서 시작 표시를 요구하지 않으며, 들여쓰기 2칸을 요구합니다. 120자를 넘는 줄은 경고로만 보고하고 실패로 처리하지 않습니다. 줄 끝 공백과 파일 끝 개행 누락은 실패로 처리하고, 줄 바꿈 문자의 종류(LF, CRLF)는 검사하지 않습니다.
- **FR-3**: `shellcheck` 훅은 csh, tcsh, zsh를 제외한 셸 스크립트를 검사하고, 심각도가 warning 이상인 문제가 있으면 실패합니다.
- **FR-4**: `actionlint` 훅은 `.github/workflows/`의 워크플로를 검사하며, `run` 블록의 셸 스크립트도 FR-3과 같은 심각도 기준으로 함께 검사합니다.
- **FR-5**: `check-github-workflows` 훅은 `.github/workflows/`의 워크플로가 GitHub 워크플로 스키마에 맞는지 검증합니다.
- **FR-6**: `check-github-actions` 훅은 이름이 `action.yml` 또는 `action.yaml`인 파일이 GitHub 액션 스키마에 맞는지 검증합니다. `.github/workflows/` 바로 아래에 있는 파일은 워크플로이므로 검증하지 않습니다.
- **FR-7**: 각 훅은 자기 검사 대상이 아닌 파일을 검사하지 않습니다.
- **FR-8**: `yamllint`와 `shellcheck`의 위반, `typos`가 파일 내용에서 찾은 위반, 그리고 `actionlint`가 `run` 블록에서 찾은 셸 스크립트 위반은 인라인 예외 주석으로 제외할 수 있습니다.
- **FR-9**: `shellcheck`, `actionlint`, `typos`는 소비 레포에 있는 그 도구의 설정 파일을 적용합니다.
- **FR-10**: lint 액션은 체크아웃한 레포에서 Git이 추적하는 모든 파일을 대상으로 lint 훅 여섯 개를 모두 실행합니다. PR에서 바뀐 파일로 대상을 줄이지 않고, 소비 레포의 pre-commit 설정을 읽지 않습니다.
- **FR-11**: 한 훅이 실패해도 lint 액션은 나머지 훅을 계속 실행합니다. 실패한 훅이 하나라도 있으면 그 이름을 error annotation으로 남기고 실행을 실패시킵니다.
- **FR-12**: lint 액션은 `yamllint`, `shellcheck`, `actionlint`의 위반과 `typos`가 파일 내용에서 찾은 위반을 해당 파일과 줄의 annotation으로 표시합니다.
- **FR-13**: `typos` 훅은 텍스트 파일의 이름과 내용에서 영어 오타를 검사하고, 오타가 있으면 실패합니다.

## 비기능 요구사항

- **NFR-1**: 린터는 도구 실행 환경(tool-runtime)의 도구 버전 목록에 고정한 버전으로 실행합니다.
- **NFR-2**: 훅은 macOS, Linux, Windows의 Git Bash에서 동작합니다.
- **NFR-3**: 파일 이름에 공백이나 셸 메타 문자가 들어 있어도, 그 문자열은 명령으로 실행되지 않고 해당 파일이 검사됩니다.
- **NFR-4**: lint 액션은 GitHub 호스트 Linux 러너에서 동작합니다.

## 수용 기준

- AC-1 (FR-1, FR-2): 들여쓰기가 잘못된 YAML, 줄 끝 공백이 있는 YAML, 파일 끝 개행이 없는 YAML은 각각 훅이 실패합니다. `on:` 키가 있고 문서 시작 표시가 없으며 120자를 넘는 줄이 있는 YAML과, 줄 바꿈이 CRLF인 YAML은 통과합니다. 들여쓰기 규칙을 끄는 yamllint 설정을 레포에 두어도 들여쓰기가 잘못된 YAML은 실패합니다.
- AC-2 (FR-3): warning 수준의 문제가 있는 셸 스크립트는 실패하고, info 수준의 문제만 있는 스크립트는 통과합니다.
- AC-3 (FR-4): 존재하지 않는 컨텍스트를 참조하는 워크플로와, `run` 블록에 warning 수준의 셸 스크립트 문제가 있는 워크플로는 각각 실패합니다. `run` 블록에 info 수준의 문제만 있는 워크플로는 통과합니다.
- AC-4 (FR-5): `jobs`가 없는 워크플로는 실패하고, 올바른 워크플로는 통과합니다.
- AC-5 (FR-6): `runs`가 없는 `action.yml`은 실패하고, 올바른 `action.yml`은 통과합니다.
- AC-6 (FR-7): 워크플로 디렉터리 밖에 AC-3과 AC-4의 파일을 두고 AC-2의 내용을 zsh 스크립트로 두면, `actionlint`, `check-github-workflows`, `check-github-actions`, `shellcheck` 훅은 검사할 파일이 없다고 보고합니다. AC-1의 들여쓰기 위반이 있는 내용을 YAML이 아닌 파일에 두면 `yamllint` 훅은 통과합니다. 오타가 있는 내용을 바이너리 파일에 두면 `typos` 훅은 검사할 파일이 없다고 보고합니다.
- AC-7 (FR-8): AC-1의 들여쓰기 위반, AC-2의 위반, AC-3의 `run` 블록 위반, AC-14의 파일 내용 오타에 각 도구의 인라인 예외 주석을 달면 훅이 통과합니다.
- AC-8 (NFR-1, NFR-2): Linux와 Windows의 Git Bash에서 lint 훅을 실행하면, 실행된 린터의 버전이 도구 버전 목록의 버전과 같습니다.
- AC-9 (NFR-3): 이름에 공백과 `$(touch pwned)`가 들어간 셸 스크립트를 검사하면, 그 파일의 위반이 보고되고 `pwned` 파일은 생기지 않습니다.
- AC-10 (FR-9): AC-2의 위반을 끄는 shellcheck 설정과 AC-3의 컨텍스트 위반을 무시하는 actionlint 설정을 레포에 두면, 두 훅이 통과합니다.
- AC-11 (FR-10, FR-11): 이미 커밋된 파일에 `yamllint`, `shellcheck`, `actionlint`, `check-github-actions`, `typos` 위반이 있고 pre-commit 설정이 모든 파일을 제외하는 레포에서 lint 액션의 검사를 실행하면, 실행이 실패하고 다섯 훅의 이름이 담긴 error annotation이 남으며, 통과한 `check-github-workflows`의 이름은 남지 않습니다.
- AC-12 (FR-10, NFR-4): GitHub 호스트 Linux 러너에서 위반이 없는 레포에 lint 액션을 실행하면 성공합니다.
- AC-13 (FR-12): GitHub 호스트 Linux 러너에서 AC-11의 레포에 lint 액션을 실행하면, `yamllint`, `shellcheck`, `actionlint`의 위반이 해당 파일과 줄의 annotation으로 표시됩니다.
- AC-14 (FR-13): 내용에 오타가 있는 텍스트 파일과 이름에 오타가 있는 텍스트 파일은 각각 훅이 실패합니다. 오타가 없는 영어와 한국어가 섞인 텍스트 파일은 통과합니다.
- AC-15 (FR-9): AC-14의 오타를 허용하는 단어로 등록한 typos 설정과, 그 파일의 경로를 제외하는 typos 설정을 각각 레포에 두면 훅이 통과합니다.
- AC-16 (FR-12): AC-11의 레포에서 lint 액션의 검사가 출력한 `typos`의 위반에 액션의 annotation 변환 규칙을 적용하면, 위반한 파일, 줄, 열과 메시지가 나옵니다.
- AC-17 (FR-6, FR-7): `.github/workflows/action.yml`에 올바른 워크플로만 두면 `check-github-actions` 훅은 검사할 파일이 없다고 보고합니다. `runs`가 없는 액션 정의를 `.github/workflows/` 아래의 하위 디렉터리에 `action.yml`로 두면 `check-github-actions` 훅이 실패합니다.
- AC-18 (FR-10): AC-11의 레포에서, pre-commit이 `yamllint`와 `typos`를 건너뛰게 하는 환경 변수를 지정하고 lint 액션의 검사를 실행해도 AC-11과 같은 결과가 나옵니다.
