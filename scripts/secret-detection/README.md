# gitleaks

커밋하려고 stage한 변경에서 토큰, 비밀번호, 개인 키 같은 시크릿을 찾아 커밋을 중단하는 pre-commit hook입니다. 검사에는 [gitleaks](https://github.com/gitleaks/gitleaks)의 기본 규칙을 사용하고, 버전은 이 레포의 [`mise.toml`](../../mise.toml)에 고정되어 있습니다.

## 사용

개발 환경에 [mise](https://mise.jdx.dev/getting-started.html)와 [pre-commit](https://pre-commit.com/#install)을 설치하고, 레포의 `.pre-commit-config.yaml`에 hook을 추가합니다. macOS, Linux, Windows의 Git Bash에서 동작합니다.

```yaml
repos:
  - repo: https://github.com/brighteast99/common-ci
    rev: v1.0.0
    hooks:
      - id: gitleaks
```

`rev`에는 이동 태그(`v1`)가 아닌 고정 태그를 적습니다.

레포를 클론할 때마다 다음 명령을 한 번 실행합니다. 실행하지 않으면 커밋할 때 검사하지 않습니다.

```bash
pre-commit install
```

시크릿을 찾으면 탐지한 규칙과 위치를 표시합니다. 시크릿의 값은 `REDACTED`로 가립니다.

```text
RuleID:      github-pat
File:        src/config.py
Line:        12
Fingerprint: src/config.py:github-pat:12
```

이미 push한 시크릿은 커밋을 지워도 안전하지 않으므로, 발급한 서비스에서 폐기하고 다시 발급합니다.

## 예외 처리

테스트용 값처럼 시크릿이 아닌 내용이 보고되면 다음 방법으로 제외합니다.

| 범위 | 방법 |
| --- | --- |
| 한 곳 | 해당 줄에 `gitleaks:allow` 주석을 적습니다. 여러 줄로 된 개인 키는 그중 한 줄에만 적습니다. |
| 주석을 적을 수 없는 한 곳 | 출력의 `Fingerprint` 값을 레포 루트의 `.gitleaksignore`에 한 줄로 추가합니다. 줄 번호가 바뀌면 값도 바뀌므로 다시 등록해야 합니다. |
| 경로, 값의 형식, 규칙 | 레포 루트의 `.gitleaks.toml`에 등록합니다. |

`.gitleaks.toml`에는 기본 규칙을 상속하는 `[extend]` 설정이 반드시 있어야 합니다. 이 설정이 없으면 gitleaks가 기본 규칙을 사용하지 않으므로, hook은 검사하지 않고 실패합니다. 다른 설정 파일을 상속하는 `path`는 지원하지 않습니다.

```toml
[extend]
useDefault = true

# 경로 제외
[[allowlists]]
description = "테스트 데이터"
paths = ['''^tests/fixtures/''']

# 값의 형식 제외
[[allowlists]]
description = "문서의 예시 토큰"
regexes = ['''^ghp_EXAMPLE''']
```

기본 규칙의 일부를 끄거나 규칙을 추가하는 방법은 [gitleaks의 설정 문서](https://github.com/gitleaks/gitleaks#configuration)에 있습니다.

## 검사하지 않는 경우

- **hook을 건너뛴 커밋:** hook을 설치하지 않았거나 `git commit --no-verify`로 커밋하면 검사하지 않습니다. 공개 레포에서는 GitHub의 [push protection](https://docs.github.com/en/code-security/concepts/secret-security/push-protection)이 알려진 형식의 시크릿을 push할 때 차단합니다. push protection을 사용할 수 없는 비공개 레포에서는 이런 커밋을 막을 수 없습니다.
- **CI 실행:** CI에는 stage한 변경이 없으므로 `pre-commit run --all-files`로 실행해도 시크릿을 검사하지 않고 통과합니다.
- **이미 커밋한 내용:** 새로 추가한 줄만 검사합니다.
- **diff를 표시하지 않는 파일:** 바이너리 파일과, `.gitattributes`에서 `-diff`나 `binary`로 지정한 파일은 검사하지 않습니다.

pre-commit 설정의 `exclude`는 이 hook에 적용되지 않습니다. 경로는 `.gitleaks.toml`에서 제외합니다.
