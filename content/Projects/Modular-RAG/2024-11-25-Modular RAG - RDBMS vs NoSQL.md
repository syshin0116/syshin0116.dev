---
title: Modular RAG - RDBMS vs NoSQL 선택
date: 2024-11-25
tags:
- modular-rag
- database
- rdbms
- nosql
- architecture
- database-design
draft: false
enableToc: true
description: "Modular RAG 프로젝트의 데이터베이스를 고르기 위해 RDBMS와 NoSQL을 비교하고, 벡터 스토어와 역할을 나누는 구성을 제안한다."
summary: "형식이 자주 바뀌는 모듈 설정과 메타데이터는 MongoDB에, 사용자처럼 관계와 무결성이 중요한 데이터는 PostgreSQL에, 벡터 검색은 전용 벡터 스토어에 맡기는 구성을 제안한다. RDBMS와 NoSQL의 차이와 선택 이유, PostgreSQL 하나로 충분할 수 있는 조건을 함께 정리한다."
published: 2024-11-25
modified: 2026-12-26
---
Modular RAG는 여러 모듈을 조합하므로 모듈 설정, 검색 메타데이터, 로그처럼 형식이 다른 데이터를 저장해야 한다. 이 글에서는 RDBMS와 NoSQL을 비교하고, 주 저장소로 MongoDB를, 사용자 관리처럼 무결성이 중요한 부분에 PostgreSQL을, 벡터 검색에 전용 벡터 스토어를 쓰는 구성을 제안한다.

## 저장소에 필요한 조건

- 유연성: 모듈별 설정, 검색 메타데이터, 벡터 데이터 등 형식이 다른 데이터를 저장하고 바꿀 수 있어야 한다.
- 확장성: 노드가 늘거나 사용자 요청이 급증해도 확장할 수 있어야 한다.
- 비정형 데이터 처리: 메타데이터를 저장하고 빠르게 검색해야 한다.
- 속도: 데이터 쓰기와 조회가 빨라야 한다.

## RDBMS와 NoSQL 비교

NoSQL은 종류마다 특성이 다르다. 여기서는 후보인 MongoDB 같은 문서형 데이터베이스를 기준으로 비교한다.

| 특징 | RDBMS | NoSQL |
| --- | --- | --- |
| 데이터 구조 | 스키마에 맞춰 정형 데이터를 저장 | 고정된 스키마 없이 저장 |
| 확장성 | 서버 성능을 높이는 수직 확장 중심 | 샤딩과 클러스터링으로 수평 확장 |
| 데이터 일관성 | ACID 트랜잭션으로 무결성 보장 | 제품과 설정에 따라 다름. 복제본에서 읽으면 최신 값이 아닐 수 있음 |
| 처리 속도 | 읽기와 쓰기가 고르지만 대규모 데이터 처리에 한계 | 쓰기가 빠르고 대규모 데이터 처리에 유리 |
| 관계형 데이터 관리 | 복잡한 관계 처리와 조인(Join)에 강점 | 조인이 제한적이라 별도 로직이 필요 |
| 비정형 데이터 처리 | JSON을 저장하고 색인할 수 있음 | JSON, 로그, 센서 데이터 처리에 강점 |
| 생태계 및 도구 | 표준 SQL과 성숙한 도구, ORM | 제품마다 쿼리 언어가 달라 따로 배워야 함 |
| 사용 사례 | ERP, 금융처럼 무결성이 중요한 서비스 | 로그 저장, JSON 기반 서비스, 쓰기가 많은 서비스 |

MongoDB도 [여러 문서에 걸친 트랜잭션](https://www.mongodb.com/docs/manual/core/transactions/)을 지원하지만 단일 문서 쓰기보다 비용이 크다. PostgreSQL의 [`jsonb`](https://www.postgresql.org/docs/current/datatype-json.html)는 GIN 인덱스로 JSON 안의 키와 값을 검색할 수 있다. 따라서 트랜잭션이나 JSON 지원 여부보다 데이터의 주된 형태와 조회 방식으로 고르는 편이 맞다.

### RDBMS가 맞는 데이터

LangGraph의 노드와 엣지, 사용자와 모듈처럼 관계를 정의하고 조인으로 분석할 데이터에 맞는다. SQLAlchemy 같은 ORM도 쓸 수 있다. 대신 구조가 자주 바뀌면 마이그레이션 비용이 들고, 데이터가 늘었을 때 샤딩을 구현하기가 까다롭다.

### NoSQL이 맞는 데이터

LangGraph 노드 설정, 메타데이터, 작업 로그처럼 형식이 자주 바뀌고 쓰기가 많은 데이터에 맞는다. 서버를 추가해 트래픽 증가에 대응할 수 있다. 대신 데이터 사이의 관계는 애플리케이션 코드에서 관리해야 하고, 강한 일관성이 필요한 작업에서는 읽기와 쓰기 설정을 따로 확인해야 한다.

## 제안: MongoDB와 PostgreSQL의 역할 분담

모듈 구조가 계속 바뀌는 프로젝트라 유연성과 확장성에 무게를 두고 MongoDB를 주 저장소로 제안한다. 사용자 관리처럼 관계가 명확하고 무결성이 필요한 부분에는 PostgreSQL을 보조로 쓴다.

두 데이터베이스를 함께 쓰면 백업과 배포, 장애 대응을 각각 준비해야 하고, 양쪽에 걸친 데이터는 한 트랜잭션으로 묶을 수 없다. 데이터 규모가 작고 설정과 메타데이터를 `jsonb`로 충분히 다룰 수 있으면 PostgreSQL 하나로 시작하는 편이 운영하기 쉽다.

## 벡터 스토어를 따로 두는 이유

Chroma, Faiss, Milvus 같은 벡터 스토어는 벡터와 문서 ID, 태그 같은 간단한 메타데이터를 저장하고 유사도 검색을 처리한다. 문서 전체 내용, 작성자 정보, 검색 로그는 NoSQL이나 RDBMS에 둔다.

```mermaid
flowchart TB
    Q["질문"] --> V["벡터 스토어: 유사도 검색"]
    V -->|문서 ID| N["MongoDB: 본문과 상세 메타데이터 조회"]
    N --> L["LLM: 답변 생성"]
    L -->|사용 로그| N
```

역할을 나누면 벡터 수가 많아져도 검색 쪽만 따로 확장할 수 있다. 다만 제품마다 범위가 다르다. Milvus는 분산 저장을 지원하는 데이터베이스이고, Faiss는 [유사도 검색 라이브러리](https://github.com/facebookresearch/faiss)라 저장과 확장을 직접 구현해야 한다. 문서를 지우거나 고칠 때 두 저장소를 함께 갱신하는 처리도 필요하다.

> [!note] 2026년 12월 기준
> 범용 데이터베이스에서도 벡터 검색을 할 수 있다. PostgreSQL은 [[2025-10-13-pgvector-PostgreSQL-Vector-Database-Extension|pgvector]]로, MongoDB는 [MongoDB Vector Search](https://www.mongodb.com/docs/vector-search/)로 본문과 벡터를 한곳에 두고 함께 조회한다. 전용 벡터 스토어가 필요한 규모와 조건은 [[2025-10-13-pgvector-vs-Qdrant-vs-Milvus-Performance-Comparison|pgvector vs Qdrant vs Milvus 비교]]에 정리했다.

대화 기록에 필요한 테이블은 [[2024-11-17-Modular RAG - Chat History|Chat History 설계]]에서 다뤘다.
