---
title: "개인·팀·조직 지식 통합: 중앙집중 대신 federation"
date: 2026-05-30
tags:
  - AI
  - AX
  - AX-Engineering
  - knowledge-management
  - federation
  - data-mesh
  - communities-of-practice
  - team-topologies
  - innersource
draft: false
enableToc: true
description: "여러 팀의 지식은 각 팀이 원본을 소유하고 중앙이 공통 규칙과 종합 색인을 맡는 federation으로 합친다. 중앙 SSOT가 맞는 경우와 PR 리뷰로 지식을 올리는 방법도 다룬다."
summary: "조직 지식을 한곳에 복제하면 지식이 성립하는 조건이 사라진다. data mesh의 federated computational governance를 지식 관리에 적용해 팀과 중앙의 역할을 나누고, 단일 팀에는 중앙 SSOT가 맞는 이유를 설명한다. Spotify 길드 연구에서 확인된 자발적 참여의 한계와 Team Topologies, InnerSource, AAR로 지식 공유를 업무 절차에 넣는 방법, AI 에이전트 메모리의 범위 구분을 다룬다."
published: 2026-05-30
modified: 2026-12-23
---

## 지식을 한곳에 모을 때 사라지는 맥락

여러 팀이 AI를 도입하면 각자 쌓은 결정과 노하우를 조직 전체에서 쓰고 싶어진다. 흔한 답은 모든 지식을 한곳에 모으는 단일 진실 공급원(SSOT, single source of truth)이다. Google은 2026년 Gemini Enterprise의 Agent Registry를 "엔터프라이즈의 단일 진실 공급원"으로 내세운다.[^ssot]

그런데 지식을 옮길 때는 그 지식이 성립하는 조건도 함께 옮겨야 한다. A팀의 "고객은 빠른 응답을 원한다"는 그 팀의 고객과 제약 안에서만 맞는 말이다. 조직 위키에 이 한 줄만 적으면 B팀은 자기 상황에 잘못 적용할 수 있다.

이 글은 원본을 각 팀이 소유하고, 중앙은 공통 규칙과 색인, 여러 팀의 내용을 종합한 요약만 맡는 federation을 제안한다. 지식 공유는 별도 모임보다 PR 리뷰와 회고 같은 기존 업무 절차에 넣는다. 소유자가 하나뿐인 저장소에는 이 구조가 필요하지 않다.

> [!note] 시리즈 안내
> AX Engineering 시리즈의 7편이다. 앞 글 [[06-구현에서-드러나는-요구사항과-ADR-피드포워드|구현에서 드러나는 요구사항과 ADR 피드포워드]]에서 한 프로젝트의 결정을 기록하는 방법을 다뤘다면, 이 글은 그 기록을 여러 팀이 함께 쓰는 방법을 다룬다.

---

## 팀이 소유하고 중앙이 종합하는 구조

데이터 분야의 data mesh가 비슷한 문제를 먼저 다뤘다. Zhamak Dehghani의 *federated computational governance*에서는 각 도메인이 데이터 모델과 품질 구현 방식을 정하고, 도메인 대표가 참여하는 federation이 상호운용에 필요한 전역 규칙을 정한다. 이 규칙은 플랫폼이 자동으로 적용한다.[^datamesh] 예를 들어 '팟캐스트 청취자'를 어떻게 식별할지는 여러 도메인에 걸치므로 전역에서 정한다.

지식에 적용하면 다음과 같이 나눌 수 있다.

| 구분 | 팀 | 중앙 |
|------|------|------|
| 소유하는 것 | Wiki와 ADR 원문 | 색인, 여러 팀의 내용을 종합한 요약 |
| 정하는 것 | 내용, 작성 방식, 갱신 시점 | 엔티티 ID 체계, 권한 규칙, 승격 기준 |
| 하지 않는 것 | 공통 ID를 임의로 변경 | 팀 문서 원문을 복제 |

```mermaid
flowchart TB
  A["팀 A<br/>Wiki와 ADR 원본"] -->|승격 PR| G["공통 규칙 리뷰<br/>ID, 권한, 적용 조건"]
  B["팀 B<br/>Wiki와 ADR 원본"] -->|승격 PR| G
  G --> S["중앙 색인과 요약<br/>원본 링크 포함"]
```

중앙의 요약에는 출처와 적용 조건을 적고 원본으로 연결한다. A팀의 예라면 "고객은 빠른 응답을 원한다"에 A팀의 어떤 고객과 제약에서 확인했는지를 덧붙이고 ADR 링크를 단다. 엔티티 ID와 검색 전 권한 검사의 구체적인 설계는 [[agentic-decision-workflow|agentic decision workflow]]에서, 조직 지식 검색은 [[second-brain-rag|조직 Second Brain]]에서 다뤘다.

한 프로젝트에서는 회의록 본문을 원본 협업 도구에 두고 저장소에는 링크와 백링크만 남겼다. 복사본은 원본보다 먼저 낡는다는 이유였다. 중앙에서 원문을 복제하면 같은 문제가 생긴다. [[llm-wiki|Wiki]]도 조직 단위에서는 원문 보관소보다 종합한 색인으로 쓰는 편이 낫다.

### 중앙 SSOT가 맞는 경우

다른 프로젝트에서는 반대로 결정했다. 단일 팀이 소유한 저장소 안에서 문서 디렉터리를 정본으로 정하고, 코드와 문서가 충돌하면 문서를 따르게 했다. 결정자가 한 명이고 소유 경계가 없는 곳에서 federation은 과잉설계였다.

기준은 소유권 경계다. 한 팀이 소유하고 결정하면 중앙 정본이 단순하고, 소유자가 다른 여러 팀의 지식을 합칠 때 federation이 필요하다. 범위가 작고 마감이 빠르면 기존 중앙 자산을 재사용하는 쪽이 나을 수도 있다. 실제로 어떤 프로젝트에서는 federation에 맞춘 설계를 포기하고 기존 스키마와 제약을 상속했으며, 그 대가를 결정 노트에 남겼다.

SSOT도 물리적인 중앙 플랫폼 외에 분산형이나 가상 통합 형태로 만들 수 있다. 어떤 형태든 조직 프로세스와 거버넌스 없이 구축 자체를 목적으로 하면 "비싸기만 하고 쓸모없다"는 지적이 있다.[^ssot]

---

## 개인의 경험이 조직 지식이 되는 단계

Nonaka와 Takeuchi의 SECI 모델은 말로 설명하기 어려운 암묵지와 문서로 적은 명시지가 서로 바뀌면서 지식이 개인, 그룹, 조직으로 퍼지는 과정을 설명한다.[^seci] 이 시리즈의 산출물은 각 단계에 다음과 같이 대응한다.

| SECI 단계 | 이 시리즈의 작업 |
|-----------|------------------|
| Socialization (암묵지 → 암묵지) | 현장 인터뷰, 페어링, FDE |
| Externalization (암묵지 → 명시지) | 결정을 ADR로 적기 |
| Combination (명시지 → 명시지) | 여러 ADR을 Wiki로 종합 |
| Internalization (명시지 → 암묵지) | Wiki를 읽고 업무에 적용 |

Nonaka는 지식이 만들어지는 공유 맥락을 *Ba*라고 부른다. 여기서는 git과 마크다운으로 관리하는 저장소가 그 공간이 된다. 문서만 모으면 Combination까지만 이뤄지므로, 현장에서 함께 일하고 정리된 내용을 다시 업무에 쓰는 단계도 계획해야 한다.

---

## 자발적 모임만으로는 부족한 지식 공유

Spotify의 길드는 팀을 가로질러 지식을 나누는 자발적 모임으로 널리 알려졌다. 2020년 CACM에 실린 연구는 Spotify 길드 네 곳을 조사해 125명의 설문 응답을 받았다. 활동에 꾸준히 참여하는 구성원은 평균 20%였고 다수는 소식만 받아 보고 있었다. 주요 장벽은 참여할 시간이 따로 없다는 점, 조직이 길드 활동을 우선하거나 인정하지 않는다는 인식, 그리고 규모와 시차였다.[^guild]

Spotify 직원이었던 Jeremiah Lee도 Spotify 모델이 팀의 자율성을 지나치게 강조했고, 팀 간 협업의 공통 절차를 정하지 않아 조직 전체의 생산성이 떨어졌다고 평가했다.[^spotify] Communities of Practice 역시 활동하는 커뮤니티가 없으면 함께 만든 자료가 낡는다.[^cop]

길드가 쓸모없다는 뜻은 아니다. 다만 조직에 꼭 남겨야 할 지식을 자발적 참여에만 맡기면 빠지는 내용이 많다. 필요한 기록은 업무 절차에서 함께 만들어지게 하고, 길드에는 시간과 관리자의 지원을 배정해야 한다.

---

## 업무 절차에 넣는 지식 공유

다음은 엔지니어링 조직에서 이미 쓰는 방식이다.

- Team Topologies는 팀 간 상호작용을 Collaboration, X-as-a-Service, Facilitating으로 나눈다.[^teamtopo] 플랫폼 팀이 위키를 X-as-a-Service로 제공하면 다른 팀은 회의 없이 필요한 내용을 찾아 쓴다.
- InnerSource는 오픈소스 협업 방식을 사내에 적용한다. Trusted Committer는 다른 팀의 기여를 검토하고 기여자를 돕는 역할이다.[^innersource] 지식을 팀에서 조직으로 올리는 PR에도 같은 역할을 둘 수 있다.
- After-Action Review(AAR)는 미 육군이 만든 사후 검토다. 하려던 일, 실제 결과, 차이의 원인, 유지하거나 개선할 점을 정리해 중앙 lessons-learned DB에 모은다.[^aar] 장애 회고와 프로젝트 회고를 이 형식으로 적으면 ADR과 함께 검색할 수 있다.

지식을 올리는 PR에서는 다음을 확인한다.

1. 어느 팀의 어떤 조건에서 확인한 내용인지 적혀 있다.
2. 원본 ADR이나 회고로 연결된다.
3. 다른 팀에도 적용되는 부분과 그 팀에만 해당하는 부분을 구분했다.
4. 원본 소유자와 다시 검토할 시점이 있다.

Tanzu의 균형 팀은 의견을 먼저 모두 꺼낸 뒤 주제별로 묶고, 삼성SDS는 팀마다 'AI Crew'를 두어 팀별 암묵지를 찾아 퍼뜨린다. 둘 다 지식을 가진 팀 안에 정리하는 역할을 둔다.

---

## AI 에이전트 메모리의 범위 구분

AI 에이전트의 메모리도 비슷하게 범위를 나눈다. 멀티 스코프 메모리는 저장할 때 `user_id`, `agent_id`, `org_id` 같은 범위를 붙이고, 검색할 때 `org_id` 범위의 공유 맥락을 함께 가져온다.[^mem0] 사람이 쓰는 위키와 마찬가지로 어느 범위에서 유효한 정보인지, 최신 정보인지, 같은 대상을 가리키는지를 관리해야 한다.

내가 본 한 프로젝트는 에이전트가 회상하는 모든 기억에 협업 단위의 스코프를 붙이고, 세션 연속성과 세션 복구를 다른 저장소로 분리하기로 했다(아직 구현 전이다). 둘을 섞으면 거짓 복구가 생긴다는 이유였다. 에이전트를 거치지 않은 사람의 행동은 자동으로 기록되지 않아 도메인 코드가 직접 넣어야 했다. 메모리에 없는 정보를 있다고 가정하지 않도록 기록 경로를 확인해야 한다.

---

## 도입 순서

먼저 한 팀의 저장소에서 정본과 소유자를 정한다. 다른 팀과 함께 쓸 지식이 생기면 엔티티 ID와 권한 규칙을 합의하고, PR 리뷰로 중앙 색인에 올린다. 그다음 어떤 내용이 실제로 재사용되는지 보고 범위를 넓힌다.

팀 간 역량 차이도 확인해야 한다. DataCamp와 YouGov의 2026년 조사에서 미국과 영국 기업 리더의 72%가 AI 리터러시가 일상 업무에 중요하다고 답했고, 59%는 조직에 AI 역량 격차가 있다고 답했다.[^datacamp] 기록하고 검토할 수 있는 사람이 한 팀에만 있으면 중앙 요약도 그 팀의 관점에 치우친다.

다음 글 [[08-도구-종속을-피하는-지식-substrate-전략|도구 종속을 피하는 지식 substrate 전략]]에서는 이렇게 쌓은 지식을 도구가 바뀌어도 계속 쓰는 방법을 다룬다.

---

## 참고 자료

### federation과 중앙집중

- [Data Mesh Principles (Zhamak Dehghani, martinfowler.com)](https://martinfowler.com/articles/data-mesh-principles.html)
- [The truth about the single version of truth (Peter Baumann)](https://peterbaumann.substack.com/p/the-truth-about-the-single-version)

### 지식 창조와 커뮤니티

- [SECI model (Nonaka & Takeuchi)](https://en.wikipedia.org/wiki/SECI_model_of_knowledge_dimensions)
- [Introduction to Communities of Practice (Wenger-Trayner)](https://www.wenger-trayner.com/introduction-to-communities-of-practice/)

### 팀 간 지식 공유

- [Team Topologies key concepts (Skelton & Pais)](https://teamtopologies.com/key-concepts)
- [Trusted Committer pattern (InnerSource Commons)](https://patterns.innersourcecommons.org/p/trusted-committer)
- [After-action review](https://en.wikipedia.org/wiki/After-action_review)

### 사례와 조사

- [Spotify Guilds (Šmite et al., CACM 2020)](https://www.diva-portal.org/smash/get/diva2:1414743/FULLTEXT01.pdf)
- [Spotify's Failed #SquadGoals (Jeremiah Lee)](https://www.jeremiahlee.com/posts/failed-squad-goals/)
- [State of AI Agent Memory 2026 (Mem0)](https://mem0.ai/blog/state-of-ai-agent-memory-2026)
- [The State of Data & AI Literacy in 2026 (DataCamp)](https://www.datacamp.com/blog/the-state-of-data-and-ai-literacy-in-2026-definitions-statistics-and-the-ai-skills-gap)

[^ssot]: Google은 2026년 Gemini Enterprise의 Agent Registry를 "엔터프라이즈의 단일 진실 공급원"으로 소개한다. 단일 진실 공급원은 물리(중앙 플랫폼)·연합(분산)·가상(시맨틱 레이어 + 데이터 카탈로그) 형태가 있으며, 조직 프로세스·거버넌스 없이 그 자체를 위해 구축하면 "비싸면서 동시에 쓸모없다"는 지적이 있다. [Peter Baumann](https://peterbaumann.substack.com/p/the-truth-about-the-single-version).
[^datamesh]: Zhamak Dehghani, data mesh 4원칙(Thoughtworks, 2020; O'Reilly 2022). federated computational governance: 도메인 대표와 플랫폼 담당자가 함께 전역 규칙을 정하고 플랫폼이 자동으로 적용한다. [martinfowler.com](https://martinfowler.com/articles/data-mesh-principles.html).
[^seci]: Ikujiro Nonaka & Hirotaka Takeuchi, SECI 모델(*The Knowledge-Creating Company*, 1995; Nonaka·Toyama·Konno 통합 모델, Long Range Planning 2000). 암묵지/명시지 변환 나선(Socialization·Externalization·Combination·Internalization)이 개인→그룹→조직→조직 간으로 확장된다. *Ba*는 지식이 창조되는 공유 맥락. [Wikipedia](https://en.wikipedia.org/wiki/SECI_model_of_knowledge_dimensions).
[^cop]: Communities of Practice(Lave & Wenger 1991; Wenger 1998; Wenger·McDermott·Snyder 2002). 도메인·커뮤니티·실천(practice)으로 정의되며, "조직의 지식은 각자 한 측면의 역량을 맡는 실천 공동체들의 성좌에 산다." [Wenger-Trayner](https://www.wenger-trayner.com/introduction-to-communities-of-practice/).
[^teamtopo]: Matthew Skelton & Manuel Pais, *Team Topologies*(IT Revolution, 2019). 4개 팀 유형(stream-aligned/enabling/complicated-subsystem/platform)과 3개 상호작용 모드(Collaboration/X-as-a-Service/Facilitating)를 제시한다. [teamtopologies.com](https://teamtopologies.com/key-concepts).
[^innersource]: InnerSource(용어: Tim O'Reilly, 2000)는 오픈소스 협업 방식을 사내에 적용한다. Trusted Committer(InnerSource Commons 패턴)는 다른 팀의 기여를 검토하고 기여자를 돕는 역할이며, 구체적인 범위는 프로젝트마다 정한다. [InnerSource Commons](https://patterns.innersourcecommons.org/p/trusted-committer).
[^aar]: After-Action Review는 미 육군이 1970년대에 개발한 구조화된 사후 검토(무엇을 하려 했나/실제 무엇이/왜 차이/무엇을 유지·개선)로, 중앙 lessons-learned DB로 흘러든다. [Wikipedia](https://en.wikipedia.org/wiki/After-action_review).
[^guild]: Darja Šmite 외, "Spotify Guilds"(Communications of the ACM 63(3):56-61, 2020). 길드 네 곳의 구성원 667명에게 설문을 보내 125명이 응답했다(응답률 19%). [CACM PDF](https://www.diva-portal.org/smash/get/diva2:1414743/FULLTEXT01.pdf).
[^spotify]: Spotify 모델은 Kniberg & Ivarsson의 2012년 백서로 알려졌다. Jeremiah Lee, "Spotify's Failed \#SquadGoals"는 Spotify 직원들의 경험을 바탕으로 이 모델의 문제를 정리한 글이다. [jeremiahlee.com](https://www.jeremiahlee.com/posts/failed-squad-goals/).
[^mem0]: Mem0, "State of AI Agent Memory 2026". 멀티 스코프 메모리는 모든 쓰기를 user_id/agent_id/run_id/org_id로 태깅하고, org_id 스코프가 "공유 조직 맥락"이 되어 검색 시점에 종합된다. 메모리 제품을 만드는 벤더의 블로그 자료다. [Mem0](https://mem0.ai/blog/state-of-ai-agent-memory-2026).
[^datacamp]: DataCamp / YouGov, "The State of Data & AI Literacy 2026"(미국·영국 기업 리더 500명+). 72%가 AI 리터러시가 일상 업무에 중요하다고 답하고 59%가 조직의 AI 역량 격차를 보고했다. 교육 기업이 수행한 조사다. [DataCamp](https://www.datacamp.com/blog/the-state-of-data-and-ai-literacy-in-2026-definitions-statistics-and-the-ai-skills-gap).
