# common-ci

도메인과 무관하게 재사용하는 GitHub Actions 공통 부품(composite action, reusable workflow, pre-commit hook)을 제공합니다.
terraform-ci 같은 도메인별 CI 레포도 이 레포의 부품을 기반으로 동작합니다.

## 사용

```yaml
# composite action (step 단위)
steps:
  - uses: brighteast99/common-ci/actions/<name>@v1

# reusable workflow (job 단위)
jobs:
  example:
    uses: brighteast99/common-ci/.github/workflows/<name>.yml@v1
```

```yaml
# pre-commit hook (.pre-commit-config.yaml)
repos:
  - repo: https://github.com/brighteast99/common-ci
    rev: v1.0.0
    hooks:
      - id: <hook-id>
```

PR 검사를 job으로 조립하고 결과를 job 하나로 판정하는 예시는 [check-needs](actions/check-needs/README.md#사용-예시)에 있습니다.

## 버전

[SemVer](https://semver.org/)를 따르며, 릴리스마다 다음 태그를 제공합니다.

- `vX.Y.Z`: 릴리스별 고정 태그
- `vX.Y`: 해당 minor 버전의 최신 patch를 가리키는 이동 태그
- `vX`: 해당 major 버전의 최신 릴리스를 가리키는 이동 태그

검사 도구의 버전과 검사 규칙은 minor 릴리스에서 바뀔 수 있습니다. 이때 검사 대상 코드가 그대로여도 새 위반이 보고되어 검사가 실패할 수 있습니다. 이런 갱신을 자동으로 받지 않으려면 `@v1` 대신 `@v1.0`처럼 minor 버전까지 지정합니다.

## 카탈로그

### Composite actions

| 이름 | 설명 |
| ---- | ---- |
| [check-needs](actions/check-needs/README.md) | `needs`에 나열한 job의 결과를 판정합니다. 건너뛰거나 실패해도 되는 job은 허용 목록으로 지정합니다. |
| [lint](actions/lint/README.md) | YAML, 셸 스크립트, 워크플로와 액션 정의의 문제와 텍스트 파일의 오타를 lint hook 여섯 개로 검사합니다. |
| [notify-discord](actions/notify-discord/README.md) | Discord 웹훅으로 알림을 보냅니다. 접히는 상세 항목과 링크 버튼을 넣을 수 있습니다. |
| [pr-comment](actions/pr-comment/README.md) | PR에 코멘트를 남깁니다. key로 구분한 이전 코멘트를 고치거나 지울 수 있습니다. |
| [security-scan](actions/security-scan/README.md) | 워크플로와 액션 정의의 보안 문제를 zizmor와 poutine으로 검사하고, 결과를 code scanning에 업로드합니다. |
| [setup-mise](actions/setup-mise/README.md) | 이 레포가 고정한 버전의 mise를 설치합니다. 호출한 레포의 도구는 설치하지 않습니다. |

### Reusable workflows

| 이름 | 설명 |
| ---- | ---- |
| [move-tags](.github/workflows/README.md#move-tags) | 안정 GitHub Release를 발행하면 이동 태그 `vX.Y`와 `vX`를 갱신합니다. |

### Pre-commit hooks

| 이름 | 설명 |
| ---- | ---- |
| [yamllint](actions/lint/README.md) | YAML 문서 스타일을 검사합니다. |
| [shellcheck](actions/lint/README.md) | 셸 스크립트를 정적 분석합니다. |
| [actionlint](actions/lint/README.md) | 워크플로와 `run` 블록을 정적 분석합니다. |
| [check-github-workflows](actions/lint/README.md) | 워크플로가 GitHub 스키마에 맞는지 검증합니다. |
| [check-github-actions](actions/lint/README.md) | 액션 정의가 GitHub 스키마에 맞는지 검증합니다. |
| [typos](actions/lint/README.md) | 텍스트 파일의 이름과 내용에서 영어 오타를 찾습니다. |
| [gitleaks](scripts/secret-detection/README.md) | 커밋하려고 stage한 변경에서 토큰, 비밀번호 같은 시크릿을 찾습니다. |

## 라이선스

[MIT](LICENSE)
