---
id: "002"
status: approved
specs: [job-result-aggregation]
clarify: approved
---

# 002 job 결과 집계

## 요약

여러 job의 결과를 job 하나에서 판정하는 composite action을 추가합니다. 소비 레포는 이 job 하나만 required status check로 지정할 수 있습니다.

## 배경과 이유

이 레포와 도메인별 CI 레포에는 PR 검사가 아직 없습니다. PR 게이트를 구성하려면 required status check를 정해야 하는데, 검사 job을 하나씩 등록하면 두 가지 문제가 생깁니다.

- 매트릭스나 조건부 실행으로 job 구성이 바뀔 때마다 브랜치 보호 설정을 함께 고쳐야 합니다.
- GitHub은 건너뛴 job을 통과로 보고하므로, 앞선 job의 실패로 건너뛰어진 job이 머지를 막지 못합니다.

같은 목적의 서드파티 액션(`re-actors/alls-green`)이 있지만, 이 레포의 부품이 PR 게이트의 판정을 외부 배포 주체에 맡기지 않도록 자체 부품으로 둡니다.

## 대상 요구사항

| 기능 | ID | 구분 | 내용 |
| --- | --- | --- | --- |
| job-result-aggregation | FR-1 | 추가 | 결과 맵을 받아 전체 통과 여부로 집계 job의 성공과 실패를 결정 |
| job-result-aggregation | FR-2 | 추가 | `success`는 통과 |
| job-result-aggregation | FR-3 | 추가 | `skipped`는 skip 허용 목록에 있을 때만 통과 |
| job-result-aggregation | FR-4 | 추가 | `failure`, `cancelled`는 실패 허용 목록에 있을 때만 통과 |
| job-result-aggregation | FR-5 | 추가 | 그 밖의 결과는 통과하지 못함 |
| job-result-aggregation | FR-6 | 추가 | 허용 목록의 구분자와 기본값 |
| job-result-aggregation | FR-7 | 추가 | 로그, 실행 요약, error annotation으로 판정 근거 표시 |
| job-result-aggregation | FR-8 | 추가 | 잘못된 결과 맵 입력은 판정 없이 실패 |
| job-result-aggregation | FR-9 | 추가 | 허용 목록에 집계 대상이 아닌 이름이 있으면 경고 후 판정 계속 |
| job-result-aggregation | FR-10 | 추가 | FR-8의 입력 오류나 FR-9의 이름을 집계 job별 PR 코멘트 하나로 안내 |
| job-result-aggregation | FR-11 | 추가 | FR-8과 FR-9에 모두 해당하지 않으면 안내 코멘트 삭제 |
| job-result-aggregation | FR-12 | 추가 | 코멘트 작업은 판정에 영향을 주지 않고, `pull_request` 이벤트에서만 수행 |
| job-result-aggregation | NFR-1 | 추가 | 입력값이 명령으로 실행되거나 해석되지 않음 |
| job-result-aggregation | AC-1 | 추가 | 모두 성공한 경우 검수 |
| job-result-aggregation | AC-2 | 추가 | skip 허용 검수 |
| job-result-aggregation | AC-3 | 추가 | 실패와 취소 허용 검수 |
| job-result-aggregation | AC-4 | 추가 | 두 허용 목록이 서로를 대신하지 않는지 검수 |
| job-result-aggregation | AC-5 | 추가 | 알 수 없는 결과 값 검수 |
| job-result-aggregation | AC-6 | 추가 | 허용 목록 구분자와 미지정 검수 |
| job-result-aggregation | AC-7 | 추가 | 판정 근거 표시 검수 |
| job-result-aggregation | AC-8 | 추가 | 잘못된 결과 맵 입력과 그 안내 코멘트 검수 |
| job-result-aggregation | AC-9 | 추가 | 입력값 인젝션 검수 |
| job-result-aggregation | AC-10 | 추가 | 집계 대상이 아닌 이름의 경고와 판정 검수 |
| job-result-aggregation | AC-11 | 추가 | 재실행 시 안내 코멘트가 하나만 남는지 검수 |
| job-result-aggregation | AC-12 | 추가 | 설정을 고친 뒤 안내 코멘트 삭제 검수 |
| job-result-aggregation | AC-13 | 추가 | 권한이 없거나 PR이 아닌 이벤트에서 판정 유지 검수 |
| job-result-aggregation | AC-14 | 추가 | 집계 job 두 개의 안내 코멘트 구분 검수 |

## 범위에서 제외하는 것

- 이 레포 자체의 PR 게이트 워크플로는 이번 변경에서 만들지 않습니다. lint와 보안 검사 부품을 옮긴 뒤 별도 변경에서 구성합니다.
- 매트릭스 job의 특정 조합만 허용하는 기능은 다루지 않습니다. 매트릭스 job은 `needs`에서 job 하나의 결과로 합쳐져 보이기 때문입니다.
- 브랜치 보호와 ruleset 설정은 소비 레포가 직접 합니다.
- FR-10과 FR-11이 사용할 PR 코멘트 부품은 이 변경에서 만들지 않습니다. 그 부품은 별도 변경에서 추가하고, 이 변경의 구현은 그 부품이 main에 반영된 뒤 진행합니다.

## clarify

### C-1. 한 PR에 집계 job이 여러 개인 경우의 안내 코멘트

- 관점: 범위의 경계
- 답: 안내 코멘트는 집계 job마다 따로 관리합니다. 구분 방법은 Q-3에서 정했습니다.
- 반영: FR-10, FR-11, AC-14 (Q-3)

### C-2. 결과 맵 입력이 잘못되어 판정하지 못한 경우의 안내 코멘트

- 관점: 시나리오의 예외
- 답: FR-8의 경우에도 이전 안내 코멘트를 정리하고, 입력 오류의 원인과 고치는 방법을 담은 안내 코멘트를 남깁니다. 안내 코멘트는 허용 목록의 오류와 결과 맵 입력의 오류를 함께 다룹니다.
- 반영: FR-10, FR-11, FR-12, AC-8

### C-3. 👀 리액션이 달린 이전 안내 코멘트

- 관점: 다른 부품과의 경계
- 답: PR 코멘트 부품의 규칙대로 👀 리액션이 달린 이전 안내 코멘트는 정리하거나 삭제하지 않고 남겨 둡니다. 리뷰어가 일부러 남긴 코멘트를 지키는 규칙과 일관되고, PR 코멘트 부품을 바꾸지 않아도 됩니다.
- 반영: FR-10, FR-11

## 의사결정

### Q-1. 공개 이름 [결정]

- 배경: 액션 디렉터리 이름이 곧 공개 경로이므로, 나중에 바꾸면 breaking change가 됩니다. 같은 목적의 서드파티 액션 `re-actors/alls-green`은 `alls-green`이라는 이름과 `jobs`, `allowed-skips`, `allowed-failures` 입력을 씁니다.
- 선택지:
  - (a) `alls-green`이라는 이름과 같은 입력 이름을 씁니다. `re-actors/alls-green`을 쓰던 사용자는 `uses:` 줄만 바꿔서 옮길 수 있습니다. 서드파티 액션과 이름이 같아서 저장소를 처음 보는 사람이 두 액션을 구분하기 어렵기 때문에 기각했습니다.
  - (b) 동작을 드러내는 새 이름 `check-needs`를 쓰고, 입력 이름은 그대로 둡니다. 서드파티 액션과 구분되며, 옮길 때는 `uses:` 경로를 새 이름으로 바꿔야 합니다. 다른 후보로 `require-jobs`, `jobs-gate`, `aggregate-results`, `all-jobs-passed`를 검토했습니다.
- 결정: (b). `needs` 결과를 검사한다는 동작이 이름에 그대로 드러나고, 서드파티 액션과 구분됩니다.
- 결정 주체: Donghwan Kim

### Q-2. 허용 목록에 집계 대상이 아닌 이름이 있을 때 [결정]

- 배경: 허용 목록에 오타가 있거나, job 이름을 바꾸고 목록을 고치지 않으면, 목록에 집계 대상이 아닌 이름이 남습니다. 이때 허용하려던 job이 실제로는 허용되지 않아 집계 job이 실패할 수 있습니다. `needs`의 결과 맵에는 건너뛴 job을 포함한 모든 집계 대상 job이 항상 들어 있으므로, 정상적인 설정에서는 이런 이름이 생기지 않습니다.
- 선택지:
  - (a) 판정하지 않고 집계 job을 실패시킵니다. 설정 오류를 바로 발견할 수 있지만, 머지를 막는 정도의 오류는 아니라고 보아 기각했습니다.
  - (b) warning annotation을 남기고 판정을 계속합니다. 머지는 막지 않지만, 실행 화면을 열지 않으면 경고를 보지 못할 수 있습니다.
  - (c) (b)에 더해 PR 코멘트로도 알립니다. PR 화면에서 바로 보이며, PR 코멘트 부품이 먼저 필요합니다.
  - (d) 아무것도 표시하지 않고 무시합니다. 허용하려던 job이 실제로 허용되지 않아도 원인을 알기 어려워 기각했습니다.
- 결정: (c). 머지는 막지 않으면서, PR 작성자가 PR 화면에서 설정 오류를 바로 확인할 수 있습니다.
- 결정 주체: Donghwan Kim

### Q-3. 안내 코멘트를 구분하는 key [결정]

- 배경: 워크플로 여러 개가 각자 집계 job을 두는 PR에서 모든 집계 job이 같은 key로 코멘트를 관리하면, 한 집계 job이 다른 집계 job의 안내 코멘트를 고치거나 지웁니다. key를 입력으로 받으면 공개 인터페이스가 늘어납니다.
- 선택지:
  - (a) 호출한 워크플로 파일과 집계 job의 ID로 key를 자동으로 정하고, 입력은 두지 않습니다. 같은 reusable workflow를 한 워크플로에서 두 번 호출하는 경우처럼 워크플로 파일과 job ID가 모두 같은 집계 job끼리만 key가 겹칩니다.
  - (b) (a)에 더해 key를 직접 지정하는 선택 입력을 둡니다. 모든 경우를 구분할 수 있지만 공개 입력이 하나 늘어납니다. 입력은 나중에 추가해도 호환성이 깨지지 않으므로, 필요해질 때 추가하기로 하고 기각했습니다.
  - (c) 항상 같은 key를 씁니다. 가장 단순하지만 집계 job이 둘 이상인 PR에서 서로의 안내 코멘트를 지워 기각했습니다.
- 결정: (a). 일반적인 구성에서는 집계 job마다 코멘트가 구분되며, 공개 입력을 늘리지 않습니다.
- 결정 주체: Donghwan Kim
