---
title: "RAG"
tags:
  - rag
  - AI
  - langchain
  - Vector-Database
  - Hybrid-Search
  - knowledge-graph
  - evaluation
  - LLM-Wiki
  - comparison
sources:
  - content/AI/LLM Chain Chatbot + RAG.md
  - content/AI/RAG+Groq.md
  - content/AI/Agent 사용 RAG+Tavily.md
  - content/AI/RAG용 PDF Loader 비교.md
  - content/AI/Knowledge Graphs for RAG.md
  - content/Tools/2024-08-02-Second-Brain-RAG.md
  - content/Events/2024-03-05-RAG 우리가 절대 쉽게 결과물을 얻을 수 없는 이유 노트.md
  - content/Events/2024-06-03-김동규 연구원님.md
  - content/Events/2024-09-07-TeddyNote-Agentic RAG.md
  - content/Projects/Modular-RAG/2024-10-20-Modular RAG 구조.md
  - content/AI/2025-10-13-pgvector-PostgreSQL-Vector-Database-Extension.md
  - content/AI/2025-10-13-pgvector-vs-Qdrant-vs-Milvus-Performance-Comparison.md
  - content/Projects/Blog-rag/00-Overview.md
  - content/Projects/Blog-rag/01-Motivation.md
  - content/AI/2026-03-22-RAG-Anything-파헤치기.md
  - content/AI/2026-04-04-블로그-검색-실험-1-실험설계.md
  - content/AI/2026-05-17-LLM-Wiki와-ADR.md
  - content/AI/AX-Engineering/05-AI-ready-데이터의-오해와-준비-방법.md
  - content/AI/2026-10-05-RAG-대신-위키.md
summary: "이 블로그의 RAG 글 19편을 엮은 주제 허브다. 2024년 LangChain 체인과 에이전트로 RAG를 구현하던 데서 출발해, 세미나에서 검색과 평가의 어려움을 배우고, Modular RAG와 블로그 검색 실험으로 검색 모듈을 바꿔 끼우며 비교하는 쪽으로 옮겨 갔다. 2026년에는 질문할 때 종합하는 RAG 대신 자료가 들어올 때 종합해 두는 위키를 고르는 경우가 생겼다."
status: budding
confidence: medium
reviewed: null
created: 2026-12-21
updated: 2026-12-26
draft: false
---

이 블로그에서 RAG는 문서를 검색해 LLM에 넘기고 답을 만드는 구조를 가리킨다. 글들이 다루는 질문은 세 갈래로 모인다. 어떤 문서를 어떻게 가져올지(로더, 청킹, 검색기, 벡터 DB), 그 결과를 어떻게 평가할지, 그리고 질문할 때마다 종합하는 RAG가 맞는 구조인지다. 마지막 질문은 [[llm-wiki]] 패턴과 이어지고, 블로그 자체를 테스트베드로 삼은 실험은 [[블로그-검색-실험]]에 따로 정리돼 있다.

## Key Claims

- 기본 파이프라인은 전처리(문서 로드, 청크 분할, 임베딩, 저장)와 서비스 단계(질문 임베딩, 검색, 프롬프트 구성, 생성)로 나뉜다.[^7]
- 답의 품질은 검색에서 먼저 갈린다: "아무리 좋은 LLM을 써도 엉뚱한 문서를 가져오면 답변도 엉뚱하다"[^16]
- 검색 이전에 로더가 있다. RAG 성능 향상 기법은 많아도 "원본 자료에서 Document를 얼마나 잘 가져오는지가 먼저다"[^4]
- 시맨틱 검색만 쓰면 "특정 키워드가 반드시 포함되어야 하는 검색시 유사 단어가 포함된 문서가 검색될 수 있음"이라서, BM25 같은 sparse 검색기와 dense 검색기를 앙상블하는 방법이 소개됐다.[^7]
- AutoRAG 세미나의 출발점은 "모든 데이터에 공통적으로 작동하는 방법은 없다"였고, 그래서 실험을 자동화해야 한다고 봤다.[^8]
- 같은 세미나는 평가 데이터를 실제 유저 데이터, 도메인 전문가, 사람과 LLM 협업, LLM 단독 순으로 좋다고 정리했고, 질문 수는 "적지만 고품질 질문 100개 정도로 standard로 잡고 있다"고 했다.[^8]
- 한국어에서 BM25는 형태소 분석기 없이는 성능이 나쁘고, Kiwi와 함께 쓰면 OpenAI 임베딩보다 나을 수 있다는 답이 세미나 Q&A에 있었다.[^8]
- 블로그로 들어오는 질문은 의미 검색, 메타데이터 필터, 파일 직접 읽기, 그래프 탐색, 키워드 검색이 각각 맞는 경우로 나뉘어서 "단일 검색 전략으로는 이 모든 케이스를 커버하기 어렵다"[^14]
- 그래서 검색 전략을 독립 모듈로 만들고, 조합하고, 같은 질문으로 비교하는 방향을 잡았다.[^14] 앞서 2024년 Modular RAG 프로젝트도 RAG를 LEGO 블록처럼 모듈로 나눠 조합하는 구조를 택했다.[^10]
- 지식 그래프는 노드와 관계로 정보를 저장하고, RAG에서는 여러 관계를 거쳐야 하는 질문의 근거를 조회할 수 있다고 정리됐다(DeepLearning.AI 강의 정리).[^5] RAG-Anything은 이를 LightRAG 엔진으로 구현해, LLM으로 엔티티와 관계를 뽑아 그래프를 만들고 벡터 검색과 그래프 탐색을 함께 쓴다.[^15]
- RAG와 LLM Wiki는 함께 쓸 수 있는 방식으로 봤다. 페이지가 많아지면 RAG로 페이지를 검색하고 위키는 RAG가 읽는 정제 인덱스로 쓴다.[^17]
- 회사 프로젝트에서는 위키를 골랐다. RAG는 질문할 때, 위키는 자료가 들어올 때 종합한다. 여러 주의 자료를 겹쳐 봐야 하는 추이와 상충 판단은 질문할 때마다 조각을 모으는 방식으로는 남지 않았다.[^19]
- AI-ready 데이터 글은 잘 구조화된 Wiki와 ADR을 RAG가 원문을 회수하기 이전에 이미 정제된 의미 레이어로 봤다.[^18]

## 검색 방식 비교

| 방식 | 잘하는 것 | 걸리는 것 | 출처 |
|------|-----------|-----------|------|
| 키워드(BM25, Ripgrep) | 정확한 용어, 에러 메시지, 함수명 | 동의어와 의미 검색 불가, 한국어 조사 | [^16] |
| 벡터 검색 | 동의어, 다국어 매칭 | 정확한 키워드 매칭, 임베딩 모델의 한국어 품질과 청킹에 의존 | [^16] |
| 하이브리드(RRF 등) | 서로 다른 검색기의 강점을 합침 | 조합과 가중치를 실험으로 정해야 함 | [^7][^16] |
| GraphRAG | 엔티티 사이 관계를 따라가기 | 엔티티와 관계 틀을 미리 설계해야 하고, 결과를 사람이 읽고 고치기 어려움 | [^19] |
| text-to-SQL | 이미 있는 정형 데이터 | 비정형 본문은 담지 못함 | [^19] |
| 위키 | 누적된 정리를 사람이 읽고 고치기 | 쓰는 비용이 자료가 들어올 때 한꺼번에 듦 | [^19] |

## 벡터 DB 선택

| 상황 | 고른 DB | 이유 | 출처 |
|------|---------|------|------|
| 대용량 트래픽 웹 서비스 | pgvector (PostgreSQL 18) | 시나리오별 권장 | [^12] |
| 실시간 응답이 중요한 서비스 | Qdrant 1.15 | 시나리오별 권장 | [^12] |
| 대규모 엔터프라이즈 AI 플랫폼 | Milvus 2.6 | 시나리오별 권장 | [^12] |
| 블로그 검색 실험 | Qdrant | cold start 없음, Docker와 in-memory로 로컬 실행, 하이브리드 검색 네이티브 지원 | [^16] |

pgvector는 대부분의 경우 HNSW 인덱스를 권장하고, PostgreSQL 전문 검색과 RRF로 dense와 sparse 결과를 합치는 하이브리드 검색을 지원한다.[^11]

## 생각의 변천

- 2024년 4~5월: LangChain의 `ConversationalRetrievalChain`, Groq LPU, Agent와 Tavily를 붙인 RAG 구현을 차례로 정리했다.[^1][^2][^3]
- 2024년 3~9월: 세미나에서 청크, 검색기, 프롬프트 조합이 너무 많아 모두 시험할 수 없다는 점과 평가 데이터 만드는 법, Agentic RAG를 배웠다.[^7][^8][^9]
- 2024년 8월: Second Brain 개념을 RAG에 붙이면 개인의 경험을 가진 에이전트를 만들 수 있겠다는 아이디어를 적었다.[^6] 이 발상은 [[second-brain-rag]]에 따로 있다.
- 2024년 10월: Modular RAG로 검색 전처리, 검색, 후처리와 벡터 스토어를 모듈로 나눴다.[^10]
- 2025년 10월: pgvector, Qdrant, Milvus를 성능과 운영 측면에서 비교했다.[^11][^12]
- 2026년 3~4월: blog-rag 프로젝트와 블로그 검색 실험으로 자기 블로그를 테스트베드로 삼아 검색 모듈을 비교하기로 했고,[^13][^16] RAG-Anything으로 GraphRAG 구현을 뜯어봤다.[^15]
- 2026년 5월: LLM Wiki를 RAG 위에 올라가는 정제 레이어로 정리했다.[^17]
- 2026년 10월: 프로젝트 자료 현황 파악 기능에서 RAG 대신 위키를 택했다.[^19]

## 열린 질문

- 블로그 검색 실험은 설계까지만 글로 남아 있다. 키워드, 벡터, 하이브리드 중 이 블로그에서 무엇이 나았는지는 아직 글이 없다.
- 위키를 먼저 보고 원본으로 내려가는 검색이 원본만 검색하는 것보다 나은지는 측정된 적이 없다.

## Footnotes

[^1]: content/AI/LLM Chain Chatbot + RAG.md
[^2]: content/AI/RAG+Groq.md
[^3]: content/AI/Agent 사용 RAG+Tavily.md
[^4]: content/AI/RAG용 PDF Loader 비교.md#개요
[^5]: content/AI/Knowledge Graphs for RAG.md
[^6]: content/Tools/2024-08-02-Second-Brain-RAG.md
[^7]: content/Events/2024-03-05-RAG 우리가 절대 쉽게 결과물을 얻을 수 없는 이유 노트.md
[^8]: content/Events/2024-06-03-김동규 연구원님.md
[^9]: content/Events/2024-09-07-TeddyNote-Agentic RAG.md
[^10]: content/Projects/Modular-RAG/2024-10-20-Modular RAG 구조.md
[^11]: content/AI/2025-10-13-pgvector-PostgreSQL-Vector-Database-Extension.md
[^12]: content/AI/2025-10-13-pgvector-vs-Qdrant-vs-Milvus-Performance-Comparison.md#8. 실전 시나리오별 권장사항
[^13]: content/Projects/Blog-rag/00-Overview.md
[^14]: content/Projects/Blog-rag/01-Motivation.md#왜 검색 모듈을 교체 가능하게 만드는가
[^15]: content/AI/2026-03-22-RAG-Anything-파헤치기.md
[^16]: content/AI/2026-04-04-블로그-검색-실험-1-실험설계.md
[^17]: content/AI/2026-05-17-LLM-Wiki와-ADR.md
[^18]: content/AI/AX-Engineering/05-AI-ready-데이터의-오해와-준비-방법.md
[^19]: content/AI/2026-10-05-RAG-대신-위키.md#위키를 고른 이유
