---
title: "AI 개발 방법론 4종 비교: BMAD Method vs MoAI-ADK vs GitHub Spec Kit vs Get Shit Done"
date: 2026-02-26
tags:
  - AI
  - agent
  - workflow
  - BMAD
  - MoAI-ADK
  - spec-kit
  - GSD
  - Agentic-AI
  - Claude-Code
  - development-methodology
  - vibe-coding
  - context-engineering
draft: false
enableToc: true
description: BMAD Method, MoAI-ADK, GitHub Spec Kit, Get Shit Done의 작업 방식과 비용, 사용자 평가를 비교하고 팀 규모와 작업 성격에 따른 선택 기준을 정리한다.
summary: "AI 코딩 에이전트에 스펙, 역할, 검증 절차를 부여하는 도구 네 가지를 비교한다. Spec Kit은 스펙 문서, BMAD Method는 역할별 에이전트, MoAI-ADK는 품질 검증과 문서 동기화, Get Shit Done은 컨텍스트 격리에 무게를 둔다. 각 도구의 워크플로우와 실사용 후기, 공통 약점인 토큰 소비와 문서 검토 부담을 다룬다."
published: 2026-02-26
modified: 2026-12-23
---

## 비교 대상과 결론

AI 코딩 에이전트에게 채팅으로 기능을 하나씩 시키다 보면 요구사항이 빠지고, 세션이 바뀔 때 맥락이 끊긴다. 이 문제를 스펙과 절차로 줄이려는 도구 네 가지를 비교했다. 팀 단위 개발과 감사 추적에는 BMAD Method, Claude Code 중심의 장기 프로젝트에는 MoAI-ADK, 여러 AI 도구를 함께 쓰는 팀에는 GitHub Spec Kit, 솔로 개발자에게는 Get Shit Done(GSD)이 맞는다. 작은 수정이나 단순한 프로젝트라면 넷 다 과하고, 에이전트의 Plan Mode로 충분하다는 의견이 많다.

| 프로젝트 | 주체 | GitHub 스타 | 라이선스 | 중점 |
|---|---|---|---|---|
| [BMAD Method](https://github.com/bmad-code-org/BMAD-METHOD) | 커뮤니티 | 38k | MIT | 역할별 에이전트의 애자일 협업 |
| [MoAI-ADK](https://github.com/modu-ai/moai-adk) | modu-ai (한국) | 841 | GPL-3.0 | 스펙 우선, 품질 검증 |
| [GitHub Spec Kit](https://github.com/github/spec-kit) | GitHub 공식 | 72k | MIT | 스펙 주도 개발(SDD) |
| [Get Shit Done](https://github.com/gsd-build/get-shit-done) | 개인 (Lex Christopherson) | 35k | MIT | 경량 컨텍스트 엔지니어링 |

> [!note] 2026년 12월 기준 변경 사항
> 본문의 수치와 명령은 2026년 2~3월에 정리한 것이다. 이후 네 프로젝트 모두 크게 바뀌었으므로 설치 전에 저장소를 확인해야 한다.
>
> - GSD: 원래 저장소와 GSD-2 저장소가 모두 보관 처리됐고, 개발은 [GSD Core](https://github.com/open-gsd/gsd-core)와 [GSD Pi](https://github.com/open-gsd/gsd-pi)로 옮겨 갔다.
> - MoAI-ADK: [v4에서 Rust로 다시 작성](https://github.com/modu-ai/moai-adk)됐고 라이선스가 Apache-2.0으로 바뀌었다. 본문은 Go로 작성된 이전 세대를 다룬다.
> - Spec Kit: [v1.5.1](https://github.com/github/spec-kit/releases/tag/v1.5.1)까지 나왔고, 버그 수정과 아이디어 평가 절차가 추가됐다.
> - BMAD Method: [v7.2.1](https://github.com/bmad-code-org/BMAD-METHOD/releases/tag/v7.2.1)까지 나왔고, 작은 변경은 기획 단계 없이 바로 구현으로 넘긴다.

## 상황별 선택 기준

| 도구 | 맞는 경우 | 맞지 않는 경우 |
|---|---|---|
| BMAD Method | PM, 아키텍트, 개발자로 역할이 나뉜 팀. 금융, 의료처럼 감사 가능한 산출물이 필요한 업종. 비즈니스 로직 추적이 중요한 레거시 현대화 | 탐색적 프로젝트, 토큰 예산이 작은 경우 |
| MoAI-ADK | Claude Code를 주 도구로 쓰는 개발자. 코드와 문서를 수개월간 맞춰야 하는 프로젝트. 테스트가 부족한 기존 코드의 점진적 개선. 한국어 문서가 필요한 경우 | Claude Code 외의 도구를 쓰는 경우, 공개된 사용 후기가 도입 근거로 필요한 경우 |
| Spec Kit | 특정 AI 도구에 종속되지 않으려는 팀. 코드보다 스펙 단계에서 합의하고 검토하려는 팀. 신규 프로젝트의 초기 설계 | 빠른 반복이 중요한 작은 기능, 마크다운 검토에 시간을 쓰기 어려운 경우 |
| GSD | 솔로 개발자나 소규모 팀. 긴 작업에서 컨텍스트 품질 저하를 겪는 경우. 직접 코드를 쓰지 않는 사용자 | 단순한 프로젝트, 구독 한도가 빠듯한 경우, 내부 동작을 세밀하게 통제하려는 경우 |

## 작업 방식 비교

네 도구 모두 요구사항을 문서로 옮긴 뒤 구현하지만, 가장 공들이는 단계가 다르다. Spec Kit은 구현 전 문서, BMAD는 단계 사이의 인계, GSD는 구현 중의 컨텍스트, MoAI-ADK는 구현 후의 검증과 동기화에 무게를 둔다.

```mermaid
flowchart TB
    A[요구사항] --> B[스펙과 계획]
    B --> C[구현]
    C --> D[검증과 문서 동기화]
    S([Spec Kit: 단계별 스펙 문서]) -.-> B
    M([BMAD: 단계마다 역할별 에이전트]) -.-> A
    M -.-> B
    M -.-> C
    G([GSD: 작업마다 새 컨텍스트]) -.-> C
    K([MoAI-ADK: 품질 기준과 Sync]) -.-> D
```

| | BMAD | MoAI-ADK | Spec Kit | GSD |
|---|---|---|---|---|
| 단계 | 4단계 | 3단계와 반복 루프 | 6단계 | 6단계 (웨이브 실행) |
| 자동화 | 중간 (에이전트 조율) | 높음 (Alfred, 루프) | 낮음 (단계별 수동 진행) | 높음 (서브 에이전트 병렬) |
| 산출물 | YAML 워크플로우, 코드 | SPEC, MX 주석, 코드 | Constitution, Spec, Plan, Tasks, 코드 | `.planning/`, XML 계획, 코드 |
| 세션 간 맥락 | 에이전트별 분리 | SPEC과 MX 태그로 복원 | 단계별 문서로 재개 | 서브 에이전트 격리, `STATE.md` |
| 에이전트 구성 | 12개 이상 페르소나 | 전문 에이전트 20개 | 없음 | 리서처, 플래너, 실행기, 검증기 |
| 지원 AI 도구 | Claude Code 등 | Claude Code 전용 | 17개 이상 | 6개 이상 |
| 비용 | 높음 | 역할별 모델 분리로 절감 | 연결한 도구에 따라 다름 | 높음 (오케스트레이션과 구현 약 4:1) |
| 구현 언어 | JavaScript | Go | Python | JavaScript (v1), TypeScript (v2) |
| 성숙도 | 높음 (v6, 23개 릴리즈) | 중간 | 낮음 (v0.1.4, 실험적) | 중간 (v1.26, 공개 3개월) |

## BMAD Method: 역할별 에이전트와 문서 인계

BMAD는 *Breakthrough Method for Agile AI-Driven Development*의 약자다. 2024년 초 개인 프로젝트로 시작해 컨트리뷰터 118명이 참여하는 프레임워크로 커졌고, 정리 시점의 버전은 v6.0.3이다.

> "AI가 대신 생각하게 만드는 것이 아니라, AI를 전문 협업자로서 구조화된 프로세스를 통해 당신의 최선을 끌어내도록 한다."

PM, 아키텍트, 개발자, UX 디자이너, QA 등 12개 이상의 페르소나가 분석, 기획, 설계, 구현 단계를 나눠 맡는다. 단계는 YAML 워크플로우 파일로 정의되고, 앞 단계의 문서를 다음 에이전트가 넘겨받는다. "Party Mode"를 켜면 여러 에이전트가 한 세션에서 함께 대화한다.

```bash
npx bmad-method install
```

Node.js v20 이상이 필요하고 CI/CD용 비대화형 설치도 지원한다. 핵심 워크플로우 34개 이상을 담은 BMad Method(BMM) 외에 다음 모듈이 있다.

- BMad Builder(BMB): 커스텀 에이전트 생성
- Test Architect(TEA): 위험 기반 테스트 전략
- Game Dev Studio(BMGD): 게임 개발
- Creative Intelligence Suite(CIS): 디자인 싱킹

PRD와 아키텍처 문서가 Git에 남으므로 AI가 임의로 동작을 만들어 낼 여지가 줄고, 규제 업종의 추적 자료로도 쓸 수 있다. 대신 CLI 명령, YAML 설정, 6~7개 역할의 인계 순서를 익혀야 한다. 에이전트마다 많은 컨텍스트를 넣기 때문에 초기 버전에서 월 API 비용이 \$847에 달한 사례도 있었다.

앞 단계의 오류를 뒤 에이전트가 잡지 못하는 경우도 있다. 에이전트들이 협력해 잘못된 인증 기능을 만들고 완료로 표시한 사례가 보고됐다. 문서가 있다고 해서 사람의 단계별 검토를 생략할 수는 없다.

## MoAI-ADK: 품질 검증과 문서 동기화

### 개발 배경

MoAI-ADK를 만든 Goos Kim([goos.kim](https://goos.kim))은 2024년 초 와디즈에서 GPT 기반 서비스 "모두의 사주"를 개발하다 3주 만에 API 비용 약 \$500를 썼다. 코드가 엉키고, 문서가 코드와 어긋나고, 컨텍스트 윈도우가 소진되면 작업 맥락이 사라지는 문제도 겪었다. 이후 약 6개월간 TDD, DDD, 스펙 문서 방식을 AI 에이전트에 적용해 보고 MoAI-ADK를 만들었다.

처음에는 73,000줄짜리 Python 프레임워크였으나 Go 34,220줄로 다시 작성해 단일 바이너리로 배포했다. 시작 시간은 약 800ms에서 5ms로 줄었다. 18개 프로그래밍 언어와 16개 Claude Code 훅 이벤트를 지원하고, Playwright를 연동해 UX까지 검증한다.

> "바이브 코딩의 목적은 빠른 생산성이 아니라 코드 품질이다."

> "LLM은 거의 다 똑같은 것 같아요. 제일 중요한 건 사용자의 프롬프트가 문제지, 컨텍스트가 문제지, LLM의 성능은 이미 믿고 맡길 정도에 와 있다."

모델 선택보다 컨텍스트의 품질이 결과를 좌우한다고 보기 때문에, 구현 전에 범위를 좁히는 데 공을 들인다. Goos Kim은 라이브 스트림에서 이렇게 설명했다.

> "얘네들 범위를 정해 주지 않으면 막 중구난방이고 그냥 확률적으로 나오는 거니까. '이거 안 돼, 저거 안 돼' 다 막아 놓고 '요렇게만 해야 돼' 라고 하면 딱 그것만 바라보고 진행한다."

### Plan, Run, Sync 순환

`moai project`로 프로젝트를 분석한 뒤 Plan, Run, Sync를 반복한다. 스펙은 EARS(Easy Approach to Requirements Syntax) 형식으로 쓴다. 프로젝트 측은 스펙 우선 방식이 재작업을 90% 줄인다고 주장한다.

```bash
moai project      # 프로젝트 분석, TDD/DDD 자동 선택, SPEC 폴더 생성
/moai:1-plan      # manager-spec이 .moai/specs/에 EARS 명세서 생성
/moai:2-run       # LSP 품질 게이트와 함께 구현 실행
/moai:3-sync      # 코드 ↔ 스펙 ↔ MX 주석 3방향 동기화 + Git 자동화
/moai:alfred      # 전체 자동화 (세 단계 병렬 실행)
```

Sync 단계가 다른 도구와의 차이다. 개발 중 DB 키가 UUID에서 시퀀스 번호로 바뀌면 Sync가 코드를 분석해 스펙 문서와 MX 주석을 고친다. 구현이 스펙과 달라졌을 때 변경 내용이 다음 계획에 반영되는 구조다.

```mermaid
flowchart TB
    P[Plan: EARS 스펙 작성] --> R[Run: 구현과 품질 검사]
    R --> Y[Sync: 코드 변경 분석]
    Y -->|스펙과 MX 주석 갱신| P
```

`/moai:alfred`와 `moai loop`를 함께 쓰면 스펙이 모두 완료될 때까지 무인으로 반복 실행할 수 있다.

### TDD와 DDD 자동 선택

`moai project`가 코드베이스를 분석해 개발 방식을 정한다.

| 상황 | 방식 | 이유 |
|---|---|---|
| 신규 프로젝트 | TDD | 실패하는 테스트를 먼저 작성해 맥락을 세션 안에 유지 |
| 기존 프로젝트 (커버리지 10% 미만) | DDD | 수백 개 파일의 테스트를 다시 쓰는 것은 비효율적 |

DDD는 ANALYZE, PRESERVE, IMPROVE 순서로 기존 동작을 보존하며 고치는 방식이다. TDD에서는 AI가 구현 대신 테스트를 고쳐 통과시키는 문제가 생길 수 있어 3~4중 지침으로 막고, Sync 단계에서 한 번 더 검사한다.

### 에이전트와 품질 기준

오케스트레이터인 Alfred SuperAgent가 요청을 분석해 20개 에이전트에 나눠 주고, 최대 10개를 병렬로 실행한다.

| 계층 | 수 | 역할 |
|---|---|---|
| Manager | 7 | 스펙, DDD, 문서, 품질, Git, 프로젝트 초기화, 아키텍처 전략 |
| Expert | 9 | 백엔드, 프론트엔드, 보안, DevOps, 디버깅, 테스팅, 리팩토링, 성능, UI/UX |
| Builder | 4 | 에이전트, 슬래시 커맨드, 스킬, 플러그인 생성 |

`moai --solo`는 현재 Claude Code 세션의 서브 에이전트로 동작하고, `moai --team`은 독립된 Claude Code 인스턴스를 병렬로 실행한다. 프론트엔드와 백엔드를 동시에 개발할 때는 Team 모드가 맞는다.

결과물에는 TRUST 5 기준을 적용한다.

| 기준 | 내용 |
|---|---|
| Testable | 단위/통합 테스트, 커버리지 ≥85% |
| Readable | 린팅(ruff), 네이밍 컨벤션, 문서화 |
| Unified | 코드 포맷팅 일관성 |
| Secured | bandit, AST-grep 보안 스캔 |
| Trackable | 버전 컨트롤 통합, SPEC 추적, 진단 로깅 |

### 토큰과 비용 관리

함수와 파일 상단에 에이전트용 주석인 `@MX` 태그를 자동으로 넣는다. 에이전트는 전체 코드를 읽는 대신 태그를 검색해 파일 간 관계를 파악한다. 태그는 16개 언어를 지원한다. 스킬은 500토큰 이내의 참조 문서로, 필요할 때만 로드한다. 사내 라이브러리 사용법을 스킬로 추가하거나 MCP를 스킬로 바꿔 토큰을 줄일 수 있다.

모델도 역할별로 나눈다.

| 모델 | 용도 |
|---|---|
| Opus | 스펙 작성, 아키텍처 판단 |
| Sonnet | 일반 코딩 |
| Haiku | 탐색, 배시 작업 등 단순 처리 |
| GLM 4.7 | 팀 모드의 Worker |

CG 모드에서는 Leader가 Claude로 판단하고 Worker가 GLM으로 실행해 Claude Code 구독 한도를 아낀다. Goos Kim은 비용 관리를 이렇게 본다.

> "앞으로 회사들의 IT 경쟁력은 토큰 사용량에 비례할 것이다. 스타트업은 토큰을 얼마나 효율화하느냐가 기술력에 비례한다."

세션이 끊기면 프로젝트 문서, 스택 문서, 요구사항 문서를 새 세션에서 읽어 이어 간다. Auto Compact에 맡기기보다 수동 compact나 export 후 서브 에이전트가 맥락을 추출하는 방식을 권장한다.

## GitHub Spec Kit: 구현 전 스펙 문서

Spec Kit은 GitHub이 2025년 9월에 공개한 오픈소스 툴킷이다. 정리 시점의 버전은 v0.1.4이며 GitHub Copilot, Claude Code, Cursor, Windsurf, Gemini CLI 등 17개 이상의 AI 코딩 에이전트와 연결된다.

```bash
uv tool install specify-cli --from git+https://github.com/github/spec-kit.git
```

> "명세서가 '실행 가능'해져서 구현을 직접 생성할 수 있어야 한다. 단순히 개발을 안내하는 수준이 아니라."

스펙에 만들 대상과 이유를 먼저 적고, 기술 선택은 그다음 단계로 미룬다. 한 번의 프롬프트로 끝내지 않고 여섯 단계에 걸쳐 문서를 구체화한다.

```
/speckit.constitution  → 1단계: 프로젝트 거버넌스 원칙 수립
/speckit.specify       → 2단계: 요구사항 및 유저 스토리 정의
/speckit.clarify       → 3단계: 모호한 부분 명확화
/speckit.plan          → 4단계: 기술 아키텍처 계획 수립
/speckit.tasks         → 5단계: 실행 가능한 태스크 목록 생성
/speckit.implement     → 6단계: 구현 실행
```

Constitution은 프로젝트 전체에 적용되는 원칙 문서다. 클라우드 제공자, 컴플라이언스 요구사항, 디자인 시스템 등을 적어 두면 이후 스펙과 구현을 이 문서로 평가한다.

팀에서는 코드가 쌓이기 전에 스펙을 거부하거나 고칠 수 있다는 점이 이득이다. 기술 스택에 묶이지 않고, 신규 프로젝트와 기존 코드베이스를 모두 지원한다.

검토 비용은 크다. Scott Logic의 Colin Eberhardt는 취미 프로젝트 KartLog의 서킷 관리 기능을 Spec Kit으로 다시 구현하고 [단계별 시간을 기록했다](https://blog.scottlogic.com/2025/11/26/putting-spec-kit-through-its-paces-radical-idea-or-reinvented-waterfall.html).

| | Spec Kit | 평소 방식 |
|---|---|---|
| 에이전트 실행 | 33분 30초 | 8분 |
| 사람 검토 | 3.5시간 | 코드 리뷰 15분, 기능 테스트와 수정 9분 |
| 코드 | 689줄 | 1,000줄 |
| 마크다운 | 2,577줄 | 없음 |

상세한 스펙이 있었는데도 폼에 데이터가 채워지지 않는 단순한 버그가 나왔다. Eberhardt는 SDD 없이 작업할 때 약 10배 빠르다고 평가했고, 개념은 흥미롭지만 Spec Kit처럼 순수한 형태로는 실용적인 프로세스로 보기 어렵다고 결론지었다. 한 사람이 자기 앱으로 실험한 결과라 팀 규모의 합의 비용까지 반영하지는 않는다.

## Get Shit Done: 작업별 컨텍스트 격리

### 개발 배경

GSD는 코스타리카에 사는 하우스 뮤직 프로듀서 Lex Christopherson(GitHub: `glittercowboy`)이 2025년 12월에 공개했다. 코드를 직접 쓰지 않고 Claude Code만으로 프로젝트를 만들다가, 기존 도구의 절차가 과하다고 느껴 개발했다. 공개 57일 만에 10만 다운로드, 3개월 만에 35,000 스타를 기록했다.

```bash
npx get-shit-done-cc@latest
```

> "No enterprise roleplay bullshit. Just an incredibly effective system for building cool stuff consistently using Claude Code."

스프린트 의식이나 스토리 포인트 없이 스펙 기반 개발을 하도록, 복잡한 절차는 내부에서 처리하고 사용자에게는 슬래시 커맨드만 보여 준다.

### 컨텍스트 로트 대응

GSD는 컨텍스트 윈도우가 찰수록 품질이 떨어지는 현상, 즉 컨텍스트 로트를 주된 문제로 본다. 아래 구간은 GSD 측 설명이며 독립적으로 측정된 임계값은 아니다. 현상 자체의 근거는 [AI 에이전트의 컨텍스트 엔지니어링](2025-10-26-context-engineering-for-ai-agents)에서 다뤘다.

| 컨텍스트 활용률 | 품질 |
|---|---|
| 0-30% | 최고 품질, 꼼꼼한 작업 |
| 30-50% | 양호하지만 서두르기 시작 |
| 50-70% | 작업 일부 생략, 요구사항 누락 |
| 70%+ | 환각, 요구사항 망각 |

해결 방법은 작업마다 컨텍스트를 새로 여는 것이다. 메인 세션은 조율만 맡아 활용률을 30-40%로 유지하고, 서브 에이전트는 각각 200K 토큰 윈도우를 새로 받는다. 실행기에는 로드맵과 자기 태스크의 계획만 넣는다. 결정사항과 블로커, 현재 위치는 `STATE.md`에 남아 새 세션이 이어받는다.

```mermaid
flowchart TB
    O[메인 세션: 조율만 담당]
    O --> A[리서처 4개 병렬]
    O --> B[플래너와 검사기]
    O --> C[실행기 웨이브 병렬]
    O --> D[검증기와 디버거]
    O <-->|상태 저장과 복원| S[(STATE.md)]
```

### 워크플로우와 웨이브 실행

```bash
/gsd:new-project      # 1단계: 프로젝트 초기화 (질문 → 리서치 → 요구사항 추출)
/gsd:discuss-phase N  # 2단계: 구현 전 회색 지대 식별, 선호도 캡처
/gsd:plan-phase N     # 3단계: XML 구조의 원자적 태스크 계획 생성
/gsd:execute-phase N  # 4단계: 웨이브 기반 병렬 실행 + 원자적 git 커밋
/gsd:verify-work N    # 5단계: 자동 검증 + UAT
/gsd:ship N           # 6단계: PR 생성 → 다음 페이즈로 반복
```

계획은 태스크별 XML로 만든다. 대상 파일, 작업 내용, 검증 명령, 완료 기준이 한 묶음이라 실행기가 다른 문서를 읽지 않아도 된다.

```xml
<task type="auto">
  <name>로그인 엔드포인트 생성</name>
  <files>src/app/api/auth/login/route.ts</files>
  <action>
    JWT에 jose 사용 (jsonwebtoken 아님 - CommonJS 이슈).
    users 테이블에서 자격 증명 검증.
    성공 시 httpOnly 쿠키 반환.
  </action>
  <verify>curl -X POST localhost:3000/api/auth/login이 200 + Set-Cookie 반환</verify>
  <done>유효한 자격 증명이 쿠키를 반환, 무효하면 401 반환</done>
</task>
```

실행 단계에서는 의존 관계에 따라 태스크를 웨이브로 묶는다. 서로 독립된 태스크를 먼저 병렬로 처리하고, 그 결과에 의존하는 태스크를 다음 웨이브로 보낸다. 태스크마다 커밋이 하나씩 생기므로 `git bisect`로 버그가 들어온 작업을 찾을 수 있다.

모델은 프로필로 고른다.

| 프로필 | 계획 | 실행 | 검증 |
|---|---|---|---|
| `quality` | Opus | Opus | Sonnet |
| `balanced` (기본) | Opus | Sonnet | Sonnet |
| `budget` | Sonnet | Sonnet | Haiku |

작은 작업에는 전체 계획을 건너뛰는 `/gsd:quick`이 있고, 작업을 멈출 때는 `/gsd:pause-work`가 `HANDOFF.json`을 만들어 `/gsd:resume-work`로 이어 간다.

지원하는 런타임은 Claude Code, OpenCode, Gemini CLI, Codex, GitHub Copilot CLI 등이다. 명령 접두어는 런타임마다 다르다. Claude Code, Gemini CLI, Copilot CLI는 `/gsd:help`, OpenCode는 `/gsd-help`, Codex는 `$gsd-help`를 쓴다.

### GSD-2의 구조 변경

2026년 3월에 나온 [GSD-2](https://github.com/gsd-build/gsd-2)는 Pi SDK 기반의 독립형 TypeScript CLI다. v1에서는 LLM이 마크다운 프롬프트를 해석해 절차를 따랐지만, v2에서는 상태 머신이 실행 순서를 제어한다. 크래시 복구, 비용 추적, 반복 정체 감지, Git worktree 격리가 추가됐고, Auto 모드로 6시간 57분간 자율 작업한 사례가 보고됐다.

## 사용자 평가

커뮤니티 의견은 Hacker News 댓글과 공개 리뷰에서 모았다. 자발적으로 글을 남긴 사용자의 의견이라 전체 만족도로 일반화할 수는 없다.

### 토큰 소비와 실행 시간

네 도구에 공통으로 나오는 불만이며 GSD에 가장 많다. 오케스트레이션과 구현의 토큰 비율이 약 4:1이라는 보고가 있고, 일반 사용보다 10배 많은 토큰을 쓴다는 [개인 경험담](https://news.ycombinator.com/item?id=47417804)도 있다.

> "I burned literally a weeks worth of the \$20 Claude subscription and then \$20 worth of API credits on GSD v2. To get like 500 LOC... I had better experiences just guiding the thing myself."
> - sigbottle, Hacker News

> "Plan Mode had a plan and base implementation in twenty minutes. GSD ran for hours to achieve the same thing."
> - healsdata, Hacker News

> "GSD is a highly overengineered piece of software that unfortunately does not get shit done, burns limits and takes ages while doing so."
> - yolonir, [Hacker News](https://news.ycombinator.com/item?id=47418475)

계획 단계에서 사람이 너무 자주 개입해야 한다는 불만(vinnymac)과 내부 동작을 알기 어렵다는 지적도 있다.

> "way too much of a black box for me as an engineer, not a prompter."
> - ricardo_lien, [Hacker News](https://news.ycombinator.com/item?id=47424179)

### 문서 검토와 워터폴 논쟁

Spec Kit에는 문서가 너무 많고 워터폴로 돌아간다는 비판이 집중된다.

> "Really, we are doing _waterfall, but with AI_, now?"
> - constantcrying, Hacker News

> "I tried SDD, consciously trying to like it, but gave up. I find writing specs much harder than writing code."
> - zvr, [Hacker News](https://news.ycombinator.com/item?id=45935889)

> "Generated steps that were equivalent of Tony Stark building a robot from scratch in a cave when just 'screw this bolt on' would have sufficed."
> - ctxc, [Hacker News](https://news.ycombinator.com/item?id=45613826)

Thoughtworks의 Birgitta Böckeler가 Martin Fowler 사이트에 쓴 [SDD 도구 비교](https://martinfowler.com/articles/exploring-gen-ai/sdd-3-tools.html)도 같은 문제를 짚는다. 스펙 하나가 여러 마크다운 파일로 나뉘어 검토가 반복적이고 지루했고, 에이전트가 지시를 모두 따르지 않는 일이 잦았다. 기존 클래스 설명을 새 스펙으로 오해해 중복 코드를 만들기도 했다. 작은 단위로 반복하는 방식과 대규모 사전 설계가 맞지 않는다는 점도 지적했다.

BMAD에도 비슷한 회의론이 있다. AI가 만든 YAML과 마크다운에서 AI가 이슈를 찾는 상황을 두고 나온 말이다.

> "An AI tool finding issues in a set of YAML and Markdown files generated by an AI tool, and humans puzzled by all of it."
> - imiric, [Hacker News](https://news.ycombinator.com/item?id=45157970)

### 완성도와 성공 사례

yoaviram은 Spec Kit으로 첫 프로젝트를 약 10일 만에 마쳤지만 대부분의 테스트가 실패하고 빌드도 되지 않았다고 [적었다](https://news.ycombinator.com/item?id=45614365). 같은 사용자가 GSD는 3개월간 쓰면서 SaaS 제품(whiteboar.it)을 출시했다.

> "GSD consistently gets me 95% of the way there on complex tasks... We've used GSD to build and launch a SaaS product."
> - yoaviram, [Hacker News](https://news.ycombinator.com/item?id=47418427)

다만 이 사용자는 그사이 모델 자체도 크게 좋아져 GSD가 더 잘 맞은 이유를 단정하기 어렵다고 덧붙였다. Spec Kit 쪽에서는 Den Delimarsky가 카메라 앱을 2시간 이내에 동작하는 상태까지 만들었다고 보고했다.

BMAD를 높게 평가하는 사용자도 많다.

> "I tried B-MAD Framework and it was like night and day. Can't work without it."
> - g42gregory, [Hacker News](https://news.ycombinator.com/item?id=45160572)

> "I built this MVP in a single day using the BMad Method with GitHub Copilot."
> - GenericApple, [Hacker News](https://news.ycombinator.com/item?id=45422068) (FastAPI + HTMX 앱)

> "Pretty surprised BMAD-method wasn't mentioned. For my money it's by far the best Claude Code compliment."
> - matt3D, [Hacker News](https://news.ycombinator.com/item?id=45156172)

한편 BMAD 저장소에는 정리 시점에 110개 이상의 이슈가 열려 있었고, 설치 중 race condition으로 소스 파일이 삭제되는 버그(#2005)와 PRD를 건너뛸 때의 "out-of-context" 실행 오류(#2038)가 보고됐다.

MoAI-ADK는 Hacker News, Reddit, GeekNews에서 뚜렷한 토론을 찾지 못했다. 열린 이슈도 2건뿐이라 공개 후기만으로 장단점을 검증하기 어렵다. Claude Code 전용이라는 제약이 사용자층을 좁혔을 가능성이 있다.

### 기존 코드베이스 적용 사례 부족

네 도구 모두 신규 프로젝트 튜토리얼은 많지만 레거시 코드베이스에 적용한 사례는 적다. 기존 프로젝트에 도입한다면 작은 기능 하나로 문서 검토 시간과 토큰 사용량을 먼저 재 보는 편이 안전하다.

## 내 생각

네 도구는 AI에게 맡긴 작업이 요구사항에서 벗어나는 문제를 서로 다른 방법으로 다룬다. Spec Kit은 문서를 늘리고, BMAD는 역할을 나누고, MoAI-ADK는 검증을 자동화하고, GSD는 컨텍스트를 격리한다.

GSD는 코드를 직접 쓰지 않는 음악 프로듀서가 만들어 3개월 만에 35K 스타를 받았다. AI에게 일을 맡기는 방법을 고민하는 사람이 전문 개발자에 그치지 않는다는 뜻으로 읽힌다. Goos Kim의 라이브에서 인상 깊었던 말도 비슷한 이야기다.

> "2022년 11월 30일에 ChatGPT 3.5가 나오고 나서 느꼈던 게 뭔가 하면... 전 세계 모든 개발자 리셋이다. 오늘부터 1대1 모두. 프롬프트 엔지니어링부터 모든 환경이 달라지니까."

이 도구들이 정당화되려면 토큰을 더 쓰는 대신 재작업이 줄어 전체적으로 효율적이라는 점을 증명해야 한다. 프레임워크의 30-50%만 골라 쓰는 것이 가장 효과적이라는 경험자의 조언도 있다. 하나를 통째로 받아들이기보다 스펙 검토나 컨텍스트 격리처럼 필요한 부분만 가져다 쓰는 쪽이 현실적일 수 있다.

## 참고 자료

- [BMAD Method GitHub](https://github.com/bmad-code-org/BMAD-METHOD)
- [MoAI-ADK GitHub](https://github.com/modu-ai/moai-adk)
- [GitHub Spec Kit](https://github.com/github/spec-kit)
- [Get Shit Done GitHub](https://github.com/gsd-build/get-shit-done)
- [GSD-2 GitHub](https://github.com/gsd-build/gsd-2)
- [모아이 ADK 소개 라이브 스트림 - Goos Kim 인터뷰](https://www.youtube.com/live/mFBaEZ4VAGI)
- [Applied BMAD - Reclaiming Control in AI Development](https://bennycheung.github.io/bmad-reclaiming-control-in-ai-dev)
- [Putting Spec Kit Through Its Paces: Radical Idea or Reinvented Waterfall?](https://blog.scottlogic.com/2025/11/26/putting-spec-kit-through-its-paces-radical-idea-or-reinvented-waterfall.html)
- [Spec-Driven Development with AI - GitHub Blog](https://github.blog/ai-and-ml/generative-ai/spec-driven-development-with-ai-get-started-with-a-new-open-source-toolkit/)
- [BMAD: The Agile Framework That Makes AI Actually Predictable - DEV Community](https://dev.to/extinctsion/bmad-the-agile-framework-that-makes-ai-actually-predictable-5fe7)
- [MoAI-ADK DeepWiki](https://deepwiki.com/modu-ai/moai-adk)
- [Stop Context Rot: How GSD Powers the Ultimate 10x Agentic Engine](https://hoangyell.com/get-shit-done-explained/)
- [The Complete Beginner's Guide to GSD Framework - DEV Community](https://dev.to/alikazmidev/the-complete-beginners-guide-to-gsd-get-shit-done-framework-for-claude-code-24h0)
- [GSD-2: The AI Coding Agent That Controls Its Own Context Window - Medium](https://medium.com/@sajith_k/gsd-2-the-ai-coding-agent-that-actually-controls-its-own-context-window-fb04706b081e)
- [Hacker News 토론 - Get Shit Done](https://news.ycombinator.com/item?id=47417804)
- [GeekNews/하다뉴스 - Get Shit Done](https://news.hada.io/topic?id=27622)
- [Understanding Spec-Driven-Development: Kiro, spec-kit, and Tessl](https://martinfowler.com/articles/exploring-gen-ai/sdd-3-tools.html)
