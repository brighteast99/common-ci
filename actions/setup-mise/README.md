# setup-mise

러너에 [mise](https://mise.jdx.dev)를 설치합니다. 설치하는 mise의 버전은 이 레포가 고정하므로, 이 액션을 호출하는 모든 레포가 같은 버전의 mise를 씁니다. 현재 고정 버전은 `2026.12.10`입니다.

이 액션은 mise만 설치합니다. 호출한 레포의 mise 설정에 적힌 도구는 설치하지 않고, 그 설정의 환경 변수도 이후 step에 내보내지 않습니다. 도구는 이후 step에서 필요할 때 버전을 지정해 실행하며, 처음 실행할 때 내려받습니다.

같은 job에서 여러 번 호출해도 됩니다. 같은 버전의 mise가 이미 있으면 설치를 건너뜁니다.

## 사용 예시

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

      - uses: brighteast99/common-ci/actions/setup-mise@v1

      - env:
          GITHUB_TOKEN: ${{ github.token }}
        run: mise exec aqua:koalaman/shellcheck@0.11.0 -- shellcheck scripts/*.sh
```

- 도구를 실행할 때는 `mise exec <도구>@<버전> -- <명령>`처럼 버전을 명시하거나, 레포의 실행 헬퍼를 거칩니다. 레포의 `mise.toml`에 고정한 버전을 쓰려면 `mise install`을 따로 실행한 뒤 `mise exec -- <명령>`을 실행합니다.
- mise가 도구를 내려받을 때 GitHub API를 호출할 수 있습니다. 인증하지 않은 호출은 시간당 60회로 제한되므로, 도구를 실행하는 step에 `GITHUB_TOKEN`을 환경 변수로 넘깁니다.

## 지원 환경

GitHub 호스트 Linux 러너를 지원합니다.

## 입력

없습니다.

## 출력

없습니다.

## 권한

추가 권한이 필요하지 않습니다.
