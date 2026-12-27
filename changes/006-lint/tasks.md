---
id: "006"
plan: ./plan.md
status: approved
analyze: pending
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
- [ ] T-6 (D-5, D-7): GitHub 호스트 러너에서 액션과 annotation을 확인합니다.
  - 대상: 이 레포 PR의 CI, 별도의 검증용 저장소의 PR
  - 완료 조건: 두 PR에서 액션이 각각 기대한 결과로 끝납니다.
  - 검증 방법: `test-lint` job의 성공(lint AC-12)과, 검증용 저장소 PR에 표시된 annotation의 파일과 줄(lint AC-13)을 확인합니다. push와 PR 생성은 실행 전에 확인을 받습니다.
  - 선행 작업: T-4

## analyze 결과

| 점검 | 결과 | 내용 |
| --- | --- | --- |
| 추적 | 통과 | lint FR-1~FR-12, NFR-1~NFR-4가 D-1~D-5에서 다뤄집니다. lint AC-1~AC-11은 T-4, AC-12와 AC-13은 T-6, tool-runtime AC-14는 T-1의 검증 방법에 있습니다. |
| 모순 | 통과 | `all.sh`가 훅 정의 파일을 재사용하므로 FR-7의 대상 제한이 FR-10의 전체 검사에도 똑같이 적용됩니다. |
| 요구사항 충돌 | 통과 | FR-1은 yamllint 설정만, FR-9는 shellcheck와 actionlint 설정만 다룹니다. FR-10이 무시하는 것은 pre-commit 설정이며 FR-9의 도구 설정과 겹치지 않습니다. |
| 용어 | 통과 | "lint 훅", "lint 액션", "기본 설정"이 plan과 tasks에서 같은 뜻으로 쓰입니다. |
| 남은 결정 | 통과 | Q-1, Q-2가 모두 결정 상태입니다. |
| 범위 | 통과 | 제외 경로 입력, 외부 공백 검사 훅, 이 레포 자체의 lint 적용은 어느 작업에도 들어 있지 않습니다. |
