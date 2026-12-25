---
title: LangFlow - AI 워크플로우 시각적 구축 도구
date: 2025-06-03
tags:
- 데블챌
- 데이터블로그
- 챌린지
- LangFlow
- AI
- no-code
- low-code
- llm
- workflow
- open-source
draft: false
enableToc: true
description: "오픈소스 AI 워크플로우 도구 LangFlow를 일주일 정도 써 본 리뷰. 핵심 기능과 장단점, n8n, Flowise, Make와의 차이를 정리한다."
summary: "LangFlow는 드래그 앤 드롭으로 AI 워크플로우를 만들고 API로 배포하는 MIT 라이센스 오픈소스 도구다. 일주일 정도 써 보니 템플릿과 AI 컴포넌트는 풍부하지만 초기 설정과 디버깅이 어려워 노코드보다 로우코드에 가까웠다. 개발자의 AI 프로토타이핑에는 쓸 만하지만 비개발자에게 추천하기는 어렵다."
published: 2025-06-03
modified: 2026-12-25
---
LangFlow는 드래그 앤 드롭 방식으로 AI 에이전트와 워크플로우를 만들고 API로 배포하는 오픈소스 도구다. 노코드 챗봇 개발을 앞두고 도구를 찾다가 GitHub trending에서 발견해 일주일 정도 써 봤다. 개발자가 AI 워크플로우를 프로토타이핑하기에는 쓸 만하지만, 비개발자에게 노코드 도구로 추천하기는 어렵다는 결론을 내렸다.

![LangFlow 공식 웹사이트 첫 화면. "Create your first flow" 문구가 있다](https://i.imgur.com/DTM6zKT.png)

## 핵심 기능

- 시각적 빌더(Visual Builder): 컴포넌트를 드래그 앤 드롭으로 연결해 워크플로우를 구성한다.
- 코드 액세스(Access to Code): 컴포넌트를 Python으로 수정할 수 있다.
- 플레이그라운드(Playground): 만든 워크플로우를 바로 실행하고 결과를 확인한다.
- 멀티 에이전트(Multi-agent): 여러 에이전트의 오케스트레이션, 대화 관리, 검색을 지원한다.
- API로 배포(Deploy as API): API 엔드포인트로 배포하거나 Python 앱용 JSON으로 내보낸다.
- 관찰 가능성(Observability): LangSmith, LangFuse 등과 연동해 모니터링한다.

라이센스는 MIT여서 자유롭게 사용, 수정, 배포할 수 있다. 작성 당시에는 Python 3.10에서 3.13까지 지원했고, 2026년 12월 기준으로는 [3.11부터 3.14까지](https://docs.langflow.org/get-started-installation) 지원한다.

## 스타터 프로젝트

처음 시작할 때 기본 프로젝트 세 가지를 고를 수 있다.

![LangFlow 템플릿 선택 화면. Basic Prompting, Vector Store RAG, Simple Agent 카드가 있다](https://i.imgur.com/psr4Bds.png)

| 프로젝트 | 구성 | 확인할 수 있는 것 |
|---|---|---|
| Basic Prompting | 프롬프트 템플릿, OpenAI 모델 | 프롬프트를 바꾸면 응답의 캐릭터와 말투가 달라지는 과정 |
| Vector Store RAG | 파일 로더, OpenAI 임베딩, Astra DB | 내 문서를 검색해 답변의 근거로 쓰는 과정 |
| Simple Agent | OpenAI LLM, Calculator 도구, URL 도구 | LLM이 질문에 맞는 도구를 골라 실행하는 과정 |

Vector Store RAG는 데이터를 저장하는 플로우와 질문에 답하는 플로우로 나뉜다. 두 플로우는 Astra DB를 함께 쓴다.

```mermaid
flowchart TB
    A[로컬 파일] --> B[청크 분할]
    B --> C[OpenAI 임베딩]
    C -->|인덱싱| D[(Astra DB)]
    Q[사용자 질문] --> E[질문 임베딩]
    E -->|유사도 검색| D
    D -->|관련 청크| F[LLM 응답 생성]
```

기본 프로젝트 외에도 용도별 템플릿이 있다. 아래는 에이전트 템플릿 목록과 그중 Research Agent를 연 화면이다.

![LangFlow 에이전트 템플릿 목록. SaaS Pricing, Travel Planning Agents, Research Agent, Youtube Analysis, Market Research, Gmail Agent 등이 있다](https://i.imgur.com/juJmbUv.png)

![Research Agent 템플릿의 편집 화면. 프롬프트, OpenAI, Tavily AI Search, 에이전트 컴포넌트가 선으로 연결되어 있다](https://i.imgur.com/aeIPXTR.png)

## 일주일 사용 후기

### 장점

플로우 차트 형태의 화면이라 워크플로우의 구조가 한눈에 들어온다. Research Agent, SaaS Pricing, Gmail Agent처럼 응용할 만한 템플릿이 많아 처음부터 만들 필요도 없었다.

LangChain, OpenAI, Astra DB 등과 연동되는 컴포넌트도 풍부하다. Research Agent를 만들 때 외부 API 연동이 쉬웠던 점이 특히 인상적이었다. 화면에서 해결되지 않는 부분은 Python 코드로 조정하면 된다. 2025년 6월 기준 GitHub 스타 68.5k를 받은 만큼 커뮤니티도 활발하다.

### 단점

- 초기 설정: OpenAI API 키, 벡터 DB 등 외부 서비스를 여러 개 연결해야 한다. 완전한 초보자에게는 어려울 수 있다.
- 디버깅: 워크플로우가 복잡해지면 문제가 생긴 지점을 찾기 어렵고, 에러 메시지가 명확하지 않을 때가 있다.
- 안정성: 복잡한 워크플로우나 대량의 데이터를 처리할 때 가끔 지연이나 버그가 있었다. RAG에서 대용량 문서를 처리할 때도 간혹 불안정했다.
- 문서: 일부 기능과 컴포넌트는 설명이 부족해, 고급 기능은 직접 시행착오를 겪어야 하는 경우가 많았다.
- 커스터마이징: 일부 컴포넌트는 화면에서 조정할 수 있는 범위가 좁아 결국 코드를 고쳐야 했다.

### 외부에 공개하기 전에 확인할 것

LangFlow는 화면에서 임의의 Python 코드를 실행할 수 있는 도구다. [공식 보안 문서](https://docs.langflow.org/security)는 한 프로세스 안에서 사용자를 격리하지 않는다고 밝히고, API로 공개할 때는 앞에 인증 게이트웨이를 두도록 안내한다. 1.3.0 이전 버전에는 인증 없이 원격 코드 실행이 가능한 취약점([CVE-2025-3248](https://nvd.nist.gov/vuln/detail/CVE-2025-3248))도 있었다. 사내 챗봇으로 배포한다면 최신 버전을 쓰고 편집 화면을 인터넷에 노출하지 않아야 한다.

## 유사 도구와 비교

### n8n과의 차이점

| 항목 | LangFlow | n8n |
|---|---|---|
| 전문 영역 | 프롬프트, 벡터 저장소, 에이전트 등 AI 워크플로우 | 마케팅, CRM, 이메일, 데이터베이스 등 범용 자동화 |
| 연동 | LangChain 생태계와 AI 도구 | 400개 이상의 네이티브 통합(Salesforce, Slack, MySQL, Google 등) |
| LLM 사용 방식 | 프롬프트, 에이전트, 메모리, 검색기를 직접 연결 | HTTP 모듈이나 플러그인으로 OpenAI 등 LLM 호출. 2026년 12월 기준 [에이전트와 체인, 메모리 기능](https://docs.n8n.io/build/integrate-ai)도 제공 |
| 학습 곡선 | AI 개념에 익숙하면 빠르게 적응 | 다루는 서비스와 API가 많아 초기에 더 가파름 |
| 맞는 작업 | 챗봇, RAG, 문서 분석, AI 프로토타이핑 | 알림, 데이터 수집, CRM 통합, 사람이 개입하는 업무 프로세스 |
| 약한 부분 | 여러 시스템의 API 통합 | 복잡한 에이전트 추론 체인 |

LangFlow도 [Webhook 컴포넌트](https://docs.langflow.org/webhook)로 외부 이벤트를 받아 플로우를 실행할 수 있다. 다만 연결할 업무 시스템이 많다면 n8n이 더 맞다.

### Flowise와 Make까지 넓힌 비교

[YouTube 비교 영상](https://www.youtube.com/watch?v=_vrq_RRQKGs)과 Reddit의 [LangFlow vs Flowise vs n8n vs Make 토론](https://www.reddit.com/r/langflow/comments/1ij66dl/langflow_vs_flowise_vs_n8n_vs_make/)도 참고했다. 토론에는 Flowise가 LangFlow처럼 LangChain 기반이면서 인터페이스는 더 직관적이라는 의견이 있다. n8n은 범용성에서 앞서지만 AI 특화 기능은 다소 뒤처지고, Make(구 Integromat)는 안정적인 대신 자유도가 제한적이라는 평가다.

아래 표는 2025년 6월에 정리했고 라이센스만 2026년 12월에 갱신했다. 사용성, 유연성, 학습 곡선은 측정값 없는 정성 평가다.

| 특성 | LangFlow | Flowise | n8n | Make |
|------|----------|---------|-----|------|
| 기본 특성 | LangChain 기반 AI 워크플로우 | LangChain 기반 경량형 도구 | 범용 워크플로우 자동화 | 기업용 자동화 플랫폼 |
| 사용성 | 중간 | 좋음 (직관적 UI) | 높음 (다소 복잡) | 높음 (안정적) |
| 통합 | AI 도구 중심 | AI 도구 중심 | 400+ 서비스 통합 | 1000+ 서비스 통합 |
| 유연성 | 중간 | 중간 | 높음 | 제한적 |
| 라이센스 | MIT (오픈소스) | Apache 2.0 (일부 상용) | Sustainable Use License | 독점 |
| 최적 사용 사례 | AI 프로토타이핑, RAG | 간단한 AI 워크플로우 | 종합 자동화, API 연동 | 기업 프로세스 자동화 |
| 학습 곡선 | 가파름 | 중간 | 가파름 | 완만함 |

n8n은 소스가 공개되어 있지만 [라이센스](https://github.com/n8n-io/n8n/blob/master/LICENSE.md)가 사내 업무용, 비상업용, 개인용으로 사용을 제한한다. 고객에게 파는 제품에 넣을 계획이라면 MIT인 LangFlow와 차이가 크다.

> [!warning] 2026년 12월 기준 Flowise 상태
> Flowise는 [운영 종료를 발표](https://github.com/FlowiseAI/Flowise/discussions/6727)하고 2026년 8월 13일 저장소를 읽기 전용으로 바꿨다. 새 프로젝트의 후보에서는 빼는 편이 안전하다.

### 도구별 선택 기준

- LangFlow: AI와 LLM 중심의 워크플로우를 만들고, 필요하면 코드를 고칠 개발자가 있을 때
- n8n: AI 외에 마케팅, 영업, 고객 지원 등 여러 서비스를 연결하는 자동화가 목적일 때
- Make: 기업 환경에서 안정적인 상용 서비스가 필요할 때

작성 시점에는 최종 도구를 정하지 않았고, 다른 노코드 도구를 더 살펴볼 예정이다.

## 총평

MIT 라이센스에 매력을 느껴 시작했지만 실제로 써 보니 아쉬운 점이 많았다. 여러 AI 모델과 MCP 컴포넌트를 연결할 수 있는 점은 장점이다. 그 기능을 쓰려면 여전히 기술적 배경 지식이 필요해서, 노코드를 표방하지만 로우코드에 더 가깝게 느껴졌다.

전체적인 인상은 n8n의 하위호환에 가깝다. 비슷한 노드 기반 인터페이스인데 완성도와 안정성은 n8n보다 부족해 보였다. 이번 리뷰를 하면서 앞으로 개발할 노코드 도구는 더 단순한 인터페이스와 쉬운 초기 설정으로, 기술적 배경이 없는 사용자도 쓸 수 있게 설계해야겠다고 판단했다.

## 참고자료

- [LangFlow GitHub Repository](https://github.com/langflow-ai/langflow)
- [LangFlow 공식 웹사이트](https://www.langflow.org/)
- [LangFlow 공식 문서](https://docs.langflow.org/)
- [YouTube: LangFlow 비교 영상](https://www.youtube.com/watch?v=_vrq_RRQKGs)
- [Reddit: LangFlow vs Flowise vs n8n vs Make 토론](https://www.reddit.com/r/langflow/comments/1ij66dl/langflow_vs_flowise_vs_n8n_vs_make/)

> [!info]
> 이 글은 [[데블챌 데이터 블로그 챌린지]] 참여 글입니다.
