---
title: "AI-ready 데이터의 오해와 준비 방법"
date: 2026-05-29
tags:
  - AI
  - AX
  - AX-Engineering
  - data-readiness
  - context-engineering
  - data-contract
  - semantic-layer
  - rag
  - MLOps
draft: false
enableToc: true
description: "AI-ready 데이터는 용도가 정해져야 정의할 수 있다. 데이터 계약과 시맨틱 레이어, 컨텍스트 엔지니어링의 기준과 레거시 스키마에서 타협한 사례를 정리한다."
summary: "용도에 따라 달라지는 데이터 준비도를 Gartner, Snowflake, Data Readiness Levels로 설명한다. 틀렸을 때 에러를 내는 시맨틱 레이어와 text-to-SQL을 dbt 벤치마크로 비교하고, 데이터 계약, 컨텍스트 엔지니어링, LLM Wiki와 ADR을 AI용 데이터로 쓰는 방법을 다룬다. 레거시 스키마를 유지하며 뷰로 보강한 사례와 인테이크 확인 항목을 함께 정리한다."
published: 2026-05-29
modified: 2026-12-23
---

## "AI-ready로 만들어 주세요"라는 요청의 빈칸

AI 프로젝트에서 고객은 흔히 "우리 데이터를 AI-ready로 만들어 주세요"라고 말한다. 그런데 용도를 정하지 않으면 무엇을 준비해야 하는지도 정할 수 없다. Gartner는 데이터를 미리, 범용으로 AI-ready 상태로 만드는 방법은 없으며 준비도는 사용 목적에 따라 정의된다고 설명한다.[^gartner]

그래서 준비는 용도를 묻는 데서 시작한다. 용도가 정해지면 데이터 제공 쪽에서는 데이터 계약과 시맨틱 정의를 만들고, AI에 전달하는 쪽에서는 필요한 정보만 구조화해 넣는다. 이 글은 두 작업의 기준과 실제 프로젝트에서 타협한 지점을 정리한다.

> [!note] 시리즈 안내
> AX Engineering 시리즈의 5편이다. 앞 글 [[04-AI-위임-범위-결정-능력보다-검증-비용|AI 위임 범위 결정]]에서 맡길 일을 정했다면, 이 글은 그 일에 필요한 정보와 포맷, 즉 인테이크 양식의 4번 칸을 다룬다.

---

## 용도에 따라 달라지는 데이터 준비도

Snowflake의 AI-Ready Data Framework는 62개 요구사항을 점수화하는데, 워크로드마다 적용하는 기준이 다르다. 단순 조회(Scan)는 8개, RAG는 27개, 에이전트는 37개, 모델 학습은 50개를 본다.[^snowflake] 같은 데이터셋이라도 용도에 따라 준비도 점수가 달라진다.

준비도를 단계로 나눠 말할 때는 Neil Lawrence의 Data Readiness Levels가 쓸 만하다.[^drl]

- 밴드 C(접근성): 기계가 읽을 수 있고 윤리적으로 다룰 수 있다.
- 밴드 B(충실성): 정확하고 대표성이 있으며 결측과 오류를 처리했다.
- 밴드 A(적합성): 특정 과제에 적합하다. 라벨링이나 새 수집이 필요할 수 있다.

밴드 A는 과제가 정해져야 평가할 수 있다. Amazon의 채용 도구가 이 단계를 놓친 사례다. 10년치 이력서로 학습했는데, 그 데이터에 담긴 것은 "최고의 인재"보다 Amazon이 과거에 뽑은 사람의 특징이었다. 도구는 여성 관련 표현이 있는 이력서를 깎아내렸고 결국 폐기됐다.[^amazon]

고객에게 물을 때는 수치로 답하게 한다. AWS의 GenAI 평가 질문지는 "이 데이터 중 몇 %가 지금 접근 가능한가(예: 85%), 몇 %가 GenAI 품질 기준을 충족하는가(예: 78%, 목표 95%)"를 묻는다.[^aws]

---

## 데모와 프로덕션 사이의 데이터 작업

데모가 잘 돌아가면 데이터 준비도 끝난 것처럼 보이기 쉽다. Google의 2015년 논문 "Hidden Technical Debt in Machine Learning Systems"는 실제 ML 시스템에서 모델 코드는 작은 일부이고 데이터 수집, 검증, 서빙, 모니터링 같은 주변 인프라가 훨씬 크다는 것을 그림으로 보여준다. 하나를 바꾸면 전체가 바뀐다는 CACE(Changing Anything Changes Everything) 원리도 이 논문에서 나왔다.[^sculley] 저자들은 마감에 쫓겨 손쉬운 신호를 가져다 쓰면 부채가 조용히 쌓인다고 경고한다.

파일럿이 프로덕션이나 성과로 이어지지 않는다는 조사도 여럿 있다. 다만 "실패"의 정의가 서로 달라 수치를 직접 비교할 수는 없다.

| 출처 | 수치 | 출처가 든 원인 |
|------|------|-------------|
| Gartner (2024 예측)[^gartner30] | GenAI 프로젝트 30% 이상이 PoC 후 폐기 | 데이터 품질, 리스크 통제, 비용, 불명확한 가치 |
| MIT NANDA (2025)[^nanda] | GenAI 파일럿 약 95%가 P&L 효과 없음 | 학습과 통합의 격차(모델 품질은 원인이 아니라고 봄) |
| IDC/Lenovo (2025, 벤더 의뢰)[^idc] | PoC 33개 중 4개만 프로덕션 도달 | 데이터, 프로세스, IT 인프라 준비도 부족 |

세 조사가 든 원인은 모두 모델 성능 바깥에 있다. Gartner의 2026년 조사에서도 AI에 성공한 조직은 데이터와 분석 기반에 최대 4배 더 투자했다.[^gartner4x]

---

## 데이터 제공 쪽의 준비: 시맨틱 레이어와 데이터 계약

### 틀렸을 때 에러를 내는 구조

LLM이 데이터를 질의할 때는 정답률과 함께 틀리는 방식을 봐야 한다. dbt의 2026년 벤치마크는 LLM이 SQL을 직접 쓰는 방식(text-to-SQL)과, 지표와 관계를 미리 정의한 시맨틱 레이어에 질의하는 방식을 비교했다. 데이터셋 하나에서 질문 11개를 20번씩 실행한 결과다.[^dbt]

| 조건 | 모델 | 시맨틱 레이어 | text-to-SQL |
|------|------|------|------|
| 모델링을 보강한 데이터 | Claude Sonnet 4.6 | 98.2% | 90.0% |
| 모델링을 보강한 데이터 | GPT-5.3-Codex | 100% | 84.1% |
| 보강 전, 전체 질문 | 두 모델 동일 | 72.7% | 64.5% |

text-to-SQL이 실패하면 그럴듯하지만 틀린 숫자가 나온다. 시맨틱 레이어는 정의된 범위를 벗어난 질문에 에러를 낸다. 틀린 답은 사용자가 의심하지 않으면 그대로 쓰이지만 에러는 바로 드러난다.

반대로 모델링하지 않은 질문에는 시맨틱 레이어가 답하지 못한다. 보강 전에 이 범위를 벗어난 질문에서는 정답률이 0%였다. 그래서 dbt는 임시 분석과 작은 데이터셋에는 text-to-SQL을 권한다. 반복해서 쓰고 틀리면 안 되는 지표는 시맨틱 레이어에 정의하고, 탐색용 질문은 text-to-SQL로 처리하는 식으로 나눌 수 있다. 이 수치가 시맨틱 레이어를 파는 회사의 자체 측정이라는 점은 감안해야 한다. text-to-SQL 자체는 [[llm-text-to-sql|Text-to-SQL]] 글에서 자세히 다뤘다.

### 스프레드시트 대신 요청할 것

인테이크에서 엑셀 파일만 받으면 컬럼의 의미, 품질 기준, 담당자를 다시 물어야 한다. Open Data Contract Standard(ODCS, 2025년 12월 v3.1.0)는 스키마, 품질 규칙, SLA, 소유자를 기계가 읽을 수 있는 형식으로 적는 표준이다.[^odcs] 표준을 그대로 도입하지 않더라도 이 네 항목은 데이터와 함께 요청한다.

---

## 레거시 스키마 위에서 타협한 사례

새로 정리한 스키마에서 시작할 수 있는 프로젝트는 드물다. 내가 참여한 한 멀티벤더 AI 프로젝트도 처음에는 text-to-SQL이 읽기 좋은 스키마를 새로 설계하기로 했다. 그러나 기존 웹과 API가 레거시 스키마를 계속 읽고 쓰고 있어 바꿀 수 없었다. 이 결정은 며칠 만에 회의에서 뒤집혔고 얼마 뒤 공식 폐기됐다.

최종 전략은 레거시 스키마를 그대로 두고 AI에 필요한 만큼만 테이블과 뷰를 더하는 것이었다. 결정 기록에는 대가도 적었다. 안 쓰는 컬럼, 비표준 날짜 표기, ID 타입 불일치, 모호한 명명을 그대로 상속하고, 예외는 AI가 처리하며, text-to-SQL에 맞는 구조는 새로 만든 뷰에서만 부분적으로 확보된다.

새로 만드는 부분에는 LLM이 스키마를 읽는다는 점을 1순위 기준으로 적용했다.

- 테이블과 컬럼 이름만 봐도 뜻이 드러나도록 명명을 통일했다.
- 행 단위 권한 필터는 DB가 처리한다. LLM이 만드는 SQL에 권한 조건을 넣지 않아도 되므로 쿼리가 단순해지고 조건을 빠뜨리는 사고도 막는다.
- 외부 소스의 이름은 적재 단계에서 정제한다.
- status, stage 같은 고정값에는 native ENUM 대신 varchar와 CHECK 제약을 쓴다. ENUM은 생성 SQL에서 캐스팅 문제를 만들고 허용값이 스키마 텍스트에 드러나지 않는다. CHECK 제약은 허용값이 정의에 그대로 적혀 LLM이 스키마와 함께 읽는다.

CHECK 제약에는 중앙 정의가 없어 테이블마다 반복된다는 비용이 있다. 이를 알고도 LLM이 읽기 쉬운 쪽을 골랐고, 스키마 자체가 문서 역할을 하는 효과도 의도했다.

---

## AI에 전달하는 쪽의 준비: 컨텍스트 엔지니어링

데이터를 갖췄어도 추론할 때 무엇을 얼마나 넣을지 정해야 한다. Anthropic은 컨텍스트 엔지니어링의 원칙을 "원하는 결과를 낼 가능성을 극대화하는, 가장 작은 고신호 토큰 집합"을 찾는 것으로 설명한다. 토큰이 많아질수록 모델이 컨텍스트 안의 정보를 정확히 회상하는 능력이 떨어지는 context rot 때문이다.[^context]

실무에서 쓰는 방법은 다음과 같다.

- 구조화: 시스템 프롬프트와 문서를 마크다운 헤더나 XML 섹션으로 나눈다. 마크다운 표는 행과 열의 관계를 보존한다.
- just-in-time 검색: 파일 경로나 쿼리 같은 가벼운 식별자만 먼저 주고, 상세 데이터는 필요할 때 가져온다.
- 독립적으로 읽히는 청크: Anthropic의 Contextual Retrieval은 청크마다 그 청크의 맥락 설명을 붙여 상위 20개 검색 실패율을 35~49%, 리랭커를 함께 쓰면 67% 줄였다.[^contextual]

지식 베이스가 20만 토큰(약 500쪽)보다 작으면 검색 없이 전체를 프롬프트에 넣는 방법도 있다.[^contextual]

같은 프로젝트에서는 현재 페이지, 핵심 상태 요약, 최근 액션을 담은 상황 정보를 대화 메시지로 쌓지 않고 그 턴에만 쓰는 별도 컨텍스트로 주입했다. 메시지로 쌓으면 같은 내용을 매 턴 다시 보내게 되기 때문이다. 상세 데이터는 AI가 도구로 가져오고, 가져온 큰 결과가 쌓이면 미들웨어가 비운다.

토큰을 줄이는 장치가 새 문제를 만들기도 했다. 요약 과정에서 생긴 메타데이터가 오히려 컨텍스트를 넘긴 사례가 있었다. 그래서 확정된 정량값 같은 핵심 도메인 상태는 요약과 잘라내기 대상에서 제외하는 규칙을 함께 뒀다. 줄일 대상보다 보호할 대상을 먼저 정해야 했다.

---

## Wiki와 ADR을 AI용 데이터로 쓰는 방법

데이터 제공 쪽에서 요구하는 명확한 의미와 소유자, AI에 전달하는 쪽에서 요구하는 구조와 독립적인 청크는 [[llm-wiki|LLM Wiki]]와 ADR에서 함께 충족할 수 있다. 헤더 구조를 갖춘 마크다운이고, 문서 하나만 읽어도 뜻이 통하며, 변경을 검토하고 기록하기 때문이다. RAG가 원문에서 조각을 찾아온다면 Wiki와 ADR은 사람이 이미 정제한 내용을 제공한다. 검색 방법별 비교는 [[블로그-검색-실험|검색 실험]]에서 다뤘다.

```mermaid
flowchart TB
  U[용도 결정] --> S["데이터 제공 쪽<br/>계약, 시맨틱 정의"]
  U --> K["업무 지식<br/>Wiki, ADR"]
  S -->|도구로 조회| C["컨텍스트 구성<br/>필요한 토큰만 선택"]
  K -->|문서 단위로 검색| C
  C --> A[AI 추론]
```

수치와 상태는 계약이 있는 데이터에서 조회하고, 업무 규칙과 결정 이유는 Wiki와 ADR에서 가져온다.

이 구조를 유지하려면 자동 검사가 필요하다. 다른 사내 AI 빌더 프로젝트는 실행자가 쓰는 핵심 데이터 구조를 Pydantic 모델과 JSON Schema로 각각 두고, 둘이 어긋나면 테스트가 실패하게 했다. 모든 중첩 모델은 추가 필드를 금지했다(`extra=forbid`). 생산자 쪽에 정본을, 소비자 쪽에 사본을 두고 패키지 간 직접 import는 금지했다.

이 팀은 도구의 예상 실행 시간, 응답 크기, 폴링 필요 여부도 코드에서 데이터 컬럼과 카탈로그로 옮겼다. 그 뒤로는 새 도구를 추가할 때 데이터 한 줄만 넣으면 되고 이미지를 다시 빌드하지 않는다. 난수 ID로만 조회되거나, 표시명이 비어 있거나, 생성 로그가 없는 레코드는 "데이터 준비도 결손"으로 버그 등록했다.

---

## 인테이크에서 확인할 항목

1. 용도: 조회, RAG, 학습, 에이전트 중 무엇에 쓰는지 정한다. 요구 기준은 여기서 갈린다.
2. 현재 상태: 접근 가능한 비율과 품질 기준을 충족하는 비율을 수치로 받는다.
3. 의미와 책임: 스키마, 품질 규칙, SLA, 소유자를 데이터와 함께 받는다.
4. 실패 방식: 답할 수 없는 질문에 에러를 내는지, 그럴듯한 값을 내는지 확인한다.
5. 업무 지식: 규칙과 결정 이유를 마크다운 Wiki와 ADR로 받는다.
6. 제약: 바꿀 수 없는 레거시와 감수할 비용을 기록한다.

준비를 마쳐도 구현 중에는 새 요구사항이 나온다. 다음 글 [[06-구현에서-드러나는-요구사항과-ADR-피드포워드|구현에서 드러나는 요구사항과 ADR 피드포워드]]에서 이를 다룬다.

---

## 참고 자료

### 용도별 데이터 준비도

- [AI-Ready Data (Gartner)](https://www.gartner.com/en/articles/ai-ready-data)
- [Organizations with successful AI invest up to 4x more in data foundations (Gartner, 2026-04)](https://www.gartner.com/en/newsroom/press-releases/2026-04-16-gartner-says-organizations-with-successful-ai-initiatives-invest-up-to-four-times-more-in-data-and-analytics-foundations)
- [Data Readiness Levels (Neil Lawrence) / 360 Survey (arXiv 2404.05779)](https://arxiv.org/html/2404.05779v1)
- [AWS Generative AI workload assessment questionnaire](https://docs.aws.amazon.com/prescriptive-guidance/latest/generative-ai-workload-assessment/)
- [Amazon scraps AI recruiting tool that showed bias against women (Reuters)](https://www.reuters.com/article/world/insight-amazon-scraps-secret-ai-recruiting-tool-that-showed-bias-against-women-idUSKCN1MK0AG/)

### 데모와 프로덕션의 차이

- [Hidden Technical Debt in Machine Learning Systems (Sculley et al., NeurIPS 2015)](https://proceedings.neurips.cc/paper_files/paper/2015/file/86df7dcfd896fcaf2674f757a2463eba-Paper.pdf)
- [Gartner: 30% of GenAI projects abandoned after PoC by end 2025](https://www.gartner.com/en/newsroom/press-releases/2024-07-29-gartner-predicts-30-percent-of-generative-ai-projects-will-be-abandoned-after-proof-of-concept-by-end-of-2025)
- [The GenAI Divide: State of AI in Business 2025 (MIT NANDA, via Fortune)](https://fortune.com/2025/08/18/mit-report-95-percent-generative-ai-pilots-at-companies-failing-cfo/)
- [88% of AI pilots fail to reach production (IDC/Lenovo, via CIO.com)](https://www.cio.com/article/3850763/88-of-ai-pilots-fail-to-reach-production-but-thats-not-all-on-it.html)

### 포맷, 시맨틱 레이어, 컨텍스트 엔지니어링

- [Semantic Layer vs Text-to-SQL 2026 Benchmark (dbt)](https://docs.getdbt.com/blog/semantic-layer-vs-text-to-sql-2026)
- [Open Data Contract Standard (ODCS, Bitol / LF AI & Data)](https://github.com/bitol-io/open-data-contract-standard)
- [Effective context engineering for AI agents (Anthropic)](https://www.anthropic.com/engineering/effective-context-engineering-for-ai-agents)
- [Introducing Contextual Retrieval (Anthropic)](https://www.anthropic.com/news/contextual-retrieval)
- [Snowflake AI-Ready Data Framework (Snowflake Labs)](https://github.com/Snowflake-Labs/ai-ready-data-framework)

[^gartner]: Gartner, "AI-Ready Data Essentials". 데이터를 사전에 또는 일반적으로 AI-ready로 만들 방법은 없으며, readiness는 용도에 따라 정의된다. AI-ready 데이터는 특정 유스케이스에 정렬되고, 자산 단위로 거버넌스되며, 품질 게이트가 있는 파이프라인으로 뒷받침되고, 의미가 있으며, 올바르게 라벨링되고, 신뢰할 수 있는 출처여야 한다. [Gartner](https://www.gartner.com/en/articles/ai-ready-data).
[^snowflake]: Snowflake Labs, AI-Ready Data Framework. 62개 요구사항을 0~1로 점수화하고, 워크로드 프로파일(Scan 8 / RAG 27 / Feature-serving 39 / Training 50 / Agents 37)마다 다른 기준 집합을 적용한다. [GitHub](https://github.com/Snowflake-Labs/ai-ready-data-framework).
[^sculley]: D. Sculley 외(Google), "Hidden Technical Debt in Machine Learning Systems"(NeurIPS 2015). Figure 1은 ML 코드가 작은 박스이고 주변 인프라가 방대함을 보여준다. "빠른 성과가 공짜라 생각하는 건 위험하다", CACE(Changing Anything Changes Everything), 마감 압박 속 편의적 신호 사용으로 부채가 쌓인다는 지적을 담는다. [NeurIPS](https://proceedings.neurips.cc/paper_files/paper/2015/file/86df7dcfd896fcaf2674f757a2463eba-Paper.pdf).
[^gartner30]: Gartner(2024-07-29 예측): GenAI 프로젝트의 최소 30%가 데이터 품질·리스크 통제 미흡·비용 급증·가치 불명확으로 2025년 말까지 PoC 이후 폐기될 것. 관측값이 아닌 예측치다. [Gartner](https://www.gartner.com/en/newsroom/press-releases/2024-07-29-gartner-predicts-30-percent-of-generative-ai-projects-will-be-abandoned-after-proof-of-concept-by-end-of-2025).
[^nanda]: MIT NANDA, "The GenAI Divide: State of AI in Business 2025"(Fortune 보도). 기업 GenAI 파일럿의 약 95%가 측정 가능한 P&L 효과를 내지 못했고, 원인은 모델 품질이 아니라 "학습/통합 격차"다. ("실패"는 P&L 무효과를 뜻하며 기술적 실패가 아님.) [Fortune](https://fortune.com/2025/08/18/mit-report-95-percent-generative-ai-pilots-at-companies-failing-cfo/).
[^idc]: IDC가 Lenovo 의뢰로 수행(CIO Playbook 2025): PoC 33개당 4개만 프로덕션에 도달(약 88% 미도달), 원인은 "데이터·프로세스·IT 인프라의 낮은 조직 준비도". 벤더 의뢰 연구다. [CIO.com](https://www.cio.com/article/3850763/88-of-ai-pilots-fail-to-reach-production-but-thats-not-all-on-it.html).
[^drl]: Neil D. Lawrence, "Data Readiness Levels"(2017); "Data Readiness for AI: A 360-Degree Survey"(arXiv 2404.05779, 2024)로 확장. 밴드 C(접근성)·B(충실성)·A(특정 과제 적합성), A가 최상위. [arXiv](https://arxiv.org/html/2404.05779v1).
[^gartner4x]: Gartner(2026-04-16, Rita Sallam): AI 이니셔티브에 성공한 조직은 데이터·분석 등 기반 영역에 실패한 조직보다 최대 4배 더 투자한다(매출 대비 비율 기준). [Gartner](https://www.gartner.com/en/newsroom/press-releases/2026-04-16-gartner-says-organizations-with-successful-ai-initiatives-invest-up-to-four-times-more-in-data-and-analytics-foundations).
[^amazon]: Amazon의 실험적 AI 채용 도구(2014~2018 폐기). 10년치(남성 편중) 이력서로 학습해 "여성" 관련 표현을 가진 이력서를 깎아내렸다. [Reuters](https://www.reuters.com/article/world/insight-amazon-scraps-secret-ai-recruiting-tool-that-showed-bias-against-women-idUSKCN1MK0AG/).
[^aws]: AWS GenAI workload assessment questionnaire의 데이터 전략 섹션은 "이 데이터 중 몇 %가 접근 가능한가", "몇 %가 GenAI 품질 기준을 충족하는가"처럼 수치로 답하게 한다. [AWS](https://docs.aws.amazon.com/prescriptive-guidance/latest/generative-ai-workload-assessment/).
[^dbt]: dbt, "Semantic Layer vs. Text-to-SQL 2026 Benchmark"(2026-04-07). 모델링된 데이터에서 Claude Sonnet 4.6 98.2%(시맨틱 레이어) vs 90.0%(text-to-SQL), GPT-5.3-Codex 100% vs 84.1%. ACME Insurance 데이터셋(테이블 15개)에서 질문 11개를 20번씩 실행했다. text-to-SQL에는 전체 스키마를 컨텍스트로 넣었는데, 큰 데이터셋에서는 쓰기 어려운 방법이라고 밝힌다. 보강 전 데이터에서 시맨틱 레이어가 다룰 수 없는 질문의 정답률은 0%, text-to-SQL은 Sonnet 4.6 70%, GPT-5.3-Codex 100%였다. [dbt](https://docs.getdbt.com/blog/semantic-layer-vs-text-to-sql-2026).
[^odcs]: Open Data Contract Standard(ODCS) v3.1.0(2025-12, Bitol / LF AI & Data). 스키마·품질 규칙·실행 가능한 SLA·이해관계자·역할을 기계가 읽을 수 있게 기술하는 데이터 계약 표준. [GitHub](https://github.com/bitol-io/open-data-contract-standard).
[^context]: Anthropic, "Effective context engineering for AI agents"(2025-09). 마크다운이나 XML 섹션 구조와 just-in-time 검색을 권한다. [Anthropic](https://www.anthropic.com/engineering/effective-context-engineering-for-ai-agents).
[^contextual]: Anthropic, "Introducing Contextual Retrieval"(2024-09). 각 청크 앞에 청크별 맥락 설명을 붙여 임베딩하고 색인하면 상위 20개 검색 실패가 35%(임베딩)~49%(임베딩+BM25), 리랭커 결합 시 67% 감소. [Anthropic](https://www.anthropic.com/news/contextual-retrieval).
