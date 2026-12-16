---
id: "002"
status: draft
specs: [job-result-aggregation]
clarify: draft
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
| job-result-aggregation | NFR-1 | 추가 | 입력값이 명령으로 실행되거나 해석되지 않음 |
| job-result-aggregation | AC-1 | 추가 | 모두 성공한 경우 검수 |
| job-result-aggregation | AC-2 | 추가 | skip 허용 검수 |
| job-result-aggregation | AC-3 | 추가 | 실패와 취소 허용 검수 |
| job-result-aggregation | AC-4 | 추가 | 두 허용 목록이 서로를 대신하지 않는지 검수 |
| job-result-aggregation | AC-5 | 추가 | 알 수 없는 결과 값 검수 |
| job-result-aggregation | AC-6 | 추가 | 허용 목록 구분자와 미지정 검수 |
| job-result-aggregation | AC-7 | 추가 | 판정 근거 표시 검수 |
| job-result-aggregation | AC-8 | 추가 | 잘못된 결과 맵 입력 검수 |
| job-result-aggregation | AC-9 | 추가 | 입력값 인젝션 검수 |

## 범위에서 제외하는 것

- 이 레포 자체의 PR 게이트 워크플로는 이번 변경에서 만들지 않습니다. lint와 보안 검사 부품을 옮긴 뒤 별도 변경에서 구성합니다.
- 매트릭스 job의 특정 조합만 허용하는 기능은 다루지 않습니다. 매트릭스 job은 `needs`에서 job 하나의 결과로 합쳐져 보이기 때문입니다.
- 브랜치 보호와 ruleset 설정은 소비 레포가 직접 합니다.

## clarify

## 의사결정

### Q-1. 공개 이름 [미결]

- 배경: 액션 디렉터리 이름이 곧 공개 경로이므로, 나중에 바꾸면 breaking change가 됩니다. 원래 회사 레포에서는 `alls-green`이라는 이름과 `jobs`, `allowed-skips`, `allowed-failures` 입력을 썼고, 이 이름과 입력은 `re-actors/alls-green`과 같습니다.
- 선택지:
  - (a) `alls-green`과 같은 입력 이름을 유지합니다. 이미 `re-actors/alls-green`을 쓰는 사용자는 `uses:` 줄만 바꿔서 옮길 수 있습니다. 대신 서드파티 액션과 이름이 같아서 저장소를 처음 보는 사람이 두 액션을 구분하기 어렵습니다.
  - (b) 동작을 드러내는 새 이름(예: `require-jobs`, `aggregate-jobs`)을 쓰고, 입력 이름은 그대로 둡니다. 서드파티 액션과 구분되지만, 옮길 때 `uses:` 경로를 새 이름으로 바꿔야 합니다.
- 결정:
- 결정 주체:

### Q-2. 허용 목록에 집계 대상이 아닌 이름이 있을 때 [미결]

- 배경: 허용 목록에 오타가 있거나, job 이름을 바꾸고 목록을 고치지 않으면, 목록에 집계 대상이 아닌 이름이 남습니다. `needs`의 결과 맵에는 건너뛴 job을 포함한 모든 집계 대상 job이 항상 들어 있으므로, 정상적인 설정에서는 이런 이름이 생기지 않습니다.
- 선택지:
  - (a) 판정하지 않고 집계 job을 실패시킵니다. 설정 오류를 바로 발견할 수 있고, 정상 설정에서 잘못 실패하는 경우가 없습니다.
  - (b) warning annotation을 남기고 판정을 계속합니다. 머지는 막지 않지만, 경고를 보지 못하면 오래된 항목이 계속 남습니다.
  - (c) 아무것도 표시하지 않고 무시합니다. 원래 회사 레포의 동작입니다. 허용하려던 job이 실제로 허용되지 않아도 원인을 알기 어렵습니다.
- 결정:
- 결정 주체:
