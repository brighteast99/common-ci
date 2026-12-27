---
id: "006"
plan: ./plan.md
status: done
analyze: passed
---

# 006 CI 정의와 스크립트 lint 작업 목록

- [x] T-1 (D-1): 도구 버전을 추가하고 백엔드 이유 주석을 검사합니다.
  - 대상 파일: `mise.toml`, `tests/tool-runtime/run.sh`
  - 완료 조건: plan D-1의 도구 여섯 개가 있고, `pypi:` 항목마다 바로 윗줄에 이유 주석이 있습니다.
  - 검증 방법: Linux에서 `tests/tool-runtime/run.sh`가 통과합니다(tool-runtime AC-14).
  - 선행 작업: 없음
- [x] T-2 (D-2, D-3): 훅 정의, 래퍼, yamllint 기본 설정을 작성합니다.
  - 대상 파일: `.pre-commit-hooks.yaml`, `scripts/lint/{yamllint,shellcheck,actionlint,check-github-workflows,check-github-actions}.sh`, `defaults/.yamllint.yml`
  - 완료 조건: 훅 다섯 개가 plan D-2의 대상과 기준으로 실행됩니다.
  - 검증 방법: T-4의 테스트에서 lint AC-1~AC-10이 통과합니다.
  - 선행 작업: T-1
- [x] T-3 (D-4, D-5): 전체 실행 스크립트와 액션을 작성합니다.
  - 대상 파일: `scripts/lint/all.sh`, `actions/lint/action.yml`, `actions/lint/shellcheck-matcher.json`, `actions/lint/actionlint-matcher.json`
  - 완료 조건: 훅 다섯 개를 모두 실행한 뒤 실패를 판정하고, 줄 annotation에 필요한 출력을 만듭니다.
  - 검증 방법: T-4의 테스트에서 lint AC-11이 통과합니다.
  - 선행 작업: T-2
- [x] T-4 (D-7): 테스트와 CI job을 추가합니다.
  - 대상 파일: `tests/lint/run.sh`, `.github/workflows/internal-test-actions.yml`
  - 완료 조건: 테스트가 lint AC-1~AC-11의 시나리오를 실행하고, 실패한 항목이 있으면 0이 아닌 코드로 끝납니다. `lint` 플래그와 `test-lint` job이 있습니다.
  - 검증 방법: Linux와 Windows의 Git Bash에서 테스트가 통과합니다.
  - 선행 작업: T-3
- [x] T-5 (D-6): 매뉴얼과 카탈로그를 갱신합니다.
  - 대상 파일: `actions/lint/README.md`, `README.md`
  - 완료 조건: 매뉴얼에 사용법, 검사 대상, 예외 처리, 권한이 있고, 카탈로그에 액션과 훅 다섯 개가 있습니다.
  - 검증 방법: 매뉴얼을 `action.yml`, `.pre-commit-hooks.yaml`과 대조합니다.
  - 선행 작업: T-3
- [x] T-6 (D-5, D-7): GitHub 호스트 러너에서 액션과 annotation을 확인합니다.
  - 대상: 이 레포 PR의 CI, 별도의 검증용 저장소의 PR
  - 완료 조건: 두 PR에서 액션이 각각 기대한 결과로 끝납니다.
  - 검증 방법: `test-lint` job의 성공(lint AC-12)과, 검증용 저장소 PR에 표시된 annotation의 파일과 줄(lint AC-13)을 확인합니다. push와 PR 생성은 실행 전에 확인을 받습니다.
  - 선행 작업: T-4

## analyze 결과

| 점검 | 결과 | 내용 |
| --- | --- | --- |
| 추적 | 통과 | lint FR-1~FR-12와 NFR-1~NFR-4는 plan D-1~D-5에서 설계합니다. lint AC-1~AC-11은 T-4, AC-12와 AC-13은 T-6, tool-runtime AC-14는 T-1에서 검증합니다. FR-7 가운데 yamllint의 대상 제한은 AC-6에 yamllint 조건으로 들어 있습니다. NFR-2의 macOS는 실행으로 검증하지 않으며, 이 한계를 plan의 위험 요소에 적었습니다. |
| 모순 | 통과 | 스키마 검증 훅은 줄 번호를 출력하지 않습니다. 사용자 시나리오와 FR-12가 모두 줄 표시의 대상을 yamllint, shellcheck, actionlint로 한정합니다. `all.sh`가 훅 정의 파일을 재사용하므로 FR-7의 대상 제한은 FR-10의 전체 검사에도 똑같이 적용됩니다. |
| 요구사항 충돌 | 통과 | FR-1은 yamllint 설정만, FR-9는 shellcheck와 actionlint 설정만 다룹니다. FR-10이 읽지 않는 것은 pre-commit 설정이며, FR-9의 도구 설정과 겹치지 않습니다. |
| 용어 | 통과 | "lint 훅", "lint 액션", "기본 설정"이 plan과 tasks에서 같은 뜻으로 쓰입니다. |
| 남은 결정 | 통과 | Q-1과 Q-2는 결정 상태이고, C-1과 C-2는 FR-2, FR-10, AC-1, AC-11에 반영되어 있습니다. |
| 범위 | 통과 | 제외 경로 입력, 외부 공백 검사 훅, 이 레포 자체의 lint 적용은 어느 작업에도 들어 있지 않습니다. |

## 검수 결과

`tests/lint/run.sh`는 Linux 컨테이너와 Windows의 Git Bash에서, `tests/tool-runtime/run.sh`는 Linux 컨테이너에서 실행했습니다. AC-12는 PR CI의 `test-lint` job(GitHub 호스트 Linux 러너)에서, AC-13은 별도의 검증용 저장소의 PR에서 확인했습니다.

| AC | 결과 | 근거 |
| --- | --- | --- |
| lint AC-1 | 통과 | 들여쓰기 위반(레포의 `.yamllint`가 규칙을 꺼도), 줄 끝 공백, 파일 끝 개행 누락은 실패. `on:` 키와 120자를 넘는 줄, CRLF는 통과 |
| lint AC-2 | 통과 | SC2164(warning)는 실패, SC2086(info)은 통과 |
| lint AC-3 | 통과 | 없는 컨텍스트와 `run` 블록의 SC2046(warning)은 실패, SC2086(info)은 통과 |
| lint AC-4 | 통과 | `jobs`가 없는 워크플로는 실패, 올바른 워크플로는 통과 |
| lint AC-5 | 통과 | `runs`가 없는 `action.yml`은 실패, 올바른 `action.yaml`은 통과 |
| lint AC-6 | 통과 | 훅 네 개는 `Skipped`로 보고, yamllint는 들여쓰기 위반 내용이 있는 `a.txt`를 두어도 통과 |
| lint AC-7 | 통과 | 세 도구 모두 예외 주석을 단 위반을 보고하지 않음 |
| lint AC-8 | 통과 | Linux와 Windows의 Git Bash에서 래퍼 다섯 개의 `--version` 출력이 `mise.toml`의 버전과 같음 |
| lint AC-9 | 통과 | `a $(touch pwned).sh`의 위반이 보고되고 `pwned` 파일은 생기지 않음 |
| lint AC-10 | 통과 | `.shellcheckrc`와 `.github/actionlint.yaml`의 제외 설정이 적용됨 |
| lint AC-11 | 통과 | Linux에서 `all.sh`가 1로 끝나고, 위반이 있는 훅 네 개의 이름만 `::error::`로 출력됨 |
| lint AC-12 | 통과 | `test-lint` job에서 위반이 없는 레포에 대한 액션 step이 성공함 |
| lint AC-13 | 통과 | 검증용 저장소의 PR에서 yamllint, shellcheck, actionlint의 위반이 각각 위반한 파일과 줄의 annotation으로 표시되고 실행이 실패함 |
| tool-runtime AC-14 | 통과 | 이유 주석이 없는 항목 0건 |
