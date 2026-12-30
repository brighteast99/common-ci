---
id: "012"
status: approved
specs: [secret-detection, repo-ci]
clarify: draft
---

# 012 시크릿 검사

## 요약

커밋할 변경에서 토큰이나 비밀번호 같은 시크릿을 찾아 커밋을 중단하는 pre-commit hook을 추가합니다. 이 레포의 개발용 훅에도 같은 검사를 적용합니다.

## 배경과 이유

공개 레포에 push한 시크릿은 커밋을 지워도 이미 복제되었을 수 있으므로 폐기하고 다시 발급해야 합니다. 지금 제공하는 훅은 문법, 스키마, 오타만 검사하므로 시크릿이 포함된 커밋을 막지 못합니다.

## 대상 요구사항

| 기능 | ID | 구분 | 내용 |
| --- | --- | --- | --- |
| secret-detection | FR-1 | 추가 | stage한 변경의 시크릿 검사 |
| secret-detection | FR-2 | 추가 | 검사하지 않는 내용 |
| secret-detection | FR-3 | 추가 | 발견 위치 표시 |
| secret-detection | FR-4 | 추가 | 시크릿 값 가림 |
| secret-detection | FR-5 | 추가 | 소비 레포의 gitleaks 설정 적용 |
| secret-detection | FR-6 | 추가 | 기본 규칙을 상속하지 않는 설정의 실패 처리 |
| secret-detection | FR-7 | 추가 | 한 줄 예외 |
| secret-detection | FR-8 | 추가 | 발견 항목 단위의 예외 |
| secret-detection | NFR-1 | 추가 | 도구 버전 고정 |
| secret-detection | NFR-2 | 추가 | 지원 환경 |
| secret-detection | NFR-3 | 추가 | 개발자 환경 설정의 영향 차단 |
| secret-detection | AC-1 | 추가 | 탐지, 위치 표시, 값 가림 검수 |
| secret-detection | AC-2 | 추가 | stage 여부에 따른 결과 검수 |
| secret-detection | AC-3 | 추가 | 이미 커밋한 시크릿의 제외 검수 |
| secret-detection | AC-4 | 추가 | 경로 예외 검수 |
| secret-detection | AC-5 | 추가 | 규칙 해제와 추가 검수 |
| secret-detection | AC-6 | 추가 | 상속 누락의 실패와 안내 검수 |
| secret-detection | AC-7 | 추가 | 한 줄 예외 검수 |
| secret-detection | AC-8 | 추가 | 발견 항목 단위의 예외 검수 |
| secret-detection | AC-9 | 추가 | 도구 버전과 지원 환경 검수 |
| secret-detection | AC-10 | 추가 | 개발자 환경 설정의 영향 차단 검수 |
| repo-ci | FR-10 | 수정 | 개발용 훅에 시크릿 훅 추가 |
| repo-ci | AC-2 | 수정 | 도구 실행 헬퍼를 사용하는 테스트에 시크릿 검사 추가 |
| repo-ci | AC-9 | 수정 | 시크릿이 있는 커밋의 중단 검수 |

## 범위에서 제외하는 것

- CI에서 실행하는 시크릿 검사는 제공하지 않습니다(Q-2). lint 액션에도 시크릿 훅을 포함하지 않습니다.
- Betterleaks로 전환하는 작업은 Betterleaks v2가 안정화된 뒤 별도 변경에서 다룹니다(Q-1).
- 소비 레포가 설정으로 기본 규칙의 일부를 끄는 것은 막지 않습니다(Q-3).
- lock 파일의 예외를 따로 두지 않습니다. 주요 lock 파일은 gitleaks의 기본 규칙이 이미 제외합니다. 기본 규칙에 없는 `uv.lock`과 `.terraform.lock.hcl`은 실제 파일 26개를 검사했을 때 오탐이 없었습니다.

## clarify

아직 진행하지 않았습니다.

## 의사결정

### Q-1. 검사 도구 [결정]

- 배경: gitleaks의 README는 기능 개발을 끝냈고 앞으로 보안 패치만 배포한다고 안내합니다. 개발자는 후속 도구인 Betterleaks를 개발하고 있습니다. 훅의 이름과 예외 설정의 형식은 공개 계약입니다. 두 도구 모두 aqua 레지스트리에 있습니다.
- 선택지:
  - (a) gitleaks 8.30.1: staged 변경을 검사하는 옵션과 레포의 설정 파일을 지원합니다. 새로운 토큰 형식의 탐지 규칙은 추가되지 않을 가능성이 높습니다.
  - (b) Betterleaks 2.0.3: 개발이 활발합니다. 2026-12-16에 배포된 버전이며, 레포의 설정 파일을 자동으로 읽지 않으므로 훅이 설정을 찾아 전달해야 합니다.
  - (c) Betterleaks 1.10.1: 명령 옵션이 gitleaks와 같습니다. v2와 명령과 옵션이 달라 v2로 옮길 때 다시 고쳐야 합니다.
- 결정: (a). 필요한 기능이 모두 동작합니다. Betterleaks v2가 안정화되면 (b)로 전환합니다.
- 결정 주체: Donghwan Kim

### Q-2. 검사를 제공하는 범위 [결정]

- 배경: 훅은 staged 변경만 검사합니다. CI에는 staged 변경이 없으므로 lint 액션에 훅을 그대로 포함하면 아무것도 검사하지 않고 통과합니다. GitHub의 push protection은 공개 레포에 push하는 사용자에게 기본으로 적용되지만, 개인 계정의 비공개 레포에서는 사용할 수 없습니다.
- 선택지:
  - (a) pre-commit hook만 제공합니다. 훅을 설치하지 않았거나 건너뛴 커밋은 push protection으로 보완합니다. push protection을 사용할 수 없는 비공개 레포에서는 보완 수단이 없습니다.
  - (b) CI용 액션도 함께 제공합니다. 훅을 건너뛴 변경도 찾지만, 이미 push한 뒤이므로 유출을 막지는 못합니다. 액션의 인터페이스와 검사 대상을 추가로 정해야 합니다.
- 결정: (a). 시크릿은 push하기 전에 막아야 의미가 있고, 이 역할은 훅과 push protection이 나누어 맡습니다.
- 결정 주체: Donghwan Kim

### Q-3. 소비 레포의 설정을 적용하는 방식 [결정]

- 배경: gitleaks는 레포의 `.gitleaks.toml`을 읽습니다. 이 파일에 기본 규칙을 상속하는 설정(`[extend]`의 `useDefault = true`)이 없으면 기본 규칙이 모두 빠져, 시크릿이 있어도 오류 없이 통과합니다.
- 선택지:
  - (a) 설정을 그대로 허용하고, 기본 규칙을 상속하지 않는 설정이면 훅이 실패합니다. gitleaks를 직접 실행할 때도 같은 규칙이 적용되고, 레포가 특정 규칙을 끌 수 있습니다.
  - (b) 훅이 기본 규칙을 자동으로 상속시키고, 설정에 `[extend]`가 있으면 실패합니다. 레포는 예외만 적으면 되고 기본 규칙을 끌 수 없지만, gitleaks를 직접 실행하면 훅과 결과가 다릅니다.
  - (c) 설정을 그대로 허용하고 확인하지 않습니다. 상속 설정을 빠뜨려도 드러나지 않습니다.
- 결정: (a). 개인 작업에서는 실수를 막는 정도로 충분하므로, 규칙을 끄지 못하게 강제하지 않습니다.
- 결정 주체: Donghwan Kim
