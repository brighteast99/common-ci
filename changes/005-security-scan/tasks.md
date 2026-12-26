---
id: "005"
plan: ./plan.md
status: done
analyze: passed
---

# 005 워크플로 보안 검사 작업 목록

클라우드 작업 환경은 외부 GitHub 릴리스를 내려받을 수 없으므로, 도구를 실제로 실행하는 검증은 PR의 CI(`test-security-scan` job)에서 합니다. 클라우드에서는 정적 검사(shellcheck, actionlint, node 단위 테스트)만 실행합니다.

- [x] T-1 (D-1, D-2): 도구 버전과 기본 설정을 추가합니다.
  - 대상 파일: `mise.toml`, `defaults/.zizmor.yml`, `defaults/.poutine.yml`
  - 완료 조건: `mise.toml`에 zizmor(`aqua:`)와 poutine(`github:`, 윗줄에 백엔드를 바꾼 이유 주석)이 있습니다. 두 기본 설정이 plan D-2의 내용과 같습니다.
  - 검증 방법: 파일을 읽어 plan D-1, D-2와 대조합니다. 실제 적용은 T-5의 CI에서 확인합니다(security-scan AC-3, AC-4, AC-10).
  - 선행 작업: 없음
- [x] T-2 (D-3): 검사 스크립트를 작성합니다.
  - 대상 파일: `scripts/security-scan/scan.sh`
  - 완료 조건: plan D-3의 호출 형식, 버전 출력, 두 도구의 독립 실행, 실패한 도구의 SARIF 삭제, `failed` 출력을 구현합니다. 스크립트는 항상 0으로 끝납니다.
  - 검증 방법: shellcheck가 경고를 내지 않습니다. 실제 실행은 T-5의 CI에서 확인합니다.
  - 선행 작업: T-1
- [x] T-3 (D-4): annotation 변환 스크립트와 단위 테스트를 작성합니다.
  - 대상 파일: `actions/security-scan/annotate.js`, `tests/security-scan/annotate.test.js`
  - 완료 조건: SARIF에서 annotation 목록(파일, 시작 줄, 끝 줄, 제목, 메시지)을 만드는 순수 함수와, 그 목록과 전체 발견 항목 수를 `core.warning`, `core.notice`로 출력하는 함수가 있습니다. 위치 정보가 없는 결과와 결과가 없는 SARIF도 처리합니다.
  - 검증 방법: `tests/security-scan`에서 `node --test`가 통과합니다.
  - 선행 작업: 없음
- [x] T-4 (D-4): 액션을 작성합니다.
  - 대상 파일: `actions/security-scan/action.yml`
  - 완료 조건: plan D-4의 일곱 step이 순서대로 있고, 입력과 출력이 없습니다. 표현식 값은 `env`로만 셸에 전달합니다.
  - 검증 방법: actionlint에서 `$/` 형식에 대한 오류 외에 보고가 없습니다. `grep -n '\${{' actions/security-scan/action.yml`의 결과가 `env`, `with`, `if` 줄에만 있습니다.
  - 선행 작업: T-2, T-3
- [x] T-5 (D-6): 통합 테스트와 CI job을 추가합니다.
  - 대상 파일: `tests/security-scan/run.sh`, `tests/security-scan/check.js`, `tests/security-scan/fixtures/*`, `.github/workflows/internal-test-actions.yml`(`detect-changes`의 `security-scan` 플래그, `test-security-scan` job)
  - 완료 조건: 테스트 스크립트가 plan "검증 방법"의 AC-1, AC-3, AC-4, AC-5, AC-6, AC-7, AC-8, AC-9, AC-10 시나리오를 임시 git 저장소에서 실행하고, 실패한 AC 이름을 출력한 뒤 0이 아닌 코드로 끝납니다. 픽스처 파일은 `action.yml` 이름이나 `.github/workflows/` 경로에 두지 않습니다. CI의 `security-scan` 플래그와 `test-security-scan` job이 plan D-6대로 있습니다.
  - 검증 방법: PR의 CI에서 `test-security-scan` job이 성공합니다. 위 AC를 GitHub 호스트 Linux 러너에서 확인합니다. plan의 미확인 사항(poutine의 `$/` 처리, mise의 poutine 자산 선택, git 저장소가 아닐 때 poutine의 동작)이 이 실행에서 확인됩니다.
  - 선행 작업: T-4
- [x] T-6 (D-5): 매뉴얼과 카탈로그를 갱신합니다.
  - 대상 파일: `actions/security-scan/README.md`, `README.md`
  - 완료 조건: 매뉴얼에 plan D-5의 항목이 모두 있고, 루트 카탈로그에 security-scan 행이 있습니다. 문서에 검증용 저장소 이름을 쓰지 않습니다.
  - 검증 방법: 매뉴얼의 사용 예시와 권한이 `action.yml`과 맞는지 읽어서 확인합니다. 검증용 저장소의 이름이 `README.md`와 `actions/` 아래 어디에도 없는지 검색해서 확인합니다.
  - 선행 작업: T-4
- [x] T-7 (D-4): 별도의 검증용 저장소에서 업로드와 annotation 동작을 확인합니다.
  - 대상: 별도의 검증용 저장소의 검증 브랜치와 PR. 이 레포의 파일은 바꾸지 않습니다.
  - 완료 조건: 검증 PR이 이 변경 브랜치의 커밋 SHA로 액션을 호출하고, PR 본문에 job별 기대 결과 표가 있습니다.
  - 검증 방법: security-scan AC-2(두 범주의 분석 생성), AC-6(실행 성공), AC-8(error annotation과 실행 실패), AC-11(Dependabot PR에서 annotation 표시, 재실행 포함)을 확인합니다. 검증 저장소에 push하는 작업은 실행 전에 확인을 받습니다.
  - 선행 작업: T-5

## analyze 결과

| 점검 | 결과 | 내용 |
| --- | --- | --- |
| 추적 | 통과 | FR-1~FR-10, NFR-1~NFR-3이 D-1~D-4에서 다뤄지고, AC-1, AC-3~AC-10은 T-5, AC-2, AC-6, AC-8, AC-11은 T-7의 검증 방법에 있습니다. D-5, D-6은 T-6, T-5가 구현합니다. |
| 모순 | 통과 | D-3에서 스크립트가 항상 0으로 끝나고 D-4의 마지막 step이 실패를 판정하므로, FR-9의 "다른 검사의 업로드는 계속"과 "실행은 실패"가 함께 성립합니다. |
| 요구사항 충돌 | 통과 | FR-7(발견 항목은 실행 결과에 영향 없음)과 FR-9(도구 오류는 실패)는 zizmor SARIF 모드와 poutine의 종료 코드 구분으로 분리됩니다. FR-10의 성공 종료는 업로드만 건너뛰며 FR-9의 실패 판정과 겹치지 않습니다. |
| 용어 | 통과 | spec의 "설정 분석", "공급망 분석", "기본 설정"이 plan과 tasks에서 zizmor, poutine, `defaults/`의 두 파일로 일관되게 대응합니다. |
| 남은 결정 | 통과 | Q-1, Q-2가 모두 결정 상태입니다. |
| 범위 | 통과 | 이 레포의 정기 검사 워크플로, pre-commit hook, 설정 변경 입력은 어느 작업에도 들어 있지 않습니다. |

## 검수 결과

검사 동작은 PR CI의 `test-security-scan` job(GitHub 호스트 Linux 러너)에서, 업로드와 annotation 동작은 별도의 검증용 저장소의 PR에서 확인했습니다.

| AC | 결과 | 근거 |
| --- | --- | --- |
| security-scan AC-1 | 통과 | `test-security-scan`: zizmor 결과가 워크플로, composite action, Dependabot 설정 세 파일에 모두 있고, poutine injection 결과 1건 |
| security-scan AC-2 | 통과 | 별도의 검증용 저장소 PR의 `scan` job에서 `zizmor`, `poutine` 범주 업로드가 각각 성공하고, 두 도구의 code scanning 체크가 따로 생성됨 |
| security-scan AC-3 | 통과 | `test-security-scan`: 호출 레포에 `zizmor.yml`, `.github/zizmor.yml`이 있어도 template-injection 1건 |
| security-scan AC-4 | 통과 | `test-security-scan`: unpinned-uses가 태그로 참조한 서드파티 액션 줄에만 있음. `$/` 참조와 공식, 자체, SHA 고정 참조는 보고되지 않음 |
| security-scan AC-5 | 통과 | `test-security-scan`: 예외 주석을 단 줄의 template-injection 0건 |
| security-scan AC-6 | 통과 | `test-security-scan`의 실패한 검사 없음, 별도의 검증용 저장소 PR의 `scan` job 성공 |
| security-scan AC-7 | 통과 | `test-security-scan`: impostor 커밋 참조에 impostor-commit 1건 |
| security-scan AC-8 | 통과 | `test-security-scan`: 실패한 검사 `poutine`, `zizmor.sarif`만 생성. 별도의 검증용 저장소 PR의 `scan-tool-error` job이 `poutine 검사가 오류로 끝났습니다` error annotation과 함께 실패하고 `zizmor` 업로드만 성공 |
| security-scan AC-9 | 통과 | `test-security-scan`: `$(touch pwned-name).yml` 파일과 `${{ github.token }}` 내용으로 검사해도 파일이 생성되지 않고 실패한 검사 없음 |
| security-scan AC-10 | 통과 | `test-security-scan`: 로그의 버전 출력이 zizmor 1.33.1, poutine 1.1.7로 `mise.toml`과 같음 |
| security-scan AC-11 | 통과 | 별도의 검증용 저장소의 Dependabot PR에서 `scan` job이 성공하고 업로드 step을 건너뛰며, 발견 항목 warning annotation과 `업로드 생략` notice가 표시됨. 다시 실행해도 같은 결과 |
