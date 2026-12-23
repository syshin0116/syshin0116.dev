---
title: "구현에서 드러나는 요구사항과 ADR 피드포워드"
date: 2026-05-30
tags:
  - AI
  - AX
  - AX-Engineering
  - emergent-requirements
  - spec-driven-development
  - ADR
  - feed-forward
  - prototyping
  - scope
draft: false
enableToc: true
description: "고객은 결과를 봐야 요구사항을 말할 수 있다. 프로토타입으로 요구사항을 일찍 드러내고, 구현 중 결정을 ADR로 남겨 다음 인터뷰에 쓰는 방법을 정리한다."
summary: "구현에 들어간 뒤 새 요구사항이 나오는 이유를 Boehm의 IKIWISI와 Brooks의 본질적 복잡성으로 설명한다. 확인하려는 것에 맞는 프로토타입 방법, 사양 주도 개발에서 새 요구사항을 다루는 방법, 좁은 범위와 바꾸기 쉬운 구조를 정리하고, 결정과 미룬 요구사항을 ADR로 남겨 다음 프로젝트의 인터뷰 질문으로 쓰는 과정을 다룬다."
published: 2026-05-30
modified: 2026-12-23
---

## 결과를 본 뒤에 나오는 요구사항

인터뷰, 현행 업무 분석, 인테이크 양식을 모두 거쳐도 구현에 들어가면 새 요구사항이 나온다. 고객은 결과물을 보고 나서야 "어 이것도 돼요? 저건 왜 안 돼요?"라고 묻는다. 무엇이 가능한지 몰랐으니 미리 생각하기도 어려웠을 것이다. 개발자는 반대로 "나중에 뭐가 나올지 모르니 다 되게 설계해야 하나"를 고민한다.

이 글이 제안하는 대응은 세 가지다. 프로토타입으로 요구사항을 일찍 드러내고, 범위는 좁게 두되 바뀔 부분을 분리하고, 구현 중에 내린 결정을 ADR로 남겨 다음 프로젝트의 인터뷰 질문으로 쓴다. 구현 결과를 다음 프로젝트의 입력으로 넘기는 마지막 단계를 이 글에서는 피드포워드라고 부른다.

> [!note] 시리즈 안내
> AX Engineering 시리즈의 6편이다. 앞 글은 [[05-AI-ready-데이터의-오해와-준비-방법|AI-ready 데이터의 오해와 준비 방법]]이다. ADR을 만들고 승인하는 과정은 [[agentic-decision-workflow|agentic decision workflow]]에서 따로 다뤘다.

---

## 사양을 미리 완성할 수 없는 이유

Barry Boehm은 2000년에 이 현상을 IKIWISI(I'll Know It When I See It)라고 불렀다. 요구사항을 말해 달라고 하면 사람들은 "어떻게 말해야 할지 모르겠지만 보면 안다"고 답한다는 것이다.[^ikiwisi]

Fred Brooks도 1986년 "No Silver Bullet"에서 소프트웨어를 만들 때 가장 어려운 일은 무엇을 만들지 정확히 정하는 것이라고 했다. 고객은 대개 자신이 무엇을 원하는지 모르므로 프로토타입을 만들어 보며 요구사항을 반복해서 다듬어야 한다고 봤다.[^brooks] 그는 이런 어려움을 *본질적 복잡성*(essential complexity)이라 부르고, 도구로 줄일 수 있는 *우연적 복잡성*(accidental complexity)과 구분했다. 코딩 에이전트가 줄여 주는 것은 주로 후자다. 구현이 빨라질수록 전체 작업에서 무엇을 만들지 정하는 일의 비중은 커진다.

Cone of Uncertainty도 같은 현상을 설명한다. 불확실성은 프로젝트를 시작할 때 가장 크고, 일을 진행하며 모르던 것이 확인되어야 줄어든다.[^cone] 계획에 시간을 더 쓰는 것만으로는 이 불확실성을 없앨 수 없다.

---

## 요구사항을 일찍 드러내는 프로토타입

결과를 봐야 요구사항이 나온다면 결과를 빨리 보여주면 된다. 확인하려는 것에 따라 방법을 고른다.

| 방법 | 확인하려는 것 | 결과물 |
|------|------|------|
| Throwaway prototype / Spike[^spike] | 특정 기술이나 요구사항에 관한 질문 하나 | 답을 얻으면 폐기 |
| Walking skeleton[^skeleton] | 주요 컴포넌트가 끝까지 연결되는지 | 유지 |
| Tracer bullet[^skeleton] | 실제 조건에서 방향이 맞는지 | 유지하며 다듬음 |
| Wizard-of-Oz[^woz] | 사용자가 AI에게 실제로 요구하는 것 | 대화록 |
| Concierge MVP[^concierge] | 시스템 없이 손으로 제공해도 가치가 있는지 | 학습 내용 |

AI 프로젝트에는 Wizard-of-Oz가 특히 잘 맞는다. 가장 어려운 태스크를 뒤에서 사람이 처리하고 앞에서는 AI처럼 보이게 한 뒤 사용자가 무엇을 요구하는지 관찰한다. 이때 얻은 대화록은 범위를 정하는 근거가 되고 학습 데이터로도 쓸 수 있다.[^woz]

LLM으로 프로토타입을 만드는 비용도 크게 줄었다. Sophia Sun은 문서에는 모호한 생각을 숨길 수 있지만 프로토타입은 세부를 건너뛸 수 없게 한다고 설명하고, 같은 플로우의 버전 셋을 만들어 비교하는 방식을 권한다.[^demomemo] 인테이크 단계에서 되는 것과 지금은 하지 않을 것을 데모로 보여주면 납품 후에 나올 질문을 앞당겨 받을 수 있다. 여기에 "1년 뒤 실패했다면 왜일까"를 묻는 pre-mortem을 더하면 실패 요인도 구현 전에 점검할 수 있다.

### 미리 발견하지 못한 결정을 바꾸는 비용

실제로는 미리 발견하지 못하는 경우가 많다. 내가 참여한 한 멀티벤더 AI 프로젝트에서도 데모나 Wizard-of-Oz로 먼저 찾아낸 빈틈보다, 결정한 뒤 회의와 구현 과정에서 사실이 드러나 뒤집은 결정이 훨씬 많았다. 코드를 전부 새로 짜기로 한 결정이 그랬다. 며칠 뒤 회의에서 검증 대상이 몇 건 되지 않아 전면 재설계는 과하다는 사실이 나왔고, 그 자리에서 방향을 바꿨다. 공식 폐기는 나흘 뒤였다.

그래서 프로토타입과 함께 결정을 싸게 바꿀 방법도 필요하다. 프로토타입은 늦게 발견되는 요구사항의 수를 줄이고, 교체하기 쉬운 결정 구조는 남은 요구사항을 처리하는 비용을 줄인다.

---

## 사양 주도 개발에서 새 요구사항을 다루는 방법

spec-driven development(SDD)는 사양을 먼저 쓰고 에이전트가 그 의도를 구현하게 하는 방식이다. GitHub Spec Kit은 작업을 Constitution → Specify → Plan → Tasks → Implement 단계로 나눈다.[^speckit] 에이전트가 추측할 여지는 줄지만, 구현 중에 나온 요구사항을 어떻게 사양에 반영할지는 따로 정해야 한다.

Thoughtworks의 Birgitta Bockeler는 SDD를 사양의 수명에 따라 나눴다.[^bockeler]

| 방식 | 사양의 수명 | 새 요구사항이 나왔을 때 |
|------|------|------|
| spec-first | 작업을 시작할 때 쓰고 이후 유지하지 않음 | 사양과 코드가 어긋난 채 남기 쉬움 |
| spec-anchored | 작업 후에도 유지하며 갱신 | 사양을 고치고 이유를 기록 |
| spec-as-source | 사람은 사양만 편집하고 코드는 생성 | 사양을 고쳐 다시 생성. MDD의 경직성과 LLM의 비결정성을 함께 떠안을 위험 |

오른쪽 열은 마지막 행의 위험을 빼면 내 해석이다. 그는 Spec Kit과 Kiro를 대체로 spec-first로 분류한다. 어떤 도구를 쓰든 구현 중에 바뀐 내용과 이유를 적을 곳이 있어야 하고, ADR이 그 역할을 한다.

---

## 좁은 범위와 바꾸기 쉬운 구조

나올지 모르는 요구사항에 대비해 처음부터 다 되게 만들면 정확도와 사용성이 떨어질 수 있다.

- Luciano Floridi는 2025년 논문에서 증명 가능한 정확성을 가지려면 시스템의 범위가 좁아야 하고, 범위가 넓은 시스템은 오류 가능성을 받아들여야 한다고 추측했다. 증명된 법칙은 아니다.[^floridi]
- NN/g의 사용성 테스트에서는 좁은 범위의 AI 기능이 열린 기능보다 대체로 이해하고 쓰기 쉬웠다. 정성 연구이고 모든 경우에 그런 것은 아니었다.[^nng]

그렇다고 범위만 좁히면 나중에 나온 요구사항을 받을 수 없다. 다음 방법을 함께 쓴다.

### 바뀔 부분의 분리

David Parnas의 information hiding은 바뀔 가능성이 높은 부분을 예측해 모듈 안에 숨기는 원칙이다.[^parnas] 한 프로젝트에서 AI가 쓸 도구가 무한정 늘어날 것을 걱정했을 때 이 방식을 택했다. 동적 레지스트리와 검색 레이어를 미리 만들지 않고 도구 수십 개를 정적으로 등록하기로 했다. 검색은 나중에 훅 하나로 붙일 수 있게 자리만 분리했다(검색 레이어는 아직 구현 전이다). 결정 문서의 '다시 볼 시점'에는 도구 수가 일정 규모를 넘고 잘못된 도구 선택이 측정되기 시작하면 재검토한다고 적었다.

### 지금 하지 않을 요청의 기록

우선순위가 낮은 요청은 거절하거나 바로 받아들이지 말고 미룬 요구사항으로 기록한다. Boehm은 이를 *evolution requirements*라고 부른다. [[03-AI-프로젝트-인테이크-양식-설계|인테이크 양식]]의 미룬 요구사항 칸이 여기에 해당한다. 넣을지 말지 애매하면 "빼는 게 위험하면 넣고, 넣는 게 위험하면 빼라"는 Boehm의 위험 규칙으로 판정한다.[^ikiwisi]

### 결정을 늦출 수 있는 선택지 유지

대안의 우열이 아직 불확실하면 여러 후보를 함께 검토하다가 충분히 알게 됐을 때 하나로 좁히는 set-based 방식도 쓸 수 있다.[^setbased]

---

## 구현 중 결정을 다음 인터뷰에 쓰는 방법

범위를 정한 결정과 미룬 요청은 그 자리에서 ADR로 남긴다. 최소 형식으로는 Olaf Zimmermann의 Y-statement가 있다. "X 맥락에서, Y에 직면해, Z를 택하고 〈대안〉을 버렸으며, 〈이득〉을 위해 〈대가〉를 감수한다." 문제와 버린 대안을 반드시 적게 되므로 나중에 이미 검토한 선택지를 찾기 쉽다.[^ystatement]

앞에서 본 도구 등록 결정을 이 형식으로 쓰면 다음과 같다.

> AI가 쓸 도구가 계속 늘어나는 맥락에서, 도구 수가 많아질 때의 선택 오류를 걱정해, 수십 개 규모의 정적 등록을 택하고 동적 레지스트리와 검색 레이어를 버렸으며, 단순한 구조를 위해 나중에 검색을 붙이는 작업을 감수한다.

뒤집힌 결정도 지우지 않는다. 앞서 말한 전면 재설계 결정이 기존 자산 리팩토링으로 바뀌자 데이터 모델 결정 두 건의 전제도 무너졌고, 새 결정 하나가 그 둘을 대체했다. 폐기된 문서에는 상단에 "이 결정은 더 이상 유효하지 않음, 새 결정으로 대체"라는 배너를 붙이고 본문은 그대로 뒀다. 당시 왜 그렇게 판단했는지 나중에도 찾아볼 수 있다.

Zimmermann의 SOAD는 이미 내린 결정(decisions made)과 앞으로 내려야 할 결정(decisions required)을 구분한다.[^soad] ADR은 앞의 것이다. 여러 프로젝트의 ADR에서 같은 종류의 일을 할 때마다 반복되는 결정을 모으면 뒤의 목록이 되고, 다음 인터뷰의 질문지로 쓸 수 있다. 예를 들어 위 도구 등록 결정에서는 "도구는 몇 개까지 늘어나는가, 어느 시점에 검색이 필요한가"라는 질문이 나온다.

```mermaid
flowchart TB
  I[인터뷰와 인테이크] --> B[구현]
  B -->|새 요구사항 발견| G[범위 결정]
  G -->|결정| A[ADR]
  G -->|나중에 처리| R[미룬 요구사항]
  A -->|반복되는 결정 추출| Q[내려야 할 결정 목록]
  Q --> I2[다음 프로젝트 인터뷰]
  R --> I2
```

ADR이 쌓이면 결정 사이의 관계도 기록할 수 있다. Kruchten의 온톨로지는 constrains, enables, forbids 같은 관계로 결정을 연결해, 새 요구사항이 어떤 기존 결정과 부딪히는지 추적하게 한다.[^kruchten] LLM에 과거 ADR을 입력하는 방법으로는 최근 K개를 주는 Last-K와 관련도 상위 K개를 검색해 few-shot으로 주는 DRAFT가 있다.[^feedforward]

구현 전에 대안과 이유를 적는 관행은 Google, Stripe, Uber의 RFC와 디자인 문서에서도 볼 수 있다.[^rfc] Pivotal/Tanzu Labs는 긴 프로젝트에서 약 3개월마다 인셉션을 다시 해 요구사항을 재검토한다.[^tanzu] Palantir도 가장 가치 있는 제품 개선 중 일부가 현장에서 나왔다고 [말한다](https://blog.palantir.com/a-day-in-the-life-of-a-palantir-forward-deployed-software-engineer-45ef2de257b1).

정리된 결정과 지식은 [[llm-wiki|LLM Wiki]]로 옮겨 다음 프로젝트에서 찾아 쓴다. 다음 글 [[07-개인-팀-조직-지식-통합-중앙집중-대신-federation|개인·팀·조직 지식 통합]]에서는 이 지식을 여러 팀이 함께 쓰는 방법을 다룬다.

---

## 참고 자료

### 사양이 불완전한 이유

- [No Silver Bullet (Fred Brooks, 1986)](https://worrydream.com/refs/Brooks_1986_-_No_Silver_Bullet.pdf)
- [Requirements that Handle IKIWISI, COTS, and Rapid Change (Boehm, IEEE Computer 2000)](https://ieeexplore.ieee.org/document/869384/)
- [Cone of Uncertainty](https://en.wikipedia.org/wiki/Cone_of_uncertainty)

### 요구사항을 드러내는 방법

- [Walking skeleton / tracer bullets](https://codeclimate.com/blog/kickstart-your-next-project-with-a-walking-skeleton)
- [Wizard-of-Oz prototyping](https://en.wikipedia.org/wiki/Wizard_of_Oz_experiment)
- [demo > memo: prototyping with Lovable (Sophia Sun)](https://sophiasun.substack.com/p/demo-memo-how-i-use-lovable-to-prototype)
- [Performing a Project Premortem (Gary Klein, HBR 2007)](https://www.gary-klein.com/premortem)

### spec-driven development

- [GitHub Spec Kit](https://github.com/github/spec-kit)
- [The SDD spectrum: spec-first / spec-anchored / spec-as-source (Birgitta Bockeler, martinfowler.com)](https://martinfowler.com/articles/exploring-gen-ai/sdd-3-tools.html)

### 범위와 정확도

- [A Conjecture on a Fundamental Trade-Off between Certainty and Scope (Floridi, arXiv 2506.10130)](https://arxiv.org/abs/2506.10130)
- [Scope in Generative-AI Features (Kate Moran, NN/g)](https://www.nngroup.com/articles/scope-ai-features/)
- [Designing Software for Ease of Extension and Contraction (Parnas, IEEE TSE 1979)](https://ieeexplore.ieee.org/document/1702614)

### 결정의 재사용

- [Architectural Decisions as Reusable Design Assets / SOAD (Zimmermann, InfoQ)](https://www.infoq.com/articles/ieee-arch-decisions/)
- [Y-statements (Olaf Zimmermann)](https://medium.com/olzzio/y-statements-10eb07b5a177)
- [An Ontology of Architectural Design Decisions (Kruchten, 2004)](https://philippe.kruchten.com/wp-content/uploads/2009/07/kruchten-2004-design-decisions.pdf)
- [DRAFT-ing Architectural Design Decisions using LLMs (arXiv 2504.08207)](https://arxiv.org/abs/2504.08207)
- [RFCs and design docs (Pragmatic Engineer)](https://blog.pragmaticengineer.com/rfcs-and-design-docs/)

[^ikiwisi]: Barry Boehm, "Requirements that Handle IKIWISI, COTS, and Rapid Change"(IEEE Computer 33(7):99-102, 2000). IKIWISI = "I'll Know It When I See It". 요구사항은 사용자가 시스템을 쓰며 이해가 깊어지면서 나온다고 본다. GUI는 산문으로 미리 명세하는 대신 프로토타입을 초기 요구사항 정의로 쓰고, evolution requirements와 위험 규칙("빼는 게 위험하면 넣고, 넣는 게 위험하면 빼라")으로 변화에 대비하라고 권한다. [IEEE Xplore](https://ieeexplore.ieee.org/document/869384/).
[^brooks]: Fred Brooks, "No Silver Bullet"(1986; *The Mythical Man-Month* 1995 개정판). 본질적 복잡성과 우연적 복잡성을 구분하고, "Requirements refinement and rapid prototyping" 절에서 프로토타입으로 요구사항을 반복해 다듬을 것을 권한다. "plan to throw one away"(Ch.11)도 같은 책. [PDF](https://worrydream.com/refs/Brooks_1986_-_No_Silver_Bullet.pdf).
[^cone]: Cone of Uncertainty. AACE(1958) → Boehm의 funnel curve(1981) → Steve McConnell이 용어 명명(1997). 불확실성은 시작에 가장 크고 진행되며 좁아진다. [Wikipedia](https://en.wikipedia.org/wiki/Cone_of_uncertainty).
[^spike]: Spike는 XP(Beck/Cunningham)의 시간 제한 throwaway 실험으로, 특정 기술·요구 질문에 답하고 폐기한다.
[^skeleton]: Walking skeleton(Alistair Cockburn, *Writing Effective Use Cases* 2000)은 주요 아키텍처 컴포넌트를 잇는 가는 end-to-end 구현으로 *유지*된다. Tracer bullet(Hunt & Thomas, *The Pragmatic Programmer*)은 실제 조건에서 다듬어 최종 시스템의 일부가 되는 실코드. 둘 다 버리는 프로토타입과 달리 보존된다. [참고](https://codeclimate.com/blog/kickstart-your-next-project-with-a-walking-skeleton).
[^woz]: Wizard-of-Oz 프로토타이핑: 사용자는 자율 AI로 믿지만 실제로는 숨은 사람이 조작한다. 용어는 1983년 J.F. Kelley가 자연어 인터페이스 연구에서 명명(방법 자체는 1973년부터). [Wikipedia](https://en.wikipedia.org/wiki/Wizard_of_Oz_experiment).
[^concierge]: Concierge MVP(Eric Ries, *The Lean Startup* 2011): 시스템을 짓기 전 손으로 가치를 전달해 최소 노력으로 최대 학습을 얻는 lean 패턴.
[^demomemo]: Sophia Sun, "demo > memo"(2025). AI로 같은 플로우의 세 버전을 만들어 토론하는 방식을 소개한 실무자 글. [Substack](https://sophiasun.substack.com/p/demo-memo-how-i-use-lovable-to-prototype).
[^speckit]: GitHub Spec Kit(2025-09 공개). Constitution → Specify → Plan → Tasks → Implement 단계로 SDD를 정형화(슬래시 명령은 /speckit.* 네임스페이스). "모호한 프롬프트는 모델이 명시되지 않은 수천 개 요구를 추측하게 만든다"고 설명한다. [GitHub](https://github.com/github/spec-kit).
[^bockeler]: Birgitta Bockeler(Thoughtworks, martinfowler.com, 2025-10). SDD 스펙트럼: spec-first(쓰고 폐기)/spec-anchored(유지·진화)/spec-as-source(사람은 사양만 편집). spec-as-source는 MDD의 경직성 + LLM 비결정성을 함께 물려받을 위험이 있다고 경고. [martinfowler.com](https://martinfowler.com/articles/exploring-gen-ai/sdd-3-tools.html).
[^floridi]: Luciano Floridi, "A Conjecture on a Fundamental Trade-Off between Certainty and Scope in Symbolic and Generative AI"(arXiv 2506.10130, 2025). 증명 가능한 정확성은 좁게 한정된 도메인을 요구하고, 넓고 고차원인 시스템은 무오류 성능 가능성을 포기해야 한다는 추측(conjecture)이다. [arXiv](https://arxiv.org/abs/2506.10130).
[^nng]: Kate Moran, "Scope in Generative-AI Features"(Nielsen Norman Group, 2025-02). 정성적 사용성 연구에서 좁은 범위의 AI 기능이 대체로 더 나은 평가를 받았다. 근거로 든 flexibility-usability 트레이드오프(Lidwell/Holden/Butler): "유연할수록 사용성은 떨어진다." [NN/g](https://www.nngroup.com/articles/scope-ai-features/).
[^parnas]: David Parnas, "Designing Software for Ease of Extension and Contraction"(IEEE TSE 5(2):128-138, 1979). 변화의 가능성이 높은 방향을 식별해 모듈 안에 숨기는 information hiding. [IEEE](https://ieeexplore.ieee.org/document/1702614).
[^setbased]: Set-based concurrent engineering(Toyota; Ward·Liker·Cristiano·Sobek, "The Second Toyota Paradox", MIT Sloan Management Review 1995). 여러 옵션을 병렬로 들고 가다 충분히 알게 되면 수렴해 최종 결정을 늦춘다.
[^ystatement]: Olaf Zimmermann, Y-statement(SATURN 2012). "In the context of X, facing Y, we decided for Z and against 〈alternatives〉, to achieve 〈benefits〉, accepting that 〈drawbacks〉." [Medium](https://medium.com/olzzio/y-statements-10eb07b5a177).
[^soad]: Olaf Zimmermann, SOA Decision Modeling(SOAD). "내려진 결정(decisions made)"의 프로젝트별 모델과, 완료 프로젝트에서 수확한 재사용 "내려야 할 결정(decisions required)" 가이드 모델을 구분한다. 가이드 모델은 다음 프로젝트에 맞게 조정해 쓴다. (Zimmermann & Miksovic, "Decisions Required vs. Decisions Made", 2013.) [InfoQ](https://www.infoq.com/articles/ieee-arch-decisions/).
[^kruchten]: Philippe Kruchten, "An Ontology of Architectural Design Decisions"(2004). 결정을 분류하고 결정-결정 관계(constrains/enables/forbids/decomposes/overrides) 및 요구사항·코드로의 추적을 정의한다. [PDF](https://philippe.kruchten.com/wp-content/uploads/2009/07/kruchten-2004-design-decisions.pdf).
[^feedforward]: 과거 ADR을 다음 결정의 입력으로 쓰는 두 전략: 최근 K개를 컨텍스트로 주는 Last-K(arXiv 2604.03826, 이 블로그의 ADR 글에서 다룸)와 관련도 상위 K개를 검색해 few-shot으로 주는 DRAFT("DRAFT-ing Architectural Design Decisions using LLMs", arXiv 2504.08207, ADR 4,911개로 평가). [DRAFT](https://arxiv.org/abs/2504.08207).
[^rfc]: RFC/디자인 문서 문화(Gergely Orosz, Pragmatic Engineer). Google·Stripe·Uber·Amazon 등 다수 기업이 맥락·고려한 대안·버린 아이디어·트레이드오프를 구현 전에 적는다. ADR은 이를 보완하는 더 가벼운 형식이다. [Pragmatic Engineer](https://blog.pragmaticengineer.com/rfcs-and-design-docs/).
[^tanzu]: Pivotal/VMware Tanzu Labs의 인셉션은 균형 잡힌 팀이 목표/리스크/안티골을 잡는데, 긴 프로젝트에서는 약 3개월마다 재-인셉션을 한다. [VMware Tanzu](https://blogs.vmware.com/tanzu/inception-knowing-what-to-build-and-where-you-should-start).
