---
id: "008"
plan: ./plan.md
status: done
analyze: passed
---

# 008 오타 검사 작업 목록

- [x] T-1 (D-1, D-2, D-3): typos 훅과 기본 설정을 추가합니다.
  - 대상 파일: `mise.toml`, `scripts/lint/typos.sh`, `defaults/_typos.toml`, `.pre-commit-hooks.yaml`, `.pre-commit-config.yaml`, `tests/lint/run.sh`
  - 완료 조건: 훅이 plan D-2의 대상과 옵션으로 실행되고, 인라인 예외 주석과 소비 레포의 설정이 적용됩니다.
  - 검증 방법: Linux와 Windows의 Git Bash에서 `tests/lint/run.sh`의 lint AC-6, AC-7, AC-8, AC-14, AC-15가 통과합니다.
  - 선행 작업: 없음
- [x] T-2 (D-4, D-7): lint 액션의 전체 실행에 typos를 포함하고 annotation을 연결합니다.
  - 대상 파일: `scripts/lint/all.sh`, `actions/lint/typos-matcher.json`, `actions/lint/action.yml`, `tests/lint/run.sh`
  - 완료 조건: 전체 실행이 typos의 위반으로 실패하고, 출력에서 파일, 줄, 열, 메시지를 읽을 수 있습니다.
  - 검증 방법: Linux에서 `tests/lint/run.sh all`이 통과합니다(lint AC-11, AC-16).
  - 선행 작업: T-1
- [x] T-3 (D-5, D-7): 이 레포에 오타 검사를 적용합니다.
  - 대상 파일: `_typos.toml`, `AGENTS.md`, `tests/repo-ci/detect-changes.sh`, `tests/repo-ci/detect-changes.test.sh`
  - 완료 조건: 이 레포 전체가 lint 훅 여섯 개를 통과하고, 기본 설정을 바꾼 PR에서 lint 테스트가 실행 대상이 됩니다.
  - 검증 방법: `scripts/lint/all.sh`, `tests/repo-ci/run.sh`, `tests/repo-ci/detect-changes.test.sh`가 통과하고, Windows의 Git Bash에서 개발용 훅이 모든 파일을 통과합니다(repo-ci AC-2, AC-9, AC-10).
  - 선행 작업: T-2
- [x] T-4 (D-6): 매뉴얼과 카탈로그를 갱신합니다.
  - 대상 파일: `actions/lint/README.md`, `README.md`
  - 완료 조건: 매뉴얼에 typos의 검사 대상과 예외 처리 방법이 있고, 카탈로그에 훅이 있습니다.
  - 검증 방법: 매뉴얼을 `.pre-commit-hooks.yaml`, `defaults/_typos.toml`과 대조합니다.
  - 선행 작업: T-1
- [x] T-5 (D-7): PR의 CI에서 액션을 확인합니다.
  - 대상: 이 변경의 PR
  - 완료 조건: `lint`와 `test-lint` job을 포함한 PR 게이트가 성공합니다.
  - 검증 방법: job 결과를 확인합니다(lint AC-12). push와 PR 생성은 실행 전에 승인을 받습니다.
  - 선행 작업: T-2, T-3, T-4

## analyze 결과

| 점검 | 결과 | 내용 |
| --- | --- | --- |
| 추적 | 통과 | lint FR-8~FR-10, FR-12, FR-13은 plan D-2~D-4에서, repo-ci FR-10과 FR-11은 D-5에서 설계합니다. lint AC-6, AC-7, AC-14, AC-15는 T-1, AC-11과 AC-16은 T-2, repo-ci AC-9와 AC-10은 T-3에서 검증합니다. 이 변경의 영향을 받는 lint AC-8과 AC-12, repo-ci AC-2도 각각 T-1, T-5, T-3에서 확인합니다. |
| 모순 | 통과 | 파일 이름의 오타는 줄 번호가 없습니다. FR-12는 줄 annotation의 대상을 파일 내용의 오타로 한정하므로 plan D-4와 일치합니다. |
| 요구사항 충돌 | 통과 | FR-9로 적용한 소비 레포의 설정이 검사 대상을 줄일 수 있습니다. FR-10은 훅에 넘기는 파일의 범위를 정하므로 충돌하지 않으며, shellcheck와 actionlint의 설정에도 같은 관계가 있습니다. |
| 용어 | 통과 | "lint 훅"은 여섯 개를 가리키고, "기본 설정"은 이 레포가 적용하는 설정을 가리킵니다. |
| 남은 결정 | 통과 | Q-1~Q-3은 모두 결정 상태입니다. |
| 범위 | 통과 | PR 코멘트, 소비 레포의 설정 검사, 자동 수정은 어느 작업에도 들어 있지 않습니다. |

## 검수 결과

`tests/lint/run.sh`는 Linux 컨테이너와 Windows의 Git Bash에서 실행했습니다. `all` 그룹은 Linux에서만 실행했습니다. AC-12는 PR CI의 `test-lint` job(GitHub 호스트 Linux 러너)에서 확인했습니다. PR 화면에 표시되는 typos의 annotation은 확인하지 않았습니다.

| AC | 결과 | 근거 |
| --- | --- | --- |
| lint AC-6 | 통과 | 오타가 있는 바이너리 파일만 있으면 `typos` 훅은 `Skipped`로 보고. 다른 훅의 기존 항목도 통과 |
| lint AC-7 | 통과 | `#`, `//`, `<!--` 주석으로 제외한 줄은 보고하지 않고, 같은 파일의 다른 줄은 보고 |
| lint AC-8 | 통과 | Linux와 Windows의 Git Bash에서 래퍼 여섯 개의 `--version` 출력이 `mise.toml`의 버전과 같음 |
| lint AC-11 | 통과 | Linux에서 `all.sh`가 1로 끝나고, 위반이 있는 훅 다섯 개의 이름만 `::error::`로 출력됨 |
| lint AC-12 | 통과 | `test-lint` job에서 위반이 없는 레포에 대한 액션 step이 성공함 |
| lint AC-14 | 통과 | 내용의 오타는 파일, 줄, 열과 함께, 이름의 오타는 파일 이름과 함께 보고되고 실패. 오타가 없는 한국어와 영어 혼용 파일은 통과 |
| lint AC-15 | 통과 | 레포의 `_typos.toml`에 등록한 단어와 제외한 경로를 보고하지 않음 |
| lint AC-16 | 통과 | `all.sh`의 출력에 `typos-matcher.json`의 정규식을 적용하면 이름에 공백이 있는 파일의 경로, 줄, 열, 메시지가 나옴. 위치 기호 두 가지와 메시지 형식 두 가지(교정 제안, 금지한 단어) 모두 확인 |
| repo-ci AC-2 | 통과 | `detect-changes.test.sh` 통과. `defaults/_typos.toml`만 바꾸면 lint 테스트만 실행 대상 |
| repo-ci AC-9 | 통과 | Linux와 Windows의 Git Bash에서 개발용 훅 여섯 개가 모든 파일을 통과. 커밋 중단은 이 변경의 영향을 받지 않아 다시 확인하지 않음 |
| repo-ci AC-10 | 통과 | `all.sh`와 `tests/repo-ci/run.sh` 통과. `_typos.toml`의 예외 두 개에 뜻을 적은 주석이 있음 |
