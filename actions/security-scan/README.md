# security-scan

GitHub Actions 워크플로와 액션 정의의 보안 문제를 검사하고, 결과를 GitHub code scanning에 업로드합니다. 발견 항목은 PR 체크와 변경 줄, 레포의 Security 탭에 표시됩니다.

| 검사 도구 | 검사 내용 | code scanning 범주 | 기본 설정 |
| --- | --- | --- | --- |
| [zizmor](https://docs.zizmor.sh) | 스크립트 인젝션, 과도한 권한, 고정하지 않은 참조 같은 위험한 설정 | `zizmor` | [`defaults/.zizmor.yml`](../../defaults/.zizmor.yml) |
| [poutine](https://github.com/boostsecurityio/poutine) | 신뢰할 수 없는 코드를 실행하는 빌드 경로 같은 공급망 위험 | `poutine` | [`defaults/.poutine.yml`](../../defaults/.poutine.yml) |

검사 대상은 체크아웃한 레포의 워크플로(`.github/workflows/`), composite action 정의(`action.yml`), Dependabot 설정입니다. 두 도구의 버전은 이 레포의 [`mise.toml`](../../mise.toml)에 고정되어 있습니다.

## 사용 예시

```yaml
jobs:
  security-scan:
    runs-on: ubuntu-latest
    permissions:
      contents: read
      security-events: write
    steps:
      - uses: actions/checkout@v7
        with:
          persist-credentials: false

      - uses: brighteast99/common-ci/actions/security-scan@v1
```

## 검사 기준

- 검사는 이 레포의 기본 설정으로만 실행합니다. 호출한 레포에 `zizmor.yml`이나 `.poutine.yml` 같은 설정 파일이 있어도 읽지 않습니다.
- 액션 참조는 다음 기준으로 검사합니다. 기준에 맞지 않는 참조는 zizmor의 `unpinned-uses` 발견 항목이 됩니다.

  | 대상 | 허용하는 참조 |
  | --- | --- |
  | GitHub 공식 액션(`actions/*`, `github/*`) | 태그, 브랜치, 커밋 SHA |
  | 자체 레포의 액션(`brighteast99/*`) | 태그, 브랜치, 커밋 SHA |
  | 그 외 서드파티 액션 | 전체 커밋 SHA |

- zizmor는 job 토큰으로 GitHub API를 조회하는 검사도 수행합니다. SHA로 고정한 커밋이 실제로 그 저장소의 커밋인지(impostor-commit), 알려진 취약 버전인지(known-vulnerable-actions) 등을 확인합니다.

## 예외 처리

zizmor의 발견 항목은 해당 줄 끝에 예외 주석을 달아 제외합니다.

```yaml
run: echo "${{ github.event.pull_request.title }}"  # zizmor: ignore[template-injection]
```

poutine의 발견 항목은 예외 주석을 지원하지 않습니다. code scanning에서 알림을 닫아(Dismiss) 처리합니다.

## 실행 결과

- 발견 항목이 있어도 실행은 성공합니다. merge를 막으려면 레포의 ruleset에 "Require code scanning results" 규칙을 추가하고, 도구(`zizmor`, `poutine`)와 막을 심각도를 지정합니다. code scanning은 PR에서 새로 생긴 알림만 PR 체크로 보고하므로, 이미 있던 알림 때문에 무관한 PR이 막히지 않습니다.
- 검사 도구가 오류로 끝나면, 다른 도구의 결과는 그대로 업로드하고 실행을 실패시킵니다. 오류로 끝난 도구의 이름은 error annotation으로 표시됩니다.
- 포크에서 온 PR과 Dependabot이 연 PR에서는 job 토큰에 code scanning 쓰기 권한이 없습니다. 이런 실행에서는 결과를 업로드하지 않고, 발견 항목을 실행 화면의 warning annotation으로 표시한 뒤 성공합니다. GitHub는 step 하나에 annotation을 일부만 표시하므로, 전체 건수는 함께 남기는 notice에서 확인합니다.

## 지원 환경

GitHub 호스트 Linux 러너를 지원합니다.

## 입력

없습니다.

## 출력

없습니다.

## 권한

| 권한 | 이유 |
| --- | --- |
| `security-events: write` | 결과를 code scanning에 업로드합니다. |
| `contents: read` | 레포를 체크아웃합니다. |
| `actions: read` | private 레포에서만 필요합니다. 업로드할 때 실행 정보를 읽습니다. |

private 레포에서 code scanning을 쓰려면 GitHub Code Security가 활성화되어 있어야 합니다.
