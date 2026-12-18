---
id: "005"
plan: ./plan.md
status: draft
analyze: pending
---

# 005 워크플로 보안 검사 작업 목록

클라우드 작업 환경은 외부 GitHub 릴리스를 내려받을 수 없으므로, 도구를 실제로 실행하는 검증은 PR의 CI(`test-security-scan` job)에서 합니다. 클라우드에서는 정적 검사(shellcheck, actionlint, node 단위 테스트)만 실행합니다.

- [ ] T-1 (D-1, D-2): 도구 버전과 기본 설정을 추가합니다.
  - 대상 파일: `mise.toml`, `defaults/.zizmor.yml`, `defaults/.poutine.yml`
  - 완료 조건: `mise.toml`에 zizmor(`aqua:`)와 poutine(`github:`, 윗줄에 백엔드를 바꾼 이유 주석)이 있습니다. 두 기본 설정이 plan D-2의 내용과 같습니다.
  - 검증 방법: 파일을 읽어 plan D-1, D-2와 대조합니다. 실제 적용은 T-5의 CI에서 확인합니다(security-scan AC-3, AC-4, AC-10).
  - 선행 작업: 없음
- [ ] T-2 (D-3): 검사 스크립트를 작성합니다.
  - 대상 파일: `scripts/security-scan/scan.sh`
  - 완료 조건: plan D-3의 호출 형식, 버전 출력, 두 도구의 독립 실행, 실패한 도구의 SARIF 삭제, `failed` 출력을 구현합니다. 스크립트는 항상 0으로 끝납니다.
  - 검증 방법: shellcheck가 경고를 내지 않습니다. 실제 실행은 T-5의 CI에서 확인합니다.
  - 선행 작업: T-1
- [ ] T-3 (D-4): annotation 변환 스크립트와 단위 테스트를 작성합니다.
  - 대상 파일: `actions/security-scan/annotate.js`, `tests/security-scan/annotate.test.js`
  - 완료 조건: SARIF에서 annotation 목록(파일, 시작 줄, 끝 줄, 제목, 메시지)을 만드는 순수 함수와, 그 목록과 전체 발견 항목 수를 `core.warning`, `core.notice`로 출력하는 함수가 있습니다. 위치 정보가 없는 결과와 결과가 없는 SARIF도 처리합니다.
  - 검증 방법: `node --test tests/security-scan/`가 통과합니다.
  - 선행 작업: 없음
- [ ] T-4 (D-4): 액션을 작성합니다.
  - 대상 파일: `actions/security-scan/action.yml`
  - 완료 조건: plan D-4의 일곱 step이 순서대로 있고, 입력과 출력이 없습니다. 표현식 값은 `env`로만 셸에 전달합니다.
  - 검증 방법: actionlint에서 `$/` 형식에 대한 오류 외에 보고가 없습니다. `grep -n '\${{' actions/security-scan/action.yml`의 결과가 `env`, `with`, `if` 줄에만 있습니다.
  - 선행 작업: T-2, T-3
- [ ] T-5 (D-6): 통합 테스트와 CI job을 추가합니다.
  - 대상 파일: `tests/security-scan/run.sh`, `tests/security-scan/check.js`, `tests/security-scan/fixtures/*`, `.github/workflows/internal-test-actions.yml`
  - 완료 조건: 테스트 스크립트가 plan "검증 방법"의 AC-1, AC-3, AC-4, AC-5, AC-6, AC-7, AC-8, AC-9, AC-10 시나리오를 임시 git 저장소에서 실행하고, 실패한 AC 이름을 출력한 뒤 0이 아닌 코드로 끝납니다. 픽스처 파일은 `action.yml` 이름이나 `.github/workflows/` 경로에 두지 않습니다. CI의 `security-scan` 플래그와 `test-security-scan` job이 plan D-6대로 있습니다.
  - 검증 방법: PR의 CI에서 `test-security-scan` job이 성공합니다. 위 AC를 GitHub 호스트 Linux 러너에서 확인합니다. plan의 미확인 사항(poutine의 `$/` 처리, mise의 poutine 자산 선택, git 저장소가 아닐 때 poutine의 동작)이 이 실행에서 확인됩니다.
  - 선행 작업: T-4
- [ ] T-6 (D-5): 매뉴얼과 카탈로그를 갱신합니다.
  - 대상 파일: `actions/security-scan/README.md`, `README.md`
  - 완료 조건: 매뉴얼에 plan D-5의 항목이 모두 있고, 루트 카탈로그에 security-scan 행이 있습니다. 문서에 검증용 저장소 이름을 쓰지 않습니다.
  - 검증 방법: 매뉴얼의 사용 예시와 권한이 `action.yml`과 맞는지 읽어서 확인합니다. `grep -rn 'test-repository' README.md actions/`의 결과가 없습니다.
  - 선행 작업: T-4
- [ ] T-7 (D-4): 별도의 검증용 저장소에서 업로드와 annotation 동작을 확인합니다.
  - 대상: 별도의 검증용 저장소의 검증 브랜치와 PR. 이 레포의 파일은 바꾸지 않습니다.
  - 완료 조건: 검증 PR이 이 변경 브랜치의 커밋 SHA로 액션을 호출하고, PR 본문에 job별 기대 결과 표가 있습니다.
  - 검증 방법: security-scan AC-2(두 범주의 분석 생성), AC-6(실행 성공), AC-8(error annotation과 실행 실패), AC-11(Dependabot PR에서 annotation 표시, 재실행 포함)을 확인합니다. 검증 저장소에 push하는 작업은 실행 전에 확인을 받습니다.
  - 선행 작업: T-5
