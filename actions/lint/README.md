# lint

YAML, 셸 스크립트, GitHub Actions 워크플로와 액션 정의를 검사합니다. 같은 검사를 로컬에서는 pre-commit hook으로, CI에서는 composite action으로 실행합니다.

| hook | 검사 도구 | 검사 대상 | 검사 내용 |
| --- | --- | --- | --- |
| `yamllint` | [yamllint](https://yamllint.readthedocs.io) | YAML 파일 | 문서 스타일. 기준은 [`defaults/.yamllint.yml`](../../defaults/.yamllint.yml)입니다. |
| `shellcheck` | [ShellCheck](https://www.shellcheck.net) | 셸 스크립트(csh, tcsh, zsh 제외) | 심각도가 warning 이상인 문제 |
| `actionlint` | [actionlint](https://github.com/rhysd/actionlint) | `.github/workflows/`의 워크플로 | 워크플로 문법과 표현식, `run` 블록의 셸 스크립트(심각도 warning 이상) |
| `check-github-workflows` | [check-jsonschema](https://check-jsonschema.readthedocs.io) | `.github/workflows/`의 워크플로 | GitHub 워크플로 스키마 |
| `check-github-actions` | check-jsonschema | `action.yml`, `action.yaml` | GitHub 액션 스키마 |

도구 버전은 이 레포의 [`mise.toml`](../../mise.toml)에 고정되어 있습니다.

## CI에서 사용

```yaml
jobs:
  lint:
    runs-on: ubuntu-latest
    permissions:
      contents: read
    steps:
      - uses: actions/checkout@v7
        with:
          persist-credentials: false

      - uses: brighteast99/common-ci/actions/lint@v1
```

- PR에서 바뀐 파일만이 아니라, Git이 추적하는 레포 전체의 파일을 검사합니다.
- hook 다섯 개를 항상 모두 실행합니다. 호출한 레포의 `.pre-commit-config.yaml`은 읽지 않으므로, 그 파일의 `exclude`도 적용되지 않습니다.
- 위반이 하나라도 있으면 실패합니다. YAML의 줄 끝 공백과 파일 끝 개행 누락도 위반입니다.
- 한 hook이 실패해도 나머지 hook을 계속 실행하고, 실패한 hook의 이름을 error annotation으로 표시합니다. yamllint, shellcheck, actionlint의 위반은 해당 줄에도 표시합니다.
- 120자를 넘는 YAML 줄은 경고이므로 실패로 처리하지 않습니다. 다른 위반이 없으면 경고는 로그에 표시되지 않습니다.

## 로컬에서 사용

개발 환경에 [mise](https://mise.jdx.dev/getting-started.html)와 [pre-commit](https://pre-commit.com/#install)을 설치하고, 레포의 `.pre-commit-config.yaml`에 필요한 hook을 추가합니다. macOS, Linux, Windows의 Git Bash에서 동작합니다.

```yaml
repos:
  - repo: https://github.com/brighteast99/common-ci
    rev: v1.0.0
    hooks:
      - id: yamllint
      - id: shellcheck
      - id: actionlint
      - id: check-github-workflows
      - id: check-github-actions
```

`rev`에는 이동 태그(`v1`)가 아닌 고정 태그를 적습니다. pre-commit은 한 번 받은 `rev`를 다시 받지 않으므로, 이동 태그를 적으면 갱신되지 않습니다. 버전은 `pre-commit autoupdate`로 올립니다.

## 예외 처리

| 도구 | 한 줄 제외 | 레포 설정 |
| --- | --- | --- |
| yamllint | `# yamllint disable-line rule:<규칙>` | 읽지 않습니다. |
| shellcheck | 바로 윗줄에 `# shellcheck disable=<코드>` | `.shellcheckrc` |
| actionlint | `run` 블록 안에서만 `# shellcheck disable=<코드>` | `.github/actionlint.yaml` |
| check-jsonschema | 없습니다. | 없습니다. |

actionlint는 `$/`로 시작하는 self repository reference를 아직 지원하지 않습니다. 이 형식을 쓰는 레포는 `.github/actionlint.yaml`에서 해당 오류를 제외합니다([rhysd/actionlint#711](https://github.com/rhysd/actionlint/issues/711)).

```yaml
paths:
  .github/workflows/**/*.{yml,yaml}:
    ignore:
      - 'reusable workflow call "\$/.+" at "uses" is not following the format'
      - 'specifying action "\$/.+" in invalid format because ref is missing'
```

## 지원 환경

액션은 GitHub 호스트 Linux 러너를 지원합니다.

## 입력

없습니다.

## 출력

없습니다.

## 권한

| 권한 | 이유 |
| --- | --- |
| `contents: read` | 레포를 체크아웃합니다. |
