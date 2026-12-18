---
id: "004"
plan: ./plan.md
status: done
analyze: passed
---

# 004 도구 실행 환경 작업 목록

로컬에는 mise가 없으므로, 헬퍼 테스트는 컨테이너에서 실행합니다. mise 공식 이미지(`jdxcode/mise:2026.12.10`)에는 셸이 없어서, 그 이미지에서 꺼낸 mise 바이너리를 CA 인증서와 bash가 있는 `buildpack-deps:bookworm-curl` 컨테이너에 읽기 전용으로 마운트한 뒤 `bash tests/tool-runtime/run.sh`를 실행합니다. 아래에서는 이 절차를 "헬퍼 테스트 실행"이라고 부릅니다.

- [x] T-1 (D-1, D-2, D-3, D-6): 도구 버전 목록, 실행 헬퍼, 헬퍼 테스트를 작성합니다.
  - 대상 파일: `mise.toml`, `scripts/run.sh`, `tests/tool-runtime/run.sh`
  - 완료 조건: `mise.toml`에 규칙 주석과 빈 `[tools]` 테이블이 있습니다. `scripts/run.sh`가 plan D-2, D-3의 호출 형식과 동작을 구현합니다. 테스트 스크립트가 임시 디렉터리에 헬퍼와 픽스처 `mise.toml`을 두고 AC를 확인한 뒤, 실패한 AC 이름을 출력하고 0이 아닌 코드로 끝납니다.
  - 검증 방법: 헬퍼 테스트 실행이 성공합니다. tool-runtime AC-1, AC-2, AC-3, AC-4, AC-5, AC-6, AC-9, AC-10. plan의 위험 요소 가운데 `--no-config`와 `--file`의 조합, 설치 로그의 출력 위치가 이 실행에서 확인됩니다. `shellcheck`가 두 스크립트에 경고를 내지 않는지도 컨테이너에서 확인합니다.
  - 선행 작업: 없음
- [x] T-2 (D-4, D-6): 준비 액션과 CI 테스트 job을 추가합니다.
  - 대상 파일: `actions/setup-mise/action.yml`, `.github/workflows/internal-test-actions.yml`(`detect-changes`의 `tool-runtime` 플래그, `test-tool-runtime` job)
  - 완료 조건: 준비 액션이 plan D-4대로 고정 버전을 확인하고 필요할 때만 `jdx/mise-action`을 실행합니다. `test-tool-runtime` job이 작업 디렉터리에 픽스처 `mise.toml`을 만든 뒤 준비 액션을 두 번 호출하고, mise 버전과 설치되지 않은 도구를 확인한 다음 헬퍼 테스트를 실행합니다.
  - 검증 방법: `docker run --rm -v "$PWD:/repo" -w /repo rhysd/actionlint:latest -color`에서 `$/` 형식에 대한 오류 외에 보고가 없습니다. `grep -n 'inputs\.' actions/setup-mise/action.yml`의 결과가 없습니다. 실제 실행은 PR의 CI에서 확인합니다: tool-runtime AC-7, AC-8, AC-11, AC-12, 그리고 T-1의 AC를 Linux 러너에서 다시 확인합니다.
  - 선행 작업: T-1
- [x] T-3 (D-5): 매뉴얼, 카탈로그, AGENTS.md를 갱신합니다.
  - 대상 파일: `actions/setup-mise/README.md`, `README.md`, `AGENTS.md`
  - 완료 조건: setup-mise 매뉴얼에 사용 예시, 설치되는 mise 버전, 호출 레포의 도구를 설치하지 않는다는 점, 이후 step에서 도구를 실행하는 방법, GitHub API 호출 한도를 피하려고 `GITHUB_TOKEN`을 넘기는 방법이 있습니다. 루트 카탈로그에 setup-mise 행이 있고, AGENTS.md의 "도구 실행 헬퍼" 행이 쉼표로 여러 키를 받는 호출 형식을 설명합니다. 문서에 검증용 저장소 이름을 쓰지 않습니다.
  - 검증 방법: 매뉴얼의 사용 예시가 `action.yml`의 실제 동작(입력 없음)과 맞는지 읽어서 확인합니다. `grep -rn 'test-repository' README.md AGENTS.md actions/`의 결과가 없습니다.
  - 선행 작업: T-2
- [x] T-4 (D-3): Windows Git Bash에서 실행 헬퍼를 수동으로 확인합니다.
  - 대상: 사용자의 Windows PC. 파일은 바꾸지 않습니다.
  - 완료 조건: mise를 설치한 Git Bash에서 테스트 스크립트의 AC-1, AC-3, AC-5 항목이 통과합니다. 실패하면 plan의 `cygpath` 처리를 조정한 뒤 T-1의 검증을 다시 실행합니다.
  - 검증 방법: Git Bash에서 `bash tests/tool-runtime/run.sh`를 실행합니다. tool-runtime AC-13. PC에 mise를 설치하는 일은 사용자가 결정하므로, 실행 전에 확인을 받습니다.
  - 선행 작업: T-1

## analyze 결과

| 점검 | 결과 | 내용 |
| --- | --- | --- |
| 추적 | 통과 | FR-1~FR-10, NFR-1~NFR-4가 D-1~D-4에서 다뤄지고, AC-1~AC-13이 T-1, T-2, T-4의 검증 방법에 모두 있습니다. D-5, D-6은 T-3, T-1, T-2가 구현합니다. |
| 모순 | 통과 | plan D-3의 처리 순서(버전을 모두 읽은 뒤 실행)가 AC-3의 "어떤 도구도 내려받지 않음"과 맞습니다. |
| 요구사항 충돌 | 통과 | FR-10(호출 레포 도구 미설치)과 D-4의 `install`, `env` 비활성화가 서로 맞고, FR-8을 D-4의 설치 생략이 충족합니다. |
| 용어 | 통과 | spec의 "도구 버전 목록", "실행 헬퍼", "준비 액션"이 plan과 tasks에서 `mise.toml`, `scripts/run.sh`, `actions/setup-mise`로 일관되게 대응합니다. |
| 남은 결정 | 통과 | Q-1~Q-3이 모두 결정 상태입니다. |
| 범위 | 통과 | 도구 캐시, ci-template 반영, 개별 도구 선정은 어느 작업에도 들어 있지 않습니다. |

## 검수 결과

헬퍼 테스트는 Linux 컨테이너(mise 2026.12.10), Windows Git Bash(mise 2026.12.10), PR CI의 `test-tool-runtime` job(GitHub 호스트 Linux 러너)에서 각각 실행했습니다.

| AC | 결과 | 근거 |
| --- | --- | --- |
| tool-runtime AC-1 | 통과 | `tests/tool-runtime/run.sh`: `jq --version`이 `jq-1.8.1`, 키 두 개로 jq 1.8.1과 yq v4.55.1 확인 |
| tool-runtime AC-2 | 통과 | 같은 스크립트: 작업 디렉터리에 jq 1.7.1을 지정한 `mise.toml`이 있어도 `jq-1.8.1` |
| tool-runtime AC-3 | 통과 | 같은 스크립트: 없는 키 단독, 있는 키와 섞인 경우 모두 0이 아닌 종료 코드, 오류 메시지에 키 포함, 설치 디렉터리 변화 없음 |
| tool-runtime AC-4 | 통과 | 같은 스크립트: mise가 없는 PATH에서 0이 아닌 종료 코드와 설치 안내 |
| tool-runtime AC-5 | 통과 | 같은 스크립트: `jq -n 'halt_error(7)'`의 종료 코드 7 전달 |
| tool-runtime AC-6 | 통과 | 같은 스크립트: 첫 실행의 표준 출력이 `"ok"` 한 줄, 설치 로그는 표준 오류로만 출력 |
| tool-runtime AC-7 | 통과 | PR CI `test-tool-runtime`: setup-mise 뒤 헬퍼 테스트 성공 |
| tool-runtime AC-8 | 통과 | PR CI `test-tool-runtime`: 두 번째 setup-mise 호출에서 mise-action step이 건너뛰어지고 job 성공 |
| tool-runtime AC-9 | 통과 | 같은 스크립트: 메타 문자 인자가 원문 그대로 출력, `pwned` 파일 미생성 |
| tool-runtime AC-10 | 통과 | 같은 스크립트: 루트 `mise.toml` 검사 통과(현재 항목 없음) |
| tool-runtime AC-11 | 통과 | PR CI `test-tool-runtime`: `mise --version`이 `2026.12.10`으로 고정 버전과 같음, 바이너리는 서명된 packslip으로 검증됨 |
| tool-runtime AC-12 | 통과 | PR CI `test-tool-runtime`: 작업 디렉터리 `mise.toml`의 jq 1.7.1이 설치 디렉터리에 없음 |
| tool-runtime AC-13 | 통과 | Windows Git Bash에서 같은 스크립트의 10개 항목 모두 통과 |
