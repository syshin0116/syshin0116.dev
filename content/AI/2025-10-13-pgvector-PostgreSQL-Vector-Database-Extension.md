---
title: 'pgvector: PostgreSQL의 벡터 검색 익스텐션'
date: 2025-10-13
tags:
- AI
- pgvector
- PostgreSQL
- Vector-Database
- Embedding
- ANN
- HNSW
- rag
- Semantic-Search
draft: false
enableToc: true
description: "PostgreSQL에서 벡터 검색을 쓰게 하는 pgvector의 선택 기준, 벡터 타입과 인덱스 한도, HNSW 파라미터, 하이브리드 검색 SQL과 운영 방법을 정리한다."
summary: "pgvector는 PostgreSQL에 벡터 타입과 유사도 검색을 추가하는 오픈소스 익스텐션이다. 트랜잭션, JOIN, 집계를 벡터 검색과 함께 쓸 수 있고 전용 벡터 DB보다 운영이 단순해, 이미 PostgreSQL을 쓰고 벡터가 수백만 개 이하일 때 먼저 검토할 만하다. HNSW 인덱스는 vector 타입에서 2,000차원까지만 지원하므로 3072차원 임베딩에는 halfvec을 쓴다. FTS와 RRF로 결합한 하이브리드 검색은 SQL로 구현할 수 있다."
published: 2025-10-13
modified: 2026-12-23
---
pgvector는 PostgreSQL에 벡터 타입과 유사도 검색을 추가하는 오픈소스 익스텐션이다. 이미 PostgreSQL을 쓰고 벡터가 수백만 개 이하라면 별도 벡터 DB를 두기 전에 먼저 검토할 만하다. 임베딩과 업무 데이터를 한 트랜잭션에서 다루고, 벡터 검색을 JOIN이나 Full Text Search(FTS)와 SQL 하나로 묶을 수 있기 때문이다.

## pgvector를 선택하는 기준

전용 벡터 DB를 따로 두면 벡터와 메타데이터가 두 시스템에 나뉜다. 두 저장소의 동기화, 제한적인 JOIN과 집계, 별도 운영과 새 API 학습이 비용으로 남는다. pgvector는 이 비용을 줄이는 대신 검색 확장을 PostgreSQL 한 대의 한계 안에서 해결해야 한다.

| 특성 | pgvector | Qdrant | Milvus |
|------|----------|--------|--------|
| 형태 | PostgreSQL 익스텐션 | 전용 벡터 DB | 전용 벡터 DB |
| 규모 | 수백만 개 | 수억 개 | 수십억 개 |
| JOIN과 집계 | SQL 전체 | 제한적 | 제한적 |
| ACID 트랜잭션 | 지원 | 미지원 | 미지원 |
| 운영 복잡도 | 낮음 | 중간 | 높음 |
| 먼저 검토할 조건 | PostgreSQL 사용 중, 복잡한 SQL, 하이브리드 검색 | 검색 성능 우선, 다중 조건 필터, 잦은 실시간 업데이트 | 수천만~수억 개 이상, 분산 시스템 운영 경험, GPU 가속 |

규모 열은 대략적인 구분이다. 버전과 벤치마크, 비용 비교는 [[2025-10-13-pgvector-vs-Qdrant-vs-Milvus-Performance-Comparison|pgvector vs Qdrant vs Milvus 성능 비교]]에서 다룬다.

## 벡터 타입과 거리 연산

### 저장 한도와 인덱스 한도

`vector(n)`은 32비트 실수 n개를 저장하고, 선언한 차원 수와 다른 값은 거부한다. 값은 `'[0.1, 0.2, 0.3]'`처럼 대괄호로 감싼 배열로 쓴다.

테이블에 저장할 수 있는 차원과 인덱스를 만들 수 있는 차원은 다르다. [공식 문서](https://github.com/pgvector/pgvector#hnsw)의 HNSW 한도는 다음과 같다.

| 타입 | 저장 크기 | 저장 한도 | HNSW 인덱스 한도 |
|------|------|------|------|
| `vector` | 4 × 차원 + 8바이트 | 16,000차원 | 2,000차원 |
| `halfvec` | 2 × 차원 + 8바이트 | 16,000차원 | 4,000차원 |

자주 쓰는 임베딩 모델의 차원 수는 OpenAI text-embedding-3-small 1536, text-embedding-3-large 3072, Cohere embed-v3 1024, BGE-M3 1024다. 이 가운데 3072차원은 `vector` 타입으로 저장할 수는 있지만 그대로는 HNSW 인덱스를 만들 수 없다. 16비트 실수를 쓰는 `halfvec`으로 변환해 인덱싱하거나, 모델이 지원하면 차원을 줄여 저장한다. `halfvec`은 pgvector 0.7.0에서 추가됐다.

### 거리 연산자

| 연산자 | 거리 함수 | 범위 | 사용하는 경우 |
|--------|----------|------|------------|
| `<=>` | 코사인 거리 | [0, 2] | 대부분의 텍스트 임베딩 |
| `<->` | L2 (유클리디안) | [0, ∞) | 벡터 크기까지 비교할 때 |
| `<#>` | 음의 내적 | (-∞, ∞) | 정규화된 벡터 |

이 밖에 L1 거리(`<+>`)와 이진 벡터용 Hamming(`<~>`), Jaccard(`<%>`) 거리도 있다.

모든 연산자는 값이 작을수록 가깝다. `<#>`가 내적의 부호를 뒤집어 돌려주는 것도 오름차순 정렬에 맞추기 위해서다. 코사인 유사도를 점수로 보여주려면 `1 - (embedding <=> query)`로 바꾼다.

벡터가 길이 1로 정규화돼 있으면 코사인 유사도와 내적의 순위가 같다. [공식 문서](https://github.com/pgvector/pgvector#exact-search)는 OpenAI 임베딩처럼 정규화된 벡터에 내적을 쓰라고 권한다. 정규화로 검색이 10-20% 빨라진다는 수치는 출처를 확인하지 못했다.

## HNSW 인덱스

### 검색 방식

인덱스가 없으면 pgvector는 모든 벡터와 거리를 비교해 정확한 결과를 낸다. HNSW(Hierarchical Navigable Small World)는 벡터를 다층 그래프로 연결하고 일부만 탐색하는 ANN(Approximate Nearest Neighbor) 알고리즘이다. 탐색량이 대략 O(n)에서 O(log n)으로 줄지만 가까운 벡터를 놓칠 수 있다.

```mermaid
flowchart TB
    Q["질의 벡터"] --> L2["상위 레이어<br/>노드가 적고 이동 거리가 김"]
    L2 -->|"가장 가까운 노드에서 내려감"| L1["중간 레이어"]
    L1 -->|"가장 가까운 노드에서 내려감"| L0["최하위 레이어<br/>모든 벡터가 있음"]
    L0 -->|"ef_search개 후보 유지"| R["가까운 벡터 상위 k개"]
```

상위 레이어에서 대략적인 위치를 찾고 최하위 레이어에서 후보를 좁힌다. 이때 유지하는 후보 수가 `ef_search`이므로, 이 값을 키우면 정확도가 오르고 속도가 떨어진다.

### 파라미터

| 파라미터 | 의미 | 기본값 | 조정 범위 | 키울 때의 영향 |
|---------|------|--------|----------|------|
| `m` | 레이어당 최대 연결 수 | 16 | 8-64 | 정확도와 메모리 증가 |
| `ef_construction` | 구축할 때의 후보 수 | 64 | 64-200 | 정확도와 구축 시간 증가 |
| `ef_search` | 검색할 때의 후보 수 | 40 | 40-400 | 정확도와 검색 시간 증가 |

`m`과 `ef_construction`은 인덱스를 만들 때 정하고, `ef_search`는 세션이나 트랜잭션마다 바꿀 수 있다. 다시 만들 필요가 없는 `ef_search`부터 조정한다.

```sql
BEGIN;
SET LOCAL hnsw.ef_search = 100;
SELECT id FROM items ORDER BY embedding <=> '[...]' LIMIT 10;
COMMIT;
```

데이터 규모별로 시험을 시작할 값은 다음과 같다. 공식 권장값은 아니며, 정확 검색의 결과와 비교해 recall을 확인하면서 조정한다.

| 벡터 수 | m | ef_construction | ef_search |
|--------|---|----------------|-----------|
| < 10K | 8 | 64 | 40 |
| 10K-100K | 16 | 64 | 40 |
| > 100K | 32 | 128 | 100 |
| 정확도 우선 | 64 | 256 | 200 |

### 인덱스를 고르는 기준

| 특성 | 인덱스 없음 | IVFFlat | HNSW |
|------|------|---------|------|
| 방식 | 전체 비교 | 클러스터로 나눠 일부만 탐색 | 다층 그래프 탐색 |
| 정확도 | 100% | 탐색할 클러스터 수(`probes`)에 따라 달라짐 | 같은 속도에서 IVFFlat보다 높음 |
| 구축 시간과 메모리 | 없음 | 적음 | 많음 |
| 빈 테이블에 생성 | 해당 없음 | 데이터를 넣은 뒤 생성해야 함 | 가능 |

대부분은 HNSW로 시작한다. 벡터가 1,000개 미만이면 순차 스캔이 더 빠를 수 있어 인덱스가 필요 없고, 1K-10K에서는 IVFFlat도 고려하며, 10K를 넘으면 HNSW를 쓴다. 수백만 개 이상에서 HNSW를 메모리에 올릴 수 없을 때도 IVFFlat이 대안이 된다.

`WHERE` 조건을 함께 쓰면 결과가 `LIMIT`보다 적게 나올 수 있다. 인덱스가 후보를 먼저 고르고 조건은 나중에 적용되기 때문이다. 0.8.0부터는 후보를 더 찾아오는 iterative index scan을 지원하며, 1.0 전에는 [`hnsw.iterative_scan`](https://github.com/pgvector/pgvector/tree/v0.8.7#iterative-index-scans)을 직접 켜야 한다.

## 하이브리드 검색 구현

의미 검색은 유의어와 다른 표현을 찾지만 "PostgreSQL 18" 같은 정확한 키워드에 약하고, 키워드 검색은 그 반대다. 두 결과를 합치면 구현은 복잡해지는 대신 양쪽의 누락을 줄인다.

PostgreSQL 기본 FTS는 BM25를 쓰지 않는다. `ts_rank`와 `ts_rank_cd`는 [단어 빈도와 근접도로 점수를 매기고 전체 문서의 통계는 쓰지 않는다](https://www.postgresql.org/docs/18/textsearch-controls.html#TEXTSEARCH-RANKING). BM25 순위가 필요하면 별도 익스텐션이나 검색 엔진을 검토한다.

두 검색의 점수는 척도가 다르므로 순위로 합치는 RRF(Reciprocal Rank Fusion)를 쓴다.

```
RRF_score = 1/(k + rank_dense) + 1/(k + rank_sparse)
```

`k`가 클수록 상위 순위 사이의 점수 차이가 작아진다. 60을 흔히 쓰고, [Supabase의 하이브리드 검색 가이드](https://supabase.com/docs/guides/ai/hybrid-search)는 기본값으로 50을 쓴다.

```mermaid
flowchart TB
    Q["사용자 질의"] --> D["의미 검색<br/>pgvector 상위 20개"]
    Q --> S["키워드 검색<br/>PostgreSQL FTS 상위 20개"]
    D -->|"순위"| R["RRF로 점수 합산"]
    S -->|"순위"| R
    R --> T["상위 10개"]
```

다음은 text-embedding-3-large의 3072차원 벡터를 저장하는 RAG용 스키마다. `vector(3072)`에는 인덱스를 만들 수 없으므로 `halfvec`으로 변환한 식에 인덱스를 건다.

```sql
CREATE EXTENSION IF NOT EXISTS vector;

CREATE TABLE documents (
  id bigserial PRIMARY KEY,
  title text NOT NULL,
  content text NOT NULL,
  metadata jsonb,
  fts tsvector GENERATED ALWAYS AS (to_tsvector('simple', title || ' ' || content)) STORED,
  embedding vector(3072)
);

CREATE INDEX ON documents USING hnsw ((embedding::halfvec(3072)) halfvec_cosine_ops);
CREATE INDEX ON documents USING gin (fts);
```

검색은 두 결과를 각각 20개까지 구한 뒤 `FULL OUTER JOIN`으로 합친다. 한쪽에만 나온 문서는 `coalesce`로 없는 쪽 점수를 0으로 처리한다. `$1`은 질의 임베딩, `$2`는 검색어다.

```sql
WITH semantic AS (
  SELECT id, row_number() OVER (ORDER BY distance) AS rank
  FROM (
    SELECT id, embedding::halfvec(3072) <=> $1::halfvec(3072) AS distance
    FROM documents
    ORDER BY embedding::halfvec(3072) <=> $1::halfvec(3072)
    LIMIT 20
  ) AS nearest
), keyword AS (
  SELECT id, row_number() OVER (ORDER BY score DESC) AS rank
  FROM (
    SELECT id, ts_rank_cd(fts, query) AS score
    FROM documents, websearch_to_tsquery('simple', $2) AS query
    WHERE fts @@ query
    ORDER BY score DESC
    LIMIT 20
  ) AS matched
)
SELECT id,
       coalesce(1.0 / (60 + semantic.rank), 0)
     + coalesce(1.0 / (60 + keyword.rank), 0) AS rrf_score
FROM semantic
FULL OUTER JOIN keyword USING (id)
ORDER BY rrf_score DESC
LIMIT 10;
```

`simple` 설정은 어간을 분석하지 않는다. 한국어에서는 "데이터베이스"와 "데이터베이스를"이 다른 단어로 색인되므로 형태소 분석기를 붙이거나 검색어 처리를 따로 설계한다.

같은 테이블로 콘텐츠 기반 추천도 만들 수 있다. 사용자가 본 문서의 임베딩을 질의 벡터로 쓰고 그 문서를 결과에서 제외하면 된다. 이용 기록이 없는 새 아이템도 추천할 수 있지만 비슷한 항목만 반복될 수 있어 다양성은 따로 보완한다.

## 운영

### 데이터 적재와 인덱스 생성 순서

1. 대량 데이터는 `COPY`로 넣는다. 프로그램에서 나눠 넣는다면 준비된 명령문으로 500-2,000개씩 묶고 트랜잭션 단위로 커밋한다.
2. 처음 적재할 때는 데이터를 넣은 뒤 인덱스를 만든다. 기존 테이블에 대량으로 추가할 때는 인덱스를 지우고 다시 만드는 방법도 비교한다.
3. 운영 중인 테이블에서는 쓰기를 막지 않도록 `CREATE INDEX CONCURRENTLY`를 쓴다.

100K 벡터를 넣을 때 인덱스를 유지하면 2시간, 넣은 뒤 다시 만들면 1시간이라는 값도 있으나 측정 조건과 출처를 확인하지 못했다.

HNSW는 데이터를 추가하거나 지울 때마다 인덱스를 다시 만들 필요가 없다. 다만 삭제가 많으면 VACUUM이 오래 걸릴 수 있다. 공식 문서는 [먼저 `REINDEX INDEX CONCURRENTLY`를 실행한 뒤 VACUUM](https://github.com/pgvector/pgvector#vacuuming)하는 방법을 안내한다.

### 메모리

HNSW 구축은 그래프가 `maintenance_work_mem` 안에 들어갈 때 훨씬 빠르다. 넘치면 PostgreSQL이 이를 알리는 NOTICE를 출력한다. RAM 32GB 서버의 설정 예는 다음과 같다.

| 설정 | 값 | 기준 |
|------|--------|------|
| `shared_buffers` | 8GB | RAM의 25% |
| `effective_cache_size` | 24GB | RAM의 75% |
| `maintenance_work_mem` | 2GB | 인덱스 구축 |
| `work_mem` | 256MB | 정렬과 해시 작업마다 할당 |

`work_mem`은 질의 하나에서도 여러 번 할당될 수 있으므로 동시 접속이 많으면 낮춘다.

인덱스 크기는 벡터 크기의 3-5배로 어림한다. 100K × 1536차원 × 4바이트의 네 배면 약 2.4GB다. 이 배율은 출처를 확인하지 못한 값이고 `m`에 따라 달라지므로 실제 크기는 `pg_relation_size()`로 잰다.

### 모니터링

| 지표 | 확인 방법 | 점검을 시작할 기준 |
|------|----------|----------|
| 인덱스 크기 | `pg_relation_size()` | 사용 가능한 메모리 초과 |
| 쿼리 시간 | `EXPLAIN ANALYZE` | 100K 벡터에서 50ms 이상 |
| 캐시 히트율 | `pg_stat_database` | 95% 이하 |
| 인덱스 스캔 비율 | `pg_stat_user_indexes` | 80% 이하 |
| recall | 같은 질의의 정확 검색과 비교 | 서비스의 목표치 미달 |

기준값은 경험적인 출발점이다. 지연시간만 보면 근사 검색의 누락을 알 수 없으므로 recall도 함께 확인한다.

## PostgreSQL 18과 함께 쓸 때

PostgreSQL 18은 [2025년 9월 25일](https://www.postgresql.org/docs/18/release-18.html)에 나왔고, pgvector는 [2025년 9월 4일의 0.8.1](https://github.com/pgvector/pgvector/blob/master/CHANGELOG.md)에서 PostgreSQL 18(rc1) 지원을 추가했다. 2024년 4월에 나온 0.7.0 대신 0.8.1 이상을 설치한다.

버전별로 성능에 영향을 주는 변경은 다음과 같다.

- pgvector 0.6.0(2024-01-29): HNSW 병렬 구축
- pgvector 0.7.0(2024-04-29): Linux x86-64에서 CPU에 맞는 거리 함수를 고르는 디스패치
- pgvector 0.8.0(2024-10-30): HNSW 검색과 삽입 성능 개선, iterative index scan
- PostgreSQL 18: 순차 스캔, 비트맵 힙 스캔, VACUUM의 [비동기 I/O](https://www.postgresql.org/about/news/postgresql-18-released-3142/)

pgvector 0.8.1의 HNSW 검색은 비동기 I/O의 적용 대상이 아니다. 2026년 12월 기준 최신 버전인 [1.0.0](https://github.com/pgvector/pgvector/blob/master/CHANGELOG.md)에서 인덱스의 비동기 I/O가 추가됐고 iterative index scan도 기본으로 켜진다.

PostgreSQL 15와 18의 성능을 비교한 아래 값은 출처를 확인하지 못했다. 1536차원 벡터 100K개, `m=16`, `ef_construction=64` 조건이라고 적혀 있으나 하드웨어와 pgvector 버전이 없어, PostgreSQL과 pgvector 중 어느 쪽의 효과인지 구분할 수 없다.

| 작업 (출처 미확인) | PostgreSQL 15 | PostgreSQL 18 | 감소율 |
|------|--------------|--------------|--------|
| 인덱스 구축 | 180초 | 125초 | 30% |
| 단일 벡터 검색 | 15ms | 6ms | 60% |
| 배치 검색 (100개) | 1.2초 | 0.4초 | 67% |
| 하이브리드 검색 | 85ms | 32ms | 62% |

SIMD 최적화로 2-3배, 병렬 쿼리로 3-5배 빨라진다는 값도 마찬가지로 근거를 확인하지 못했다.

## 참고 자료

### 공식 문서

- [pgvector GitHub](https://github.com/pgvector/pgvector): 공식 저장소
- [Supabase Hybrid Search Guide](https://supabase.com/docs/guides/ai/hybrid-search): RRF 구현 가이드
- [PostgreSQL Documentation](https://www.postgresql.org/docs/18/): PostgreSQL 18 공식 문서

### 관련 글

- [[RAG+Groq]]: RAG 시스템 구축
- [[LangChain]]: 문서 처리 파이프라인
- [[Knowledge Graphs for RAG]]: 지식 그래프 연동
