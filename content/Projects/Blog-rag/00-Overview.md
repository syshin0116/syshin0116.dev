---
title: "blog-rag 프로젝트 개요: 블로그 기반 Modular RAG 시스템"
date: 2026-03-06
tags:
  - Projects
  - blog-rag
  - rag
  - modular-rag
  - langgraph
  - python
  - AI
draft: false
enableToc: true
description: 개인 블로그를 지식 베이스로 삼아 검색 모듈을 바꿔 끼우며 비교하는 Modular RAG 프로젝트의 2026년 3월 설계와 현재 구현 상태.
summary: "시맨틱, 키워드, 메타데이터, 파일, 그래프 검색을 독립된 모듈로 만들고, 내 블로그에서 어떤 조합이 가장 잘 동작하는지 비교하는 프로젝트다. 체감 대신 수치로 비교하도록 평가 기준과 데이터셋을 함께 만든다. 이 글은 2026년 3월의 설계와, 이후 syshin0116.dev 레포로 옮겨 구현한 상태를 정리한다."
---

blog-rag는 내 개인 블로그([[Projects/Nuartz/00-Overview|Nuartz]] 기반)를 지식 베이스로 삼아 여러 검색 방식을 구현하고 비교하는 프로젝트다. 검색 방식을 독립된 모듈로 나눠 조합을 바꿀 수 있게 하고, 조합 간 결과를 같은 평가 기준과 데이터셋으로 비교한다. 블로그를 고른 이유와 모듈로 나눈 이유는 [[01-Motivation|01편]]에서 다룬다.

이 글은 2026년 3월에 세운 설계를 기록한다. 이후 구현은 별도 레포 대신 [syshin0116.dev](https://github.com/syshin0116/syshin0116.dev) 레포의 `agent/`와 `eval/`에서 이어 왔고, 달라진 점은 [현재 상태](#현재-상태-2026년-12월)에 정리했다.

- 초기 레포: [syshin0116/blog-rag](https://github.com/syshin0116/blog-rag)
- 채팅: [syshin0116.vercel.app](https://syshin0116.vercel.app)

## 파이프라인

질문을 분석해 검색 모듈을 고르고, 찾은 내용을 모아 LLM에 넘긴다. 비교 대상은 이 중 검색 모듈이다.

```mermaid
flowchart TB
    Q[사용자 질문] --> R[쿼리 분석과 라우팅]
    R --> S[검색 모듈<br/>하나 또는 여러 개 조합]
    S --> C[컨텍스트 조합]
    C --> G[LLM 답변 생성]
    G --> A[블로그 기반 답변]
```

모든 단계는 LangSmith로 추적하고, 평가 지표를 정해 조합별 품질을 정량 비교하기로 했다.

## 검색 모듈

| 모듈 | 방식 | 특징 |
|------|------|------|
| Semantic | 벡터 임베딩 유사도 | 의미 기반, 표현이 달라도 검색 |
| Keyword | BM25 / TF-IDF | 정확한 용어 매칭, 한국어 혼용에 강점 |
| Metadata | 태그, 카테고리, 날짜 필터 | "AI 관련 최근 글" 같은 구조적 쿼리 |
| File | tool use로 파일 직접 읽기 | 특정 문서 전체 컨텍스트 필요할 때 |
| Graph | wikilink 그래프 탐색 | 연결된 노트 탐색, 연관 개념 확장 |

키워드 검색이 한국어에서 제대로 동작하려면 토크나이저가 한국어를 올바르게 나눠야 한다. 이후 만든 첫 BM25 구현에서는 형태소 분석기 Kiwi가 사전에 없는 Docker의 한글 표기를 조사 `도`와 형용사 `크다`로 분석해 `크`만 색인했다. 그래서 Docker 관련 질문에 "큰 수"를 다루는 코딩 테스트 글이 나왔다. 이 구현을 기준으로 한 비교는 쓸 수 없어서, 사용자 사전을 추가하고 동사와 형용사를 색인에서 빼는 등 [토크나이저를 고친 뒤](https://github.com/syshin0116/syshin0116.dev/blob/main/docs/reference/retrieval-methods.md#the-korean-tokenizer-problem) 기준선을 다시 만들었다.

조합 예시는 다음과 같다.

- `Semantic + Keyword` → Hybrid Search (RRF로 결과 합산)
- `Metadata → Semantic` → 필터링 후 유사도 검색
- `Graph → File` → 연결 노트 발견 후 전문 읽기

## 2026년 3월의 기술 스택

| 레이어 | 기술 |
|--------|------|
| 언어 | Python |
| 오케스트레이션 | LangGraph + deepagents |
| 임베딩 | OpenAI `text-embedding-3-small` |
| 벡터 DB | 미정 (Chroma / pgvector / Qdrant) |
| 키워드 검색 | BM25 (rank-bm25) |
| 그래프 DB | 미정 (Neo4j / NetworkX) |
| LLM | Claude (claude-sonnet-4-6) |
| Observability & Evaluation | LangSmith |
| 서버 | FastAPI |
| 배포 | 미정 |

프론트엔드는 개인 블로그와 포트폴리오를 합친 syshin0116.dev가 맡고, blog-rag는 API로 스트리밍 응답을 돌려주는 백엔드로 두기로 했다. 전용 채팅 페이지와 노트 옆 사이드 패널 중에서는 아직 정하지 못한 상태였다. 사이트 쪽 계획은 [[Projects/syshin0116-dev/00-Overview|syshin0116.dev 리팩토링 계획]]에 있다.

## 현재 상태 (2026년 12월)

| 항목 | 상태 |
|---|---|
| 코드 위치 | syshin0116.dev 레포의 `agent/`(검색과 채팅), `eval/`(평가) |
| 서버 | FastAPI 서버를 직접 만드는 대신 [Aegra](https://github.com/syshin0116/syshin0116.dev/blob/main/docs/adr/0004-adopt-aegra.md) 사용 |
| 채팅 | 사이트 홈 첫 화면에 배치 |
| 키워드 검색 | BM25 + Kiwi 형태소 분석. 실제 채팅이 쓰는 방식 |
| 시맨틱 검색 | 여러 공개 임베딩 모델을 평가용으로 구현 |
| 하이브리드 | BM25와 임베딩 검색의 RRF 조합을 평가용으로 구현 |
| 그래프 | 링크 탐색 도구는 채팅에 있고, 검색 순위에 반영하는 방식은 미구현 |

그래프 탐색은 기대보다 쓸 수 있는 범위가 좁다. 블로그 글의 65.49%는 다른 글과 연결돼 있지 않아서, 단독 검색보다 다른 검색 결과를 넓히는 보조 단계로 쓰는 편이 맞다.

방법별 구현 여부는 레포의 [검색 방법 목록](https://github.com/syshin0116/syshin0116.dev/blob/main/docs/reference/retrieval-methods.md)에 있다. 실험의 질문 세트와 채점 방식은 [[AI/2026-04-04-블로그-검색-실험-1-실험설계|블로그 검색 실험 (1)]]에서 다룬다.

## 관련 프로젝트

- [[Projects/Nuartz/00-Overview|Nuartz]] - 블로그 콘텐츠를 서빙하는 Next.js 라이브러리
- [[Projects/syshin0116-dev/00-Overview|syshin0116.dev]] - blog-rag를 연동하는 프론트엔드
