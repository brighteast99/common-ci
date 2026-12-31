---
id: "012"
plan: ./plan.md
status: done
analyze: passed
---

# 012 시크릿 검사 작업 목록

실패를 확인하는 시나리오는 모두 로컬의 임시 레포에서 실행하며, 확인용 PR이나 워크플로 실행은 만들지 않습니다.

- [x] T-1 (D-1, D-2, D-3, D-6, D-8): stage한 변경에서 시크릿을 찾는 `gitleaks` 훅을 추가합니다.
  - 대상 파일: `mise.toml`, `scripts/secret-detection/gitleaks.sh`, `.pre-commit-hooks.yaml`, `.pre-commit-config.yaml`, `tests/secret-detection/run.sh`
  - 순서:
    1. `tests/secret-detection/run.sh`에 AC-1~AC-5, AC-7, AC-8의 테스트와 버전 확인(AC-9)을 작성합니다. pre-commit 설정의 `exclude`에 해당하는 파일만 stage한 경우에도 실패하는지 함께 확인합니다.
    2. 도구 버전, 래퍼, 훅 정의를 추가합니다. 훅 테스트는 HEAD 커밋을 참조하므로 커밋한 뒤에 실행합니다.
  - 완료 조건: 1번의 테스트가 모두 통과하고, 출력에 시크릿의 값이 없습니다.
  - 검증 방법: `tests/secret-detection/run.sh`(secret-detection AC-1~AC-5, AC-7~AC-9), `tests/repo-ci/run.sh`의 훅 정의 비교, `tests/lint/run.sh`의 `all` 그룹(기존 lint AC)을 실행합니다.
  - 선행 작업: 없음
- [x] T-2 (D-4, D-8): 레포 설정이 기본 규칙을 상속하지 않으면 훅이 실패하게 합니다.
  - 대상 파일: `scripts/secret-detection/gitleaks.sh`, `tests/secret-detection/run.sh`
  - 순서:
    1. AC-6의 다섯 경우(상속 없음, 주석, `false`, 다른 파일을 거친 상속, 빈 파일)의 테스트를 추가하고, 수정 전 래퍼에서 실패하는지 확인합니다.
    2. 상속 확인과 안내 메시지를 추가합니다.
  - 완료 조건: 다섯 경우가 모두 실패하고 추가할 설정이 표시됩니다. 상속을 지정한 설정은 표기 방식과 관계없이 통과합니다.
  - 검증 방법: `tests/secret-detection/run.sh`를 실행합니다(secret-detection AC-4~AC-6).
  - 선행 작업: T-1
- [x] T-3 (D-5, D-8): 개발자 환경의 설정이 검사 결과에 영향을 주지 않게 합니다.
  - 대상 파일: `scripts/secret-detection/gitleaks.sh`, `tests/secret-detection/run.sh`
  - 순서:
    1. AC-10의 테스트를 추가하고, 수정 전 래퍼에서 시크릿을 놓쳐 테스트가 실패하는지 확인합니다.
    2. Git 색상 설정을 끄고 gitleaks 환경 변수를 해제합니다.
  - 완료 조건: `color.ui`나 `color.diff`가 `always`인 레포와, `GITLEAKS_CONFIG`나 `GITLEAKS_CONFIG_TOML`을 지정한 환경에서 모두 토큰을 찾습니다. 이미 지정된 `GIT_CONFIG_COUNT` 설정은 유지됩니다.
  - 검증 방법: `tests/secret-detection/run.sh`를 실행합니다(secret-detection AC-10).
  - 선행 작업: T-1
- [x] T-4 (D-8): PR 검사에 시크릿 검사의 테스트를 추가합니다.
  - 대상 파일: `tests/repo-ci/detect-changes.sh`, `tests/repo-ci/detect-changes.test.sh`, `.github/workflows/internal-test-actions.yml`
  - 순서:
    1. `detect-changes.test.sh`의 기대값을 고치고, 수정 전 스크립트에서 실패하는지 확인합니다.
    2. 판정 대상 `secret-detection`과 `test-secret-detection` job을 추가합니다.
  - 완료 조건: 시크릿 검사가 사용하는 파일을 바꾼 목록에서만 `secret-detection`이 실행 대상이 되고, 다른 부품의 판정은 바뀌지 않습니다.
  - 검증 방법: `tests/repo-ci/detect-changes.test.sh`(repo-ci AC-2)와 `scripts/lint/all.sh`를 실행합니다. job은 이 변경의 PR에서 실행 결과를 확인합니다.
  - 선행 작업: T-1
- [x] T-5 (D-7): 매뉴얼을 작성하고 카탈로그에 추가합니다.
  - 대상 파일: `scripts/secret-detection/README.md`, `README.md`
  - 완료 조건: 설치 방법, 예외를 등록하는 방법 세 가지, 실패 조건, D-7의 한계 세 가지, diff를 끈 파일은 검사하지 않는다는 사실이 매뉴얼에 있습니다.
  - 검증 방법: 매뉴얼의 설정 예시를 임시 레포에 그대로 적용하여 설명과 결과가 같은지 확인합니다.
  - 선행 작업: T-2, T-3
- [x] T-6 (D-1~D-8): 전체 변경을 검증하고 셀프리뷰합니다.
  - 대상 파일: 발견한 결함이 있는 파일, `changes/012-secret-detection/tasks.md`
  - 순서:
    1. 모든 테스트와 이 레포의 lint, 보안 검사를 실행합니다.
    2. 이 레포의 복제본에 개발용 훅을 설치합니다. 모든 파일을 검사하고, 토큰이 있는 파일과 warning 수준의 문제가 있는 셸 스크립트를 각각 커밋하여 중단되는지 확인합니다(repo-ci AC-9).
    3. 복제본에서 상속 확인, 색상 설정, 환경 변수 해제, `always_run`을 하나씩 지우고 관련 테스트가 실패하는지 확인합니다.
    4. senior-engineer-mindset과 이 변경에 해당하는 하위 스킬의 본문을 읽고 `git diff origin/main...HEAD` 전체를 검토합니다. 결함을 고치면 1번부터 다시 확인합니다.
    5. Windows PC의 Git Bash에서 `tests/secret-detection/run.sh`와 2번의 확인을 실행합니다.
  - 완료 조건: 모든 테스트와 검사가 통과하고, 지운 코드마다 관련 테스트가 실패하며, 셀프리뷰에서 찾은 결함이 남아 있지 않습니다.
  - 검증 방법: 위 순서의 실행 결과를 읽고 확인합니다. AC별 결과를 검수 결과에 기록하고, Windows에서 확인하지 못한 항목은 미확인으로 적습니다(secret-detection AC-9, repo-ci AC-9).
  - 선행 작업: T-1~T-5

push와 PR 생성은 이 목록에 포함하지 않습니다. 모든 작업을 마친 뒤 사용자에게 명시적으로 승인받아 진행합니다.

## analyze 결과

| 점검 | 결과 | 내용 |
| --- | --- | --- |
| 추적 | 통과 | secret-detection FR-1~FR-5, FR-7, FR-8, NFR-1, NFR-2는 D-1~D-3과 T-1에, FR-6은 D-4와 T-2에, NFR-3은 D-5와 T-3에 연결됩니다. repo-ci FR-10은 D-2, D-6과 T-1에 연결됩니다. 대상 AC는 모두 T-1~T-4와 T-6의 검증 방법에 있습니다. |
| 모순 | 통과 | 상속을 인정하는 조건은 FR-6, AC-6, D-4, T-2에서 모두 레포 설정에 직접 지정한 `useDefault = true`입니다. 변경 판정의 대상 파일은 D-8과 T-4에서 같습니다. |
| 요구사항 충돌 | 통과 | 규칙을 끄도록 허용하는 FR-5와 기본 규칙의 상속을 요구하는 FR-6은 함께 만족할 수 있습니다. repo-ci FR-10에 시크릿 훅을 추가해도 lint의 요구사항은 바뀌지 않습니다. |
| 용어 | 통과 | "시크릿 훅"은 `gitleaks` 훅 하나만 가리키며 "lint 훅"에 포함되지 않습니다. |
| 남은 결정 | 통과 | 미결이나 보류 항목이 없습니다. |
| 범위 | 통과 | 근거가 없는 작업이나 빠진 요구사항이 없습니다. `exclude` 확인은 FR-1과 D-2에 근거합니다. |

## 검수 결과

모두 로컬의 Linux에서 확인했습니다. 시크릿 검사 28건, lint 59건, 변경 판정, CI 설정 테스트 6건이 통과했고, 이 레포의 lint도 위반 없이 통과했습니다. Windows의 Git Bash에서는 PC를 사용할 수 없어 확인하지 못했습니다.

| AC | 결과 | 근거 |
| --- | --- | --- |
| secret-detection AC-1~AC-8 | 통과 | `tests/secret-detection/run.sh` 통과. 매뉴얼의 설정 예시도 임시 레포에 그대로 적용하여 경로와 값의 예외가 동작하는 것을 확인 |
| secret-detection AC-9 | Linux 통과, Windows 미확인 | 래퍼가 요청한 버전과 도구가 출력한 버전이 `mise.toml`의 8.30.1과 같음 |
| secret-detection AC-10 | 통과 | `color.ui`, `color.diff`, `GITLEAKS_CONFIG`, `GITLEAKS_CONFIG_TOML`을 각각 지정해도 토큰을 찾음 |
| repo-ci AC-2 | 통과 | `tests/repo-ci/detect-changes.test.sh` 통과 |
| repo-ci AC-9 | Linux 통과, Windows 미확인 | 개발용 훅 일곱 개가 모든 파일을 통과. 토큰이 있는 파일과 SC2164 위반이 있는 셸 스크립트의 커밋이 각각 중단됨. `git commit -a`와 경로를 지정한 커밋에서도 토큰을 찾음 |

안전장치 코드를 지운 복제본에서 관련 테스트가 실패하는 것을 확인했습니다.

| 지운 내용 | 실패한 테스트 |
| --- | --- |
| 상속 확인 | AC-6의 5건 |
| gitleaks 환경 변수 해제 | AC-10의 2건 |
| Git 색상 설정 해제 | AC-10의 2건 |
| 기존 `GIT_CONFIG_COUNT` 유지 | AC-10의 1건 |
| `always_run` | AC-1의 1건 |
| `--redact` | 시크릿 노출을 확인하는 11건 |

`test-secret-detection` job은 이 변경의 PR에서 처음 실행됩니다. macOS에서는 확인하지 않았습니다.
