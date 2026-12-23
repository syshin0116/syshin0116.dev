---
title: "AI 자동화 전에 짚어야 할 현행 업무(as-is) 분석"
date: 2026-05-28
tags:
  - AI
  - AX
  - AX-Engineering
  - as-is
  - process-discovery
  - work-as-done
  - cognitive-task-analysis
  - bpmn
  - process-mining
  - ADR
  - DX
draft: false
enableToc: true
description: "AI로 자동화하기 전에 사람이 실제로 일하는 방식(as-is)을 관찰, CDM 인터뷰, process mining, 코드 분석으로 확인하는 방법을 다룬다. 확인한 절차는 Wiki에, 공식 절차와 다르게 하는 이유는 ADR에 남긴다."
summary: "담당자가 설명하는 절차(Work-as-Imagined)와 현장에서 실제로 하는 일(Work-as-Done)은 다르다. 확인할 내용에 맞춰 SIPOC, BPMN, CDM, process mining 같은 도구를 고르는 기준과 CDM 인터뷰 4단계, 로그와 코드로 알 수 있는 범위를 정리한다. as-is 분석 결과로 프로젝트 계획이 바뀐 사례와 Wiki, ADR 기록 방법도 다룬다."
published: 2026-05-28
modified: 2026-12-23
---

## 들어가며: 설명과 다른 실제 업무

회의실에서 담당자에게 "이 업무 어떻게 하세요?"라고 물으면 단계가 분명하고 예외가 없는 절차를 듣게 된다. 현장에서는 담당자가 의식하지 못한 채 처리하는 예외와 우회가 일을 돌아가게 한다. 설명만 듣고 자동화하면 이 부분이 빠져 AI가 실제 업무에서 작동하지 않는다. 이 글은 사람이 지금 일하는 방식(as-is)을 관찰, 인터뷰, 로그, 코드로 확인하고 기록하는 방법을 다룬다.

McDonald's와 IBM의 AI 드라이브스루 주문은 100개 넘는 매장에서 2년간 테스트한 뒤 2024년 7월 중단됐다.[^mcd] 업계 애널리스트가 전한 정확도는 80%대 초중반으로, 사업성이 있다고 본 95%에 못 미쳤다.[^mcdacc] CNBC는 익명 관계자를 인용해 억양과 방언, 배경 소음과 주변 대화를 구분하는 데 어려움이 있었다고 보도했다.[^mcdnoise] 회사가 원인을 공식적으로 밝히지는 않았지만, 보도된 문제는 모두 실제 주문 환경에서 나온다.

> [!note] 시리즈 안내
> AX Engineering 시리즈의 2편이다. 1편 [[01-고객이-원하는-걸-모를-때의-요구사항-발굴|요구사항 발굴]]에 이어지며, 다음 글은 [[03-AI-프로젝트-인테이크-양식-설계|3편: 인테이크 양식 설계]]다.

---

## Work-as-Imagined와 Work-as-Done

안전공학자 Erik Hollnagel의 Safety-II는 이 차이를 *Work-as-Imagined*(상상된 업무)와 *Work-as-Done*(실제 수행된 업무)으로 구분한다.[^safety2]

- Work-as-Imagined: 관리자나 설계자가 생각하는, 또는 매뉴얼에 적힌 절차. 조건이 일정하고 사람은 규칙대로 움직인다고 가정한다.
- Work-as-Done: 현장에서 실제로 하는 일. 사람들은 바뀌는 조건에 맞춰 절차를 계속 조정하고, 그 조정 덕분에 일이 돌아간다.

Hollnagel에 따르면 둘 사이에는 항상 차이가 있다. AI 에이전트 도입 기업 20곳을 정리한 한 글에는 고객 온보딩 절차가 문서상 12단계였지만, 분석가 셋이 일하는 모습을 관찰하니 47단계였던 자산운용사가 나온다. 컴플라이언스 팀에 보내는 비공식 Slack 세 건, "다들 그냥 아는" 엑셀 두 개, 계약이 만료된 벤더와의 월간 점검이 포함돼 있었다.[^wealth] 문서대로 12단계만 자동화했다면 나머지 35단계를 놓쳤을 것이다.

아래는 네 단계 절차에서 생길 수 있는 차이의 예다. 점선이 공식 절차에 없는 작업이고, as-is 분석에서 이유를 확인할 대상이다.

```mermaid
flowchart TB
  B1["접수"] --> B2["검토"]
  B2 --> B3["승인"]
  B3 --> B4["처리"]
  B2 -.->|"우회"| X1["개인 엑셀 대조"]
  B3 -.->|"예외"| X2["이메일 승인"]
  B4 -.->|"관행"| X3["한 번 더 확인"]
```

IBM Watson for Oncology에서도 학습 자료와 현장의 차이가 문제가 됐다. Memorial Sloan Kettering과 만든 이 제품은 전문가가 작성한 가상 환자 사례(synthetic cases)로 학습했고, 쓸모없거나 위험한 권고를 낸다는 비판을 받았다. MD Anderson이 별도로 진행한 Oncology Expert Advisor는 약 6,200만 달러를 쓴 뒤 2016년 제품이 되지 못하고 중단됐다.[^watson]

---

## 관찰과 분석 도구

Contextual Inquiry는 회상이나 회의실 설명에서 추론, 동기, 멘탈 모델이 빠지기 때문에 일이 벌어지는 현장에서 관찰하라고 한다.[^ci] 린 생산의 현지현물(現地現物, Gemba walk)도 보고서 대신 현장을 직접 보라는 실천이다.[^gemba]

관찰에 앞서 업무의 범위를 정하고, 관찰한 내용은 다른 사람이 읽을 수 있는 표기로 남겨야 한다. 확인할 내용에 따라 다음 도구를 쓴다.

| 확인할 것 | 도구 | 출처 |
|-----------|------|------|
| 업무 범위, 입력과 출력을 주고받는 사람 | SIPOC | Six Sigma / TQM[^sipoc] |
| 핸드오프, 대기, 재작업이 많은 지점 | Value Stream Mapping | Toyota 생산방식[^vsm] |
| 프로세스의 순서와 분기 | BPMN 2.0 | OMG / ISO 19510[^bpmn] |
| 위임할 수 있는 단위의 과제 | Hierarchical Task Analysis | Annett & Duncan, 1967[^hta] |
| 고객, 직원, 시스템 사이의 협업 | Service Blueprinting | Shostack, HBR 1984[^blueprint] |
| 전문가가 설명하지 못하는 판단 | Cognitive Task Analysis / CDM | Klein; Hoffman et al. 1998[^cta][^cdm] |
| 현장에서만 보이는 동작과 예외 | Gemba / Contextual Inquiry | Lean; Beyer & Holtzblatt[^gemba][^ci] |

모두 쓸 필요는 없다. SIPOC으로 범위를 정하고 현장을 관찰한 뒤 BPMN으로 그리는 구성에서 시작해, 판단이 많은 업무면 CDM을, 여러 부서를 오가는 업무면 Value Stream Mapping이나 Service Blueprinting을 더한다.

결과가 쓸 만한지는 옆에 띄워 둔 엑셀, 이메일로 받는 승인, "혹시 몰라" 한 번 더 확인하는 단계처럼 사람들이 실제로 쓰는 것이 들어 있는지로 판단한다.[^asis] 이런 항목이 하나도 없다면 공식 절차를 옮겨 그렸을 가능성이 크다.

---

## 전문가의 판단을 끌어내는 CDM 인터뷰

관찰로는 전문가의 판단 이유까지 알 수 없고, 숙련자일수록 자기 판단 과정을 설명하기 어려워한다. Cognitive Task Analysis(CTA)는 이 문제를 다루는 인터뷰 기법 묶음이다.[^cta] 그중 Critical Decision Method(CDM)는 Gary Klein의 Recognition-Primed Decision 연구에 뿌리를 둔 방법으로, 실제로 겪은 사건 하나를 여러 번 되짚으며 묻는다.[^cdm] 순서는 네 단계다.[^cdmsteps] 질문 예시는 1편의 견적 검토 업무에 맞춰 적었다.

| 단계 | 하는 일 | 질문 예시 |
|------|---------|-----------|
| 1. 사건 선택 | 구체적인 사건 하나를 처음부터 끝까지 이야기하게 한다 | "최근에 견적서를 따로 빼 둔 일을 하나 이야기해 주세요." |
| 2. 시간순 정리 | 주요 시점과 판단이 바뀐 지점을 표시한다 | "이상하다고 느낀 건 어느 항목을 볼 때였나요?" |
| 3. 심화 질문 | 지점마다 단서, 예상, 목표, 검토한 대안을 묻는다 | "무엇을 보고 그렇게 판단했나요? 다른 방법도 생각했나요?" |
| 4. 가정 질문 | 조건을 바꾸면 판단이 달라지는지 묻는다 | "처음 거래하는 업체였다면 어떻게 했을까요?" |

CDM으로 얻는 내용은 ADR의 항목과 거의 일대일로 대응한다.

| CDM 인터뷰에서 얻는 것 | ADR 항목 |
|----------------------|--------------------|
| 상황 (background) | Context |
| 문제와 단서 (cues) | Problem |
| 고려한 대안 (options) | Considered options |
| 선택한 이유 (rationale) | Decision drivers |
| 결과 (outcome) | Consequences |

그래서 CDM 인터뷰 기록은 이미 내려진 결정의 ADR을 나중에 복원하는 데 쓸 수 있다. 이 기록이 다음 프로젝트의 인터뷰 질문으로 이어지는 과정은 [[06-구현에서-드러나는-요구사항과-ADR-피드포워드|6편]]에서 다룬다.

---

## 로그로 확인할 수 있는 것과 없는 것

시스템 이벤트 로그를 쓰는 process mining과 데스크톱의 클릭과 키 입력을 쓰는 task mining은 실제 프로세스를 자동으로 재구성한다. Gartner는 2025년 task mining을 "백오피스 도구에서 엔터프라이즈 AI의 전략적 인에이블러로 진화 중"이라고 표현했고,[^mining] 2026년에는 object-centric process mining(OCPM)과 실시간 process intelligence가 주요 흐름으로 꼽힌다.[^mining2026] 담당자의 설명이 실제와 맞는지 데이터로 검증할 수 있다는 점이 장점이다.

로그만으로는 이유를 알 수 없다. 인류학자 Clifford Geertz는 Gilbert Ryle의 예를 빌려, 눈꺼풀이 움직였다는 기록(thin description)과 그것이 윙크인지 경련인지까지 담은 해석(thick description)을 구분했다.[^thick] 마이닝 결과는 앞쪽에 해당한다. 어떤 경로를 많이 쓰는지는 마이닝으로 찾고, 그 경로를 쓰는 이유와 예외 처리는 사람에게 묻는다.

일어나지 않은 일도 로그에 남지 않는다. 한 프로젝트에서 가장 치명적인 결함은 긴 작업이 완료되지 않고 계속 "진행 중"으로 표시되는 문제였다. 워커가 죽으면 종료 이벤트가 발행되지 않는 것이 원인이었다. 발행되지 않은 이벤트는 로그만 봐서는 찾기 어렵고, 코드를 읽거나 있어야 할 이벤트의 목록과 대조해야 드러난다.

---

## 레거시 코드에서 as-is 확인하기

기존 시스템을 재사용하거나 리팩토링할 때는 코드도 as-is의 출처가 된다. 앞의 결함이 나온 프로젝트에서는 재사용할 런타임의 현재 동작을 여러 에이전트로 역공학했다. 접수, 큐잉, 워커, 스트리밍, 영속, 전송, 화면을 병렬로 읽어 결함 후보를 뽑고, 후보마다 반박할 근거가 있는지 코드에서 다시 확인했다. 코드로 확정된 후보는 일부였고, 정황상 유력한 수준에 머문 것이 더 많았으며, 재확인에서 기각된 것도 있었다.

판단의 단서가 주석에 남아 있기도 했다. 한 함수에는 "워커가 저장 후 완료 전에 중단되면 진행 중 상태로 남아 화면이 실패로 잘못 표시된다"는 주석이 있었다. 하지만 이것이 실제로 문제가 되는 조건은 코드 밖에서 확인해야 했다. 작업이 길수록 워커가 오래 살아 있어 강제 종료될 가능성이 커진다는 운영 조건을 알아야 긴 작업에서만 실패하는 이유를 설명할 수 있었다.

이렇게 만든 문서는 특정 커밋 시점의 기록이다. 코드가 바뀌면 맞지 않게 되므로, 산출물에 "유지보수하지 않는 스냅샷"이라고 표시해 두었다.

---

## as-is 분석이 바꾸는 프로젝트 계획

### 디지털 기록이 없는 조직

업무가 디지털화되지 않은 곳에는 분석할 이벤트 로그가 없다. 프로세스가 종이와 기억에만 있으면 관찰과 CDM으로 확인하는 수밖에 없다. 국내에서 "DX 없이는 AX도 없다"고 하는 이유이기도 하다.[^dxax]

이때는 디지털 기록이 없다는 사실이 첫 번째 분석 결과이고, "AX보다 DX가 먼저"라는 결론도 프로젝트의 산출물이 된다. BCG에 따르면 AI 선도 기업은 자원의 70%를 사람과 프로세스에, 20%를 기술과 데이터에 쓴다.[^bcg] MIT CISR의 기업 AI 성숙도 모델도 데이터 사일로 통합을 2단계의 전제조건으로 둔다.[^cisr]

### 현장을 아는 사람의 참여

국내 한 물류기업은 배송 지연 알림 AI를 IT팀 주도로 만들었고, 현장 기사들은 완성된 뒤에야 처음 써 봤다. 기사들의 업무 패턴이 기준에 반영되지 않아 알림의 약 40%가 "불필요"로 평가됐다.[^logistics] 삼성SDS는 2025년부터 팀마다 프로세스와 데이터를 잘 아는 'AI Crew'를 두고 유스케이스를 찾는다.[^kr]

IBM Garage는 Mueller와 일할 때 임원 워크숍 전에 일주일 동안 현장에서 계약자들의 작업을 조사했고, 8주 안에 앱을 만들었다.[^mueller]

### 재설계에서 재사용으로 바뀐 프로젝트

내가 참여한 한 프로젝트는 "레거시 코드는 참고만 하고 전부 새로 짠다"(from-scratch)는 결정으로 출발했다. 그런데 레거시 런타임과 스키마를 역공학해 보니 검증해야 할 테스트가 몇 개뿐일 만큼 실제 변경 범위가 작았다. 결정을 적은 지 며칠 만에 회의에서 방향이 바뀌었고, 그 결정은 곧 공식 폐기됐다. 대부분의 코드를 가져와 리팩토링하고 DB는 유지하기로 했다.

재설계를 전제로 한 데이터 모델 결정들도 함께 폐기하고, 기존 스키마를 유지하면서 AI로 보강하는 쪽으로 바꿨다. as-is를 먼저 확인했다면 이 결정들은 처음부터 달라졌을 것이다.

---

## as-is 결과를 Wiki와 ADR에 남기기

확인한 내용은 성격에 따라 나누어 기록한다.

- 지금 실제로 하는 절차는 [[llm-wiki|LLM Wiki]]에 BPMN이나 서비스 블루프린트와 설명으로 남긴다.
- 공식 절차와 다르게 하는 이유는 ADR에 남긴다. 차이 하나가 ADR 하나의 후보다.
- 그림은 BPMN 2.0처럼 특정 제품에 묶이지 않는 표기로 그린다. BPMN 2.0은 OMG 표준이자 ISO/IEC 19510이다(2011년 릴리스, 2013년 ISO 등재).[^bpmn]

견적 검토에서 공식 절차에는 없지만 김 과장에게 물어보는 우회를 찾았다면 다음과 같이 적는다.

```markdown
# ADR: 이상 견적 1차 스크리닝은 AI, 최종 판단은 전문가 게이트
- 배경(as-is): 담당자가 전건 육안 검토, "이상한 것"만 분리해 김 과장에게 확인
- 문제: "이상하다"의 기준이 1인의 암묵지에 있음(속인화, 재현 불가)
- 후보: (a) 규칙 기반 필터 (b) AI 1차 스크리닝 (c) 현행 유지
- 선택: (b) AI 1차 스크리닝 + 전문가 확인 게이트
- 이유: 기준이 비정형이라 규칙화 어렵고, 전문가 1인 의존은 병목
- 결과: 스크리닝 재현성 확보. 단 김 과장의 라벨이 곧 학습 데이터가 됨(→ 5편)
```

기록된 ADR을 이후 작업에서 쓰는 방법은 [[agentic-decision-workflow|agentic decision workflow]]에 정리했다.

---

## 정리

as-is 분석을 마쳤는지는 다음 항목으로 확인한다.

1. 최소 한 번은 실제 업무를 옆에서 관찰했다.
2. 공식 절차와 실제 절차의 차이를 목록으로 만들고, 차이마다 이유를 확인했다.
3. 판단이 필요한 단계는 실제 사건을 놓고 전문가에게 CDM으로 물었다.
4. 로그가 있으면 관찰 결과와 대조했고, 없으면 DX가 먼저 필요한지 판단했다.
5. 재사용할 시스템이 있으면 문서 대신 코드에서 동작을 확인했다.

[[03-AI-프로젝트-인테이크-양식-설계|3편]]에서는 이 결과를 프로젝트 착수 전에 채우는 한 장짜리 양식으로 정리한다.

---

## 참고 자료

### Work-as-Done · 인지 포착

- [From Safety-I to Safety-II: A White Paper (Hollnagel, Wears, Braithwaite, 2015 / AHRQ PSNet)](https://psnet.ahrq.gov/issue/safety-i-safety-ii-white-paper)
- [Cognitive Task Analysis: Eliciting Expert Cognition in Context (Brown, Power, Gore, Organizational Research Methods, 2025)](https://journals.sagepub.com/doi/10.1177/10944281241271216)
- [Use of the Critical Decision Method to Elicit Expert Knowledge (Hoffman, Crandall, Shadbolt, Human Factors, 1998)](https://journals.sagepub.com/doi/10.1518/001872098779480442)
- [Contextual Inquiry (Nielsen Norman Group)](https://www.nngroup.com/articles/contextual-inquiry/)
- [Thick description (Geertz, 1973)](https://en.wikipedia.org/wiki/Thick_description)

### 프로세스 표기 · 분석

- [BPMN 2.0 / ISO 19510 (OMG)](https://www.omg.org/spec/BPMN/2.0/About-BPMN)
- [Hierarchical Task Analysis (Annett & Duncan, 1967 / Stanton)](https://eprints.soton.ac.uk/73988/1/Hierarchical_Task_Analysis_Stanton.pdf)
- [Designing Services That Deliver (Shostack, HBR 1984)](https://hbr.org/1984/01/designing-services-that-deliver)
- [SIPOC (Six Sigma)](https://sixsigmadsi.com/what-is-a-sipoc-model-in-six-sigma/)
- [As-Is to-Be Process Mapping (SAP Signavio)](https://www.signavio.com/wiki/process-discovery/as-is-to-be-process-mapping/)

### Process / Task mining (2025~2026)

- [What is Task Mining (Mimica, citing 2025 Gartner Market Guide)](https://www.mimica.ai/articles/what-is-task-mining)
- [6 trends shaping process mining in 2026 (Process Excellence Network)](https://www.processexcellencenetwork.com/process-mining/articles/6-trends-shaping-process-mining-in-2026)

### 사례 · DX선행

- [How IBM Watson Overpromised and Underdelivered on AI Health Care (IEEE Spectrum)](https://spectrum.ieee.org/how-ibm-watson-overpromised-and-underdelivered-on-ai-health-care)
- [McDonald's ending its drive-thru AI test (Restaurant Business)](https://www.restaurantbusinessonline.com/technology/mcdonalds-ending-its-drive-thru-ai-test)
- [I Studied 20 Companies Using AI Agents (Medium)](https://medium.com/age-of-awareness/i-studied-20-companies-using-ai-agents-heres-why-most-will-fail-68c7413bce03)
- [기업 AI 도입 실패 원인 (windyflo)](https://blog.windyflo.com/blog/ai-agent-adoption-failure/)
- [AI and Enterprise Design Thinking / Mueller (IBM)](https://www.ibm.com/think/topics/ai-and-enterprise-design-thinking)
- [Enterprise Design Thinking framework (IBM)](https://www.ibm.com/training/enterprise-design-thinking/framework)
- [Where's the Value in AI? BCG 10-20-70 (BCG, 2024)](https://www.prnewswire.com/news-releases/ai-adoption-in-2024-74-of-companies-struggle-to-achieve-and-scale-value-302285294.html)
- [Building Enterprise AI Maturity (MIT CISR)](https://cisr.mit.edu/publication/2024_1201_EnterpriseAIMaturityModel_WeillWoernerSebastian)
- [DX 없이는 AX도 없다 (flow.team)](https://platform.flow.team/blog/noai-without-dx)

[^watson]: Watson for Oncology(Memorial Sloan Kettering과 개발)와 MD Anderson의 Oncology Expert Advisor는 서로 다른 프로젝트다. 가상 환자 사례 학습과 권고 품질 비판은 앞의 제품에, 약 6,200만 달러 지출과 2016년 중단은 뒤의 프로젝트에 관한 내용이다. IBM은 2022년 Watson Health를 매각했다. [IEEE Spectrum](https://spectrum.ieee.org/how-ibm-watson-overpromised-and-underdelivered-on-ai-health-care).
[^mcd]: McDonald's와 IBM의 AI 자동 주문(드라이브스루)은 100개 넘는 매장에서 약 2년 테스트 후 2024년 7월 26일까지 종료됐다. [Restaurant Business](https://www.restaurantbusinessonline.com/technology/mcdonalds-ending-its-drive-thru-ai-test).
[^mcdacc]: BTIG 애널리스트 Peter Saleh의 발언. McDonald's는 정확도에 관한 언급을 거절했다. [NBC News](https://www.nbcnews.com/business/business-news/mcdonalds-end-ai-drive-test-ibm-rcna157603).
[^mcdnoise]: CNBC 보도를 인용한 [Global News](https://globalnews.ca/news/10573231/mcdonalds-ai-drive-thru-end).
[^safety2]: Erik Hollnagel, Robert Wears, Jeffrey Braithwaite, "From Safety-I to Safety-II: A White Paper"(2015). Work-as-Imagined(이상화된 공식 절차)와 Work-as-Done(실제 수행) 사이엔 항상 간극이 있고, Work-as-Imagined는 성능이 실제 조건에 맞춰 끊임없이 조정돼야 한다는 점을 무시한다. [AHRQ PSNet](https://psnet.ahrq.gov/issue/safety-i-safety-ii-white-paper).
[^ci]: Contextual Inquiry(Hugh Beyer & Karen Holtzblatt, Contextual Design). 회상·회의실 설명은 추론·동기·멘탈 모델을 빠뜨리므로 현장 관찰이 필요하다. 네 원칙: context, partnership, interpretation, focus. [NN/g](https://www.nngroup.com/articles/contextual-inquiry/).
[^gemba]: Gemba walk(현지현물, genchi genbutsu)는 Toyota 생산방식/린의 "보고서 말고 현장에 가서 직접 보라"는 실천이다.
[^asis]: 좋은 as-is 맵은 의도된 프로세스가 아니라 실제 프로세스를 담아야 하며, 옆 엑셀·이메일 승인·반복 확인처럼 사람들이 실제로 쓰는 것을 포함해야 한다. [SAP Signavio, As-Is/To-Be Process Mapping](https://www.signavio.com/wiki/process-discovery/as-is-to-be-process-mapping/).
[^sipoc]: SIPOC(Suppliers, Inputs, Process, Outputs, Customers)는 Six Sigma/TQM 계보(Deming 시스템 사고; 흔히 Peter Scholtes에 귀속)의 매크로 스코핑 맵이다. [Six Sigma DSI](https://sixsigmadsi.com/what-is-a-sipoc-model-in-six-sigma/).
[^vsm]: Value Stream Mapping은 Toyota 생산방식에서 나와 Rother & Shook의 *Learning to See*로 대중화됐다. 흐름에서 가치 창출과 낭비(대기·핸드오프·재작업)를 구분한다.
[^bpmn]: BPMN은 BPMI(2004)에서 시작해 OMG로 이관(2005~2006 채택), BPMN 2.0은 2011년 릴리스되고 ISO/IEC 19510:2013으로 국제 표준화됐다. 비즈니스도 읽을 수 있으면서 구현에 충분히 정밀한 플로차트 표기. [OMG](https://www.omg.org/spec/BPMN/2.0/About-BPMN).
[^hta]: Hierarchical Task Analysis는 John Annett & K.D. Duncan, "Task Analysis and Training Design"(Occupational Psychology 41, 1967)에서 처음 기술됐다. 상위 과제를 하위 과제·계획의 위계로 분해한다. [Stanton 정리](https://eprints.soton.ac.uk/73988/1/Hierarchical_Task_Analysis_Stanton.pdf).
[^blueprint]: Service Blueprinting은 G. Lynn Shostack, "Designing Services That Deliver"(Harvard Business Review, 1984)에서 도입됐다. line of visibility를 기준으로 front-stage/back-stage 행위를 매핑한다. [HBR](https://hbr.org/1984/01/designing-services-that-deliver).
[^cta]: Cognitive Task Analysis는 복잡 과제 수행에 필요한 인지 과정을 끌어내는 인터뷰 기법 묶음으로, 전문가가 자기 인지 과정을 성찰하기 어렵다는 문제 때문에 존재한다. 대표 방법이 CDM과 ACTA. Brown, Power, Gore, "Cognitive Task Analysis: Eliciting Expert Cognition in Context"(Organizational Research Methods, 2025)는 이를 AI가 *대체*가 아니라 *보조*하는 의사결정 맥락으로 재정리한다. [SagePub](https://journals.sagepub.com/doi/10.1177/10944281241271216).
[^cdm]: Critical Decision Method는 Gary Klein의 Recognition-Primed Decision(자연주의적 의사결정)에 기반해 실제 결정적 사건을 인지 탐침으로 거슬러 캐묻는 회고 인터뷰다. 대표 방법론 논문: Hoffman, Crandall, Shadbolt, "Use of the Critical Decision Method to Elicit Expert Knowledge"(Human Factors, 1998). [SagePub](https://journals.sagepub.com/doi/10.1518/001872098779480442).
[^cdmsteps]: 네 단계 구성은 McHugh, Sieck, Smith의 CDM 설명을 따랐다. "Use of Cognitive Field Research Methods to Investigate Cultural Groups"(CogSci 2006). [eScholarship](https://escholarship.org/uc/item/0vx9s07v).
[^thick]: thick description은 Clifford Geertz, "Thick Description: Toward an Interpretive Theory of Culture"(1973)가 Gilbert Ryle의 thin/thick 구분(눈꺼풀 경련 vs 공모의 윙크)을 빌려 제시했다. 관찰 가능한 동작이 아니라 그 뒤의 의미·의도·맥락을 담는다. [Wikipedia](https://en.wikipedia.org/wiki/Thick_description).
[^mining]: 2025 Gartner Market Guide for Task Mining은 task mining을 "백오피스 도구에서 엔터프라이즈 AI의 전략적 인에이블러로 진화 중"이라 표현한다. process/task intelligence가 실제 '무엇'을 공급하고 AI가 그 위에서 작동하는 패턴. [Mimica(Gartner 인용)](https://www.mimica.ai/articles/what-is-task-mining).
[^mining2026]: 2026년 process mining 트렌드로 object-centric process mining(OCPM), 정적 리포팅에서 실시간 process intelligence로의 이동, generative AI/RPA와의 통합이 꼽힌다. [Process Excellence Network](https://www.processexcellencenetwork.com/process-mining/articles/6-trends-shaping-process-mining-in-2026).
[^bcg]: BCG "Where's the Value in AI?"(2024). 선도 기업의 자원 배분은 알고리즘 10%, 기술과 데이터 20%, 사람과 프로세스 70%다. [PR](https://www.prnewswire.com/news-releases/ai-adoption-in-2024-74-of-companies-struggle-to-achieve-and-scale-value-302285294.html).
[^cisr]: MIT CISR 기업 AI 성숙도 모델(Weill/Woerner/Sebastian). 데이터 사일로 통합이 2단계 전제조건이고, 1~2단계 기업은 재무 성과가 업계 평균을 밑돈다. [CISR](https://cisr.mit.edu/publication/2024_1201_EnterpriseAIMaturityModel_WeillWoernerSebastian).
[^dxax]: "DX 없이는 AX도 없다 - 디지털 데이터가 있어야 AI를 학습시키고, 프로세스가 디지털화돼 있어야 AI를 현장에 붙인다." [flow.team](https://platform.flow.team/blog/noai-without-dx).
[^kr]: 삼성SDS는 2025년부터 팀별로 프로세스·데이터 이해도가 높은 'AI Crew'를 두고 유스케이스를 발굴·확산한다. 국내 SI의 AX 전환 맥락 참고: [youngju.dev](https://www.youngju.dev/blog/culture/2026-03-23-si-industry-ai-transformation-career-guide)(실무자 블로그).
[^mueller]: IBM Garage는 Mueller Inc 프로젝트에서 임원 워크숍 전에 일주일간 현장에서 계약자들의 실제 작업을 관찰한 뒤, 8주 이내에 견적 앱을 구축했다. [IBM](https://www.ibm.com/think/topics/ai-and-enterprise-design-thinking).
[^wealth]: AI 에이전트 도입 기업 20곳을 정리한 글에 소개된 자산운용사 사례. 고객 온보딩이 문서상 12단계였으나 실제 관찰 시 47단계(비공식 Slack 컴플라이언스 문의, 비공식 엑셀, 계약 만료 벤더 월간 점검 포함)였다. 개별 기업 비식별 2차 정리 자료임에 유의. [Medium, "I Studied 20 Companies Using AI Agents"](https://medium.com/age-of-awareness/i-studied-20-companies-using-ai-agents-heres-why-most-will-fail-68c7413bce03).
[^logistics]: 국내 한 물류기업의 배송 지연 알림 AI 사례(블로그 정리, 기업 비식별). IT팀 주도 설계로 현장 기사 업무 패턴을 반영하지 못해 알림의 약 40%가 불필요로 평가됐다. [windyflo 블로그](https://blog.windyflo.com/blog/ai-agent-adoption-failure/).
