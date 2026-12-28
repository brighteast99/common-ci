---
id: "007"
status: approved
specs: [repo-ci]
clarify: approved
---

# 007 이 레포의 PR 게이트와 정기 보안 검사

## 요약

이 레포의 PR에서 lint, 보안 검사, 부품 테스트를 실행하고 결과를 job 하나로 판정하는 PR 게이트를 추가합니다. main 브랜치의 보안 검사와 개발용 pre-commit 설정, 소비 레포가 PR 게이트를 조립하는 예시도 함께 추가합니다.

## 배경과 이유

이 레포의 PR에서는 부품 테스트만 실행됩니다. 이 레포가 제공하는 lint 액션(change 006)과 보안 검사 액션(change 005)은 정작 이 레포를 검사하지 않습니다. 부품 테스트는 바뀐 부품에 따라 건너뛰므로 개별 job을 required status check로 지정해도 모든 검사가 통과했는지 판정할 수 없습니다.

두 변경의 도구로 이 레포를 검사한 결과는 다음과 같습니다. 보안 검사는 GitHub API를 조회하는 검사를 제외하고 실행했습니다.

| 도구 | 결과 |
| --- | --- |
| actionlint | 오탐 세 종류: `$/` 참조([rhysd/actionlint#711](https://github.com/rhysd/actionlint/issues/711)), `concurrency.queue`([rhysd/actionlint#657](https://github.com/rhysd/actionlint/issues/657)), `create-github-app-token@v3`의 `client-id` 입력([rhysd/actionlint#648](https://github.com/rhysd/actionlint/issues/648)) |
| actionlint | 실제 경고 한 건: 부품 테스트 워크플로의 `run` 블록에서 `pipefail`과 `grep -q`를 함께 사용(SC2337) |
| yamllint, shellcheck, 스키마 검증 | 실패로 처리되는 위반 없음 |
| zizmor | 발견 항목 한 건: Dependabot 설정에 대기 기간(cooldown) 없음 |
| poutine | 참고 수준의 발견 항목 한 건: mise 설치에 사용하는 `jdx/mise-action`의 제작자가 GitHub 인증을 받지 않음 |

회사 레포에서는 레포마다 PR 게이트 워크플로를 직접 두고 공통 레포의 액션을 job으로 조립했으며, 공통 레포의 문서가 조립 방법을 안내했습니다.

## 대상 요구사항

| 기능 | ID | 구분 | 내용 |
| --- | --- | --- | --- |
| repo-ci | FR-1 | 추가 | PR에서 lint와 보안 검사 실행 |
| repo-ci | FR-2 | 추가 | 바뀐 부품의 테스트만 실행 |
| repo-ci | FR-3 | 추가 | 게이트나 테스트의 정의가 바뀌면 모든 부품 테스트 실행 |
| repo-ci | FR-4 | 추가 | 집계 job의 판정 |
| repo-ci | FR-5 | 추가 | 건너뛴 부품 테스트의 처리 |
| repo-ci | FR-6 | 추가 | 같은 PR의 이전 실행 취소 |
| repo-ci | FR-7 | 추가 | 쓰기 권한이 없는 PR의 처리 |
| repo-ci | FR-8 | 추가 | main 반영 시 보안 검사 |
| repo-ci | FR-9 | 추가 | main의 주간 보안 검사 |
| repo-ci | FR-10 | 추가 | 개발용 훅 |
| repo-ci | FR-11 | 추가 | 확인된 오탐만 lint 예외로 지정 |
| repo-ci | FR-12 | 추가 | lint 예외의 적용 범위 제한 |
| repo-ci | FR-13 | 추가 | 자동 갱신의 대기 기간 |
| repo-ci | FR-14 | 추가 | 소비 레포용 조립 예시 |
| repo-ci | NFR-1 | 추가 | job별 최소 권한 |
| repo-ci | NFR-2 | 추가 | 개발용 훅의 지원 환경 |
| repo-ci | AC-1 | 추가 | 문서만 바꾼 PR 검수 |
| repo-ci | AC-2 | 추가 | 부품별 변경 판정 검수 |
| repo-ci | AC-3 | 추가 | 모든 부품 테스트 실행 조건 검수 |
| repo-ci | AC-4 | 추가 | 실패 판정 검수 |
| repo-ci | AC-5 | 추가 | 이전 실행 취소 검수 |
| repo-ci | AC-6 | 추가 | Dependabot PR 검수 |
| repo-ci | AC-7 | 추가 | main 반영 시 보안 검사 검수 |
| repo-ci | AC-8 | 추가 | 주간 보안 검사 검수 |
| repo-ci | AC-9 | 추가 | 개발용 훅 검수 |
| repo-ci | AC-10 | 추가 | 레포 전체의 lint 통과와 예외 근거 검수 |
| repo-ci | AC-11 | 추가 | lint 예외의 적용 범위 검수 |
| repo-ci | AC-12 | 추가 | 자동 갱신의 대기 기간 검수 |
| repo-ci | AC-13 | 추가 | 조립 예시 검수 |
| repo-ci | AC-14 | 추가 | 최소 권한 검수 |

## 범위에서 제외하는 것

- 소비 레포가 호출하는 PR 게이트 워크플로는 제공하지 않습니다(Q-1).
- ruleset은 바꾸지 않습니다. 집계 job을 required status check로 지정하는 작업은 이 변경을 main에 반영한 뒤 별도로 합니다. 그전까지는 집계 job이 실패해도 merge가 막히지 않습니다.
- 보안 발견 항목만으로는 PR 게이트가 실패하지 않습니다. 발견 항목으로 merge를 막는 code scanning 규칙은 ruleset 설정이므로 다루지 않습니다.
- 커밋 메시지 검사(convention-check), 오타 검사(typos), 시크릿 검사(gitleaks)는 각각 별도 변경에서 옮깁니다. 회사 레포의 훅 테스트 워크플로는 커밋 메시지, 오타, 시크릿 검사 훅을 대상으로 하므로 함께 제외합니다.
- lint 액션과 보안 검사 액션의 동작은 바꾸지 않습니다.

## clarify

### C-1. `jdx/mise-action`에 대한 공급망 분석 발견 항목의 처리

- 관점: 판정 기준
- 답: 보안 검사의 기본 설정은 바꾸지 않고, code scanning에서 알림을 닫아 처리합니다. 이 발견 항목(poutine의 `github_action_from_unverified_creator_used`, 심각도 note)은 제작자가 인증 목록에 없다는 사실만 알리며, 해당 액션은 전체 커밋 SHA로 고정되어 있습니다. 기본 설정은 소비 레포에도 적용되므로, 이 레포에만 해당하는 판단을 넣지 않습니다. `actions/setup-mise/action.yml`에서 해당 줄의 위치가 바뀌면 알림이 다시 열릴 수 있습니다. 알림은 이 변경을 main에 반영한 뒤 닫습니다.
- 반영: 변경 없음

### C-2. 소비 레포용 조립 예시의 위치

- 관점: 범위의 경계
- 답: `actions/check-needs/README.md`의 집계 job 예시를 lint, 보안 검사, 자체 테스트를 포함한 PR 게이트 예시로 확장하고, 루트 `README.md`에서 링크합니다. 루트 `README.md`에 직접 넣는 안은 레포 소개와 부품 목록만 두는 문서 규칙에 예외가 필요하고, `.github/workflows/README.md`에 넣는 안은 게이트도 호출해서 쓰는 워크플로로 오해할 수 있어 고르지 않았습니다.
- 반영: 변경 없음(FR-14의 문서 위치만 정함)

## 의사결정

### Q-1. PR 게이트와 보안 검사 워크플로의 제공 범위 [결정]

- 배경: 릴리스한 reusable workflow의 입력과 job 구성은 공개 계약이 됩니다. 소비 레포의 자체 테스트 job은 reusable workflow 안의 집계 job이 판정할 수 없습니다.
- 선택지:
  - (a) 이 레포 전용 CI로 만들고, 소비 레포가 게이트를 조립하는 예시를 문서로 제공합니다. 공개 계약은 늘지 않고, 소비 레포가 워크플로를 직접 관리합니다.
  - (b) 이 레포 전용 CI로만 만듭니다. 소비 레포는 액션별 매뉴얼을 보고 게이트를 직접 구성해야 합니다.
  - (c) 소비 레포가 호출하는 공개 reusable workflow로 만듭니다. 소비 레포의 설정은 짧아지지만, 자체 테스트가 있는 레포는 집계 job을 하나 더 두어야 합니다.
- 결정: (a). 필요한 검사가 레포마다 달라 게이트의 구성을 하나로 고정하기 어렵고, 조립에 필요한 액션은 이미 공개되어 있습니다. 조립할 때 지켜야 할 조건은 예시로 안내할 수 있습니다.
- 결정 주체: Donghwan Kim
