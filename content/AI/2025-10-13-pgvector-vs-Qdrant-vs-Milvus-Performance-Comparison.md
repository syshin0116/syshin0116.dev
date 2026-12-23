---
title: 2025년 pgvector vs Qdrant vs Milvus 상세 성능 비교
date: 2025-10-13
tags:
- AI
- pgvector
- Qdrant
- Milvus
- Vector-Database
- Performance
- benchmark
- rag
- Hybrid-Search
draft: false
enableToc: true
description: "pgvector(PostgreSQL 18), Qdrant 1.15, Milvus 2.6의 성능, 기능, 비용을 비교한다. 출처를 확인한 수치와 확인하지 못한 수치를 나누고 규모와 요구사항별 선택 기준을 정리한다."
summary: "PostgreSQL을 이미 쓰고 벡터가 수백만 개 이하면 pgvector, 복잡한 필터와 꼬리 지연시간이 중요하면 Qdrant, 1억 개를 넘으면 Milvus를 먼저 검토한다. Tiger Data의 50M 벡터 벤치마크에서는 pgvectorscale을 쓴 PostgreSQL의 처리량이 Qdrant보다 11.4배 높았고 p99는 Qdrant가 48% 낮았다. Milvus 2.6은 RaBitQ와 SQ8 Refine으로 메모리 72% 절감과 QPS 4배를 발표했다. 출처를 확인하지 못한 수치는 본문에서 따로 표시한다."
published: 2025-10-13
modified: 2026-12-23
---
이 글은 pgvector(PostgreSQL 18), Qdrant 1.15, Milvus 2.6의 성능과 기능, 운영 비용을 비교한다. 이미 PostgreSQL을 쓰고 벡터가 수백만 개 이하라면 pgvector, 필터 조건이 복잡하고 꼬리 지연시간이 중요하면 Qdrant, 1억 개를 넘거나 테넌트별 컬렉션이 많으면 Milvus를 먼저 검토한다.

> [!warning] 수치의 출처
> 이 글의 수치는 하나의 환경에서 세 DB를 나란히 측정한 결과가 아니다. 공개 벤치마크나 릴리스 노트에서 출처를 확인한 값은 2절에 링크와 함께 모았다. 3절의 표와 본문에서 "출처 미확인"으로 표시한 값은 근거 자료와 측정 조건을 확인하지 못했으므로 선택 근거로 쓰지 않는다.

## 1. 선택 기준과 비교 대상

### 먼저 검토할 DB

```mermaid
flowchart TB
    A{"PostgreSQL을<br/>이미 쓰는 서비스"} -->|예| B{"벡터 수"}
    A -->|아니요| C{"벡터 수"}
    B -->|"수백만 개 이하"| P["pgvector"]
    B -->|"그 이상"| C
    C -->|"1억 개 미만"| Q["Qdrant"]
    C -->|"1억 개 이상"| M["Milvus"]
```

기존 인프라와 벡터 수만으로 첫 후보가 좁혀진다. 그다음 아래 조건으로 후보를 바꿀지 판단한다.

| 조건 | pgvector | Qdrant | Milvus |
|------|----------|--------|--------|
| 벡터 규모 | 1M 미만에서 우선 검토 | 1M~100M | 100M 초과 |
| p99 요구 | 100ms 미만 | 50ms 미만 | 200ms 미만 |
| 맞는 경우 | SQL 조인과 트랜잭션, MVP | 복잡한 필터, 잦은 업데이트 | 대규모 멀티테넌시, 메모리 절감 |
| 맞지 않는 경우 | 여러 노드에 걸친 수평 확장 | 관계형 조인이 많은 질의 | 분산 시스템 운영 인력이 없는 팀 |
| 운영 복잡도 | 낮음 | 중간 | 높음 |

규모와 지연시간 경계는 공식 기준이 아니라 검토를 시작할 때 쓰는 대략적인 값이다. 차원 수, 목표 recall, 필터 비율에 따라 달라지므로 실제 워크로드로 벤치마크한 뒤 결정한다.

### 비교 대상 버전

| 데이터베이스 | 버전 | 출시일 | 관련 변경 |
|------------|------|--------|----------|
| PostgreSQL | 18 | [2025-09-25](https://www.postgresql.org/docs/18/release-18.html) | 비동기 I/O |
| pgvector | 0.7.0 | [2024-04-29](https://github.com/pgvector/pgvector/blob/master/CHANGELOG.md) | `halfvec`, `sparsevec`, 거리 함수의 CPU 디스패치 |
| Qdrant | 1.15.0 | [2025-07-18](https://github.com/qdrant/qdrant/releases/tag/v1.15.0) | 1.5비트와 2비트 양자화, 다국어 텍스트 인덱스, HNSW healing |
| Milvus | 2.6.0 | [2025-08-06](https://milvus.io/docs/v2.6.x/release_notes.md) (rc1은 2025-06-18) | RaBitQ 1비트 양자화, JSON Path Index, Storage Format V2 |

pgvector 0.7.0은 PostgreSQL 18보다 먼저 나왔다. PostgreSQL 18(rc1) 지원은 [2025년 9월 4일의 0.8.1](https://github.com/pgvector/pgvector/blob/master/CHANGELOG.md)에서 추가됐으므로 PostgreSQL 18과 함께 쓸 때는 0.8.1 이상을 설치한다.

2026년 12월 기준으로 pgvector는 [1.0.0](https://github.com/pgvector/pgvector/blob/master/CHANGELOG.md), Qdrant는 [1.21.0](https://github.com/qdrant/qdrant/releases/tag/v1.21.0), Milvus는 [3.0 계열](https://milvus.io/docs/release_notes.md)까지 나왔다. 아래 비교는 2025년 10월 시점의 버전을 다룬다.

## 2. 출처를 확인한 성능 수치

### PostgreSQL과 Qdrant: 처리량과 꼬리 지연시간의 차이

세 DB 중 둘을 같은 조건에서 비교한 자료는 [Tiger Data의 벤치마크](https://www.tigerdata.com/blog/pgvector-vs-qdrant)다. 768차원 Cohere 임베딩 50M개를 16 vCPU, 128GB RAM의 AWS r6id.4xlarge 한 대에서 검색했다. 버전은 PostgreSQL 16.8, pgvector 0.6.1, pgvectorscale 0.7.0과 Qdrant 1.13.4이고, 필터 없는 검색만 다뤘다.

| 메트릭 (recall 99%) | PostgreSQL + pgvector + pgvectorscale | Qdrant |
|--------|------|------|
| 처리량 | 471.57 QPS | 41.47 QPS |
| p50 지연시간 | 31.07ms | 30.75ms |
| p95 지연시간 | 60.42ms | 36.73ms |
| p99 지연시간 | 74.60ms | 38.71ms |
| 인덱스 구축 | 11.1시간 | 3.3시간 |

PostgreSQL의 처리량이 11.4배 높고, Qdrant의 p99가 48% 낮다. 이 결과를 읽을 때는 다음 조건을 함께 본다.

- PostgreSQL 쪽 인덱스는 pgvector의 HNSW 대신 pgvectorscale의 StreamingDiskANN이다. pgvector만 설치한 환경에 471 QPS를 기대할 근거로는 쓸 수 없다.
- 11.4배는 Qdrant와 비교한 값이며 PostgreSQL 18의 비동기 I/O와 무관하다.
- recall 90%에서는 처리량 차이가 4.4배(1,589 대 360 QPS)로 줄고, p99는 PostgreSQL 15.73ms, Qdrant 5.79ms다.
- Tiger Data는 PostgreSQL 제품을 파는 회사이고, 글에서도 Qdrant의 HNSW 파라미터를 최적으로 맞췄다고 확신하지 못한다고 밝힌다. Qdrant가 낸 [자체 벤치마크](https://qdrant.tech/benchmarks/)도 함께 읽는다.

### Milvus 2.6: 공급사 발표 수치

Milvus의 [2.6 프리뷰 글](https://milvus.io/blog/milvus-26-preview-72-memory-reduction-without-compromising-recall-and-4x-faster-than-elasticsearch.md)은 768차원 벡터 1M개를 AWS m6id.2xlarge에서 VectorDBBench로 잰 결과를 싣는다.

| 메트릭 | IVF_FLAT | RaBitQ 1비트 | RaBitQ 1비트 + SQ8 Refine |
|--------|------|--------|------|
| 메모리 | 100% | 3% | 28% (72% 절감) |
| Recall | 95.2% | 76.3% | 94.9% |
| QPS | 236 | 648 | 946 (4배) |

메모리 72% 절감과 QPS 4배는 SQ8 Refine을 함께 쓴 구성의 값이다. 1비트 양자화만 쓰면 메모리는 더 줄지만 recall이 76.3%까지 떨어진다.

나머지 발표 수치는 적용 범위가 제한된다.

- 전문 검색: BEIR 데이터셋에서 Elasticsearch의 3~4배 처리량. 일부 워크로드는 최대 7배다.
- JSON Path Index: 레코드 100M개 이상에서 필터 지연시간이 140ms(P99 480ms)에서 1.5ms(P99 10ms)로 99% 줄었다. [출시 글](https://milvus.io/blog/introduce-milvus-2-6-built-for-scale-designed-to-reduce-costs.md)은 이를 100배로 표현한다.
- Storage Format V2: [릴리스 노트](https://milvus.io/docs/v2.6.x/release_notes.md) 기준으로 이전 Parquet 형식 대비 최대 100배, 파일 수는 최대 98% 감소. 단건 조회와 소량 조회의 병목을 줄인 결과이며 벡터 검색 전체가 100배 빨라진다는 뜻은 아니다.

### PostgreSQL 18 비동기 I/O: HNSW 검색에는 적용되지 않는 개선

[PostgreSQL 18 발표](https://www.postgresql.org/about/news/postgresql-18-released-3142/)는 비동기 I/O(AIO)가 순차 스캔, 비트맵 힙 스캔, VACUUM에 적용되고 특정 시나리오에서 최대 3배 빨라졌다고 설명한다. 일반 인덱스 스캔은 목록에 없다.

pgvector 0.8.1의 HNSW는 [비트맵 스캔을 지원하지 않으므로](https://github.com/pgvector/pgvector/blob/v0.8.1/src/hnsw.c#L320) HNSW 검색이 비트맵 힙 스캔의 개선을 받지 않는다. AIO의 이득은 인덱스 없는 정확 검색의 테이블 스캔과 벡터 테이블의 VACUUM에서 기대할 수 있다. 인덱스의 비동기 I/O는 2026년 12월의 [pgvector 1.0.0](https://github.com/pgvector/pgvector/blob/master/CHANGELOG.md)에서 추가됐다.

AIO 방식은 [`io_method`](https://www.postgresql.org/docs/18/runtime-config-resource.html)로 정한다. 기본값은 플랫폼과 관계없이 `worker`이고, `io_uring`은 Linux(커널 5.1+)에서 liburing을 포함해 빌드했을 때만 고를 수 있다. 어느 쪽이 빠른지는 대상 환경에서 비교한다.

### Qdrant: 1.8에서 나온 sparse 검색 16배

Sparse vector 검색 16배 개선은 2024년 3월의 [Qdrant 1.8.0](https://qdrant.tech/articles/qdrant-1.8.x/)에서 발표됐다. 지연시간 분포의 중심이 약 2200ms에서 135ms로 줄었다는 결과다. 1.15에서는 로컬 BM25 추론과 mutable map index 성능 개선이 [1.15.2](https://github.com/qdrant/qdrant/releases/tag/v1.15.2)에 들어갔다. 텍스트 색인을 위해 별도 추론 서비스를 붙일 필요가 줄었지만, 공식 노트에는 지연시간 감소 폭이 나오지 않는다.

## 3. 출처를 확인하지 못한 수치

이 절의 표는 글을 발행할 때 실은 값이다. 아래 사양과 데이터셋도 함께 적혀 있었지만, 이 환경에서 잰 값이 있는지는 확인되지 않는다.

- CPU 16코어, RAM 64GB, NVMe SSD 1TB, Linux(io_uring 지원)
- 1536차원(OpenAI text-embedding-3-small) 벡터 1M, 10M, 50M, 100M개, 필드 5-10개의 JSON 메타데이터

### 삽입과 인덱스 구축

| 데이터베이스 | 1M | 10M | 50M | 100M |
|-------------|---------|----------|----------|-----------|
| Milvus 2.6 | 삽입 12.02초, 인덱싱 0.60초 | ~2분 | ~11분 | ~20분 (예상) |
| Qdrant 1.15 | 삽입 41.27초 | ~7분 | 3.3시간 (인덱스 구축) | ~6.6시간 (예상) |
| pgvector (PG18) | ~1분 | ~10분 | 11.1시간 (인덱스 구축) | ~22시간 (예상) |

50M 열의 3.3시간과 11.1시간은 2절의 Tiger Data 측정값과 같다. 원 자료의 버전은 Qdrant 1.13.4와 pgvectorscale이고 차원도 768이라 표의 행 이름과 맞지 않는다. 100M 열은 이 값을 두 배로 늘린 추정이다. Milvus 열의 50M 값은 무엇까지 포함한 시간인지 알 수 없어 나란히 비교할 수 없다.

### 검색 지연시간과 처리량

Top-10 검색 기준이며, recall과 동시 접속 수가 적혀 있지 않다.

| 벡터 수 | 메트릭 | pgvector (PG18) | Qdrant 1.15 | Milvus 2.6 |
|--------|--------|----------------|------------|-----------|
| 100K | 평균 | 12.5ms | 8.3ms | 10.1ms |
| 100K | p50 | 10.2ms | 7.1ms | 8.5ms |
| 100K | p99 | 38.7ms | 18.4ms | 32.6ms |
| 100K | QPS | 471 | 287 | 358 |
| 1M | 평균 | 45ms | 28ms | 35ms |
| 1M | p99 | 120ms | 75ms | 95ms |
| 1M | QPS | 185 | 312 | 245 |

100K 행의 471 QPS와 38.7ms는 Tiger Data가 50M 벡터에서 얻은 값과 같다. 그중 38.71ms는 pgvector가 아닌 Qdrant의 p99이므로 이 열에 놓인 것 자체가 잘못이다. 두 값을 빼면 100K에서 pgvector의 처리량이 가장 높다고 볼 근거가 없고, 1M 행에서는 오히려 pgvector의 QPS가 가장 낮다.

### HNSW 파라미터

| 설정 (1M 벡터) | 검색 시간 | Recall@10 | 메모리 |
|------|----------|-----------|------------|
| m=8, ef_construction=64 | 15ms | 0.92 | 2.1GB |
| m=16, ef_construction=64 | 25ms | 0.96 | 3.8GB |
| m=32, ef_construction=128 | 42ms | 0.98 | 7.2GB |
| m=64, ef_construction=256 | 78ms | 0.99 | 14.5GB |

`m`과 `ef_construction`을 키우면 recall이 오르고 메모리와 시간이 늘어난다는 방향만 참고한다. 1536차원 float32 벡터 1M개는 원본만 약 6.1GB이므로 메모리 열이 벡터를 포함한 값인지도 확인이 필요하다. 시작점으로는 `m=16, ef_construction=64`를 쓰고, 정확도가 모자라면 `m=32, ef_construction=128`, 메모리와 속도가 급하면 `m=8, ef_construction=64`를 시험한다.

### 필터링

1M 벡터에서 10%를 남기는 필터 기준이다.

| 필터링 유형 | Qdrant 1.15 | Milvus 2.6 | pgvector (PG18) |
|------------|------------|-----------|-----------------|
| 단일 메타데이터 | 12ms | 15ms | 18ms |
| 범위 검색 | 18ms | 22ms | 14ms |
| 복합 조건 (3개) | 15ms | 28ms | 25ms |
| JSON 중첩 필드 | 25ms | 18ms | 35ms |
| 지리적 검색 | 32ms | 45ms | 12ms (PostGIS) |

### 버전별 개선 폭

| 대상 | 작업 | 이전 | 이후 |
|------|------|------|------|
| PostgreSQL 17 → 18 | Sequential Scan | 100 MB/s | 300 MB/s |
| PostgreSQL 17 → 18 | Bitmap Heap Scan | 50 MB/s | 125 MB/s |
| PostgreSQL 17 → 18 | VACUUM | 20 MB/s | 60 MB/s |
| PostgreSQL 17 → 18 | COPY | 80K rows/s | 200K rows/s |
| PostgreSQL 17 → 18 | Index Scan | 15K rows/s | 35K rows/s |
| Qdrant 1.14 → 1.15 | Sparse 인덱싱 | 320ms | 20ms |
| Qdrant 1.14 → 1.15 | Sparse 검색 | 45ms | 8ms |
| Qdrant 1.14 → 1.15 | Hybrid Search | 95ms | 28ms |
| Qdrant 1.15 | 로컬 BM25 추론 | 외부 호출 | 지연시간 50% 감소 |
| Milvus 2.6 RaBitQ | 메모리 | 10GB | 2.8GB |
| Milvus 2.6 RaBitQ | QPS | 1000 | 4000 |
| Milvus 2.6 RaBitQ | Recall@10 | 0.98 | 0.96 |
| Milvus 2.5 → 2.6 | 최대 컬렉션 | 10,000 | 100,000 |
| Milvus 2.5 → 2.6 | 컬렉션 생성 | 2초 | 0.2초 |
| Milvus 2.5 → 2.6 | 컬렉션당 메타데이터 | 100KB | 10KB |

PostgreSQL의 COPY와 Index Scan은 공식 발표의 AIO 적용 대상에 없다. RaBitQ 행은 2절의 공식 비율을 임의의 기준값에 적용한 예로 보인다. Milvus 2.6의 [클러스터당 최대 100,000개 컬렉션](https://milvus.io/blog/introduce-milvus-2-6-built-for-scale-designed-to-reduce-costs.md)은 공식 자료에서 확인되지만, 2.5의 값과 나머지 두 행은 확인되지 않는다.

### 메모리 요구량

1536차원 벡터 100M개 기준이다.

| 데이터베이스 | 최소 RAM | 권장 RAM | 압축 적용 시 |
|------------|---------|----------|-------------------|
| Milvus 2.6 | 180GB | 256GB | 50GB (72% 절감) |
| Qdrant 1.15 | 200GB | 320GB | - |
| pgvector (PG18) | 240GB | 384GB | - |

이 조건의 float32 벡터는 원본만 100M × 1536 × 4바이트, 약 614GB다. 표의 RAM으로는 벡터 전체를 메모리에 올릴 수 없으므로 양자화나 디스크 오프로딩을 전제하고 따로 산정한다.

## 4. 기능 비교

### 필터링

벡터 검색에 메타데이터 조건을 붙이면 두 가지 문제가 생긴다. 먼저 걸러내면 남은 후보를 모두 비교해야 하고, 나중에 걸러내면 결과가 요청한 개수보다 적어진다. 세 DB는 이를 다르게 처리한다.

| 항목 | Qdrant | Milvus | pgvector |
|------------|--------|--------|----------|
| 방식 | [Filterable HNSW](https://qdrant.tech/documentation/manage-data/indexing/): 페이로드 값에 따라 그래프에 간선을 추가하고 카디널리티로 검색 전략을 고름 | JSON Path Index로 중첩 필드를 색인 | SQL `WHERE`와 B-tree 등 PostgreSQL 인덱스 |
| 조건 표현 | JSON DSL (`must=[조건1, 조건2, 조건3]`) | `metadata["category"] == "electronics" AND price > 100` 형식의 표현식 | SQL |
| 지리 검색 | 지원 | 제한적 | PostGIS |
| 시계열 | 직접 구현 | 직접 구현 | TimescaleDB |
| 주의점 | 페이로드 인덱스를 데이터 적재 전에 만들어야 필터용 간선이 생김 | 자주 쓰는 경로를 골라 인덱스를 생성 | HNSW에서 결과가 모자라면 [iterative index scan](https://github.com/pgvector/pgvector/tree/v0.8.7#iterative-index-scans) 설정 |

pgvector의 iterative index scan은 0.8.0에서 추가됐다. 1.0 전에는 `hnsw.iterative_scan`을 직접 켜야 한다.

### 하이브리드 검색과 고급 검색

Dense 검색 Top 20과 BM25 같은 sparse 검색 Top 20을 RRF(Reciprocal Rank Fusion)로 합쳐 Top 10을 고르는 구성이 흔하다. 점수 대신 순위를 쓰므로 척도가 다른 두 결과를 정규화하지 않아도 된다.

| 항목 | Milvus 2.6 | Qdrant 1.15 | pgvector |
|------|-----------|------------|----------|
| 키워드 검색 | BM25 내장 | 로컬 BM25 추론 (1.15.2부터) | PostgreSQL FTS (`ts_rank_cd`, BM25 아님) |
| RRF | 내장 | [Query API에 내장](https://qdrant.tech/documentation/concepts/hybrid-queries/) | SQL로 직접 작성 |
| 그 밖의 검색 | 시간 가중 랭킹, 범위 검색, 그룹별 결과 제한, 멀티모달 | 비유사 검색, [MMR](https://qdrant.tech/blog/qdrant-1.15.x/) 다양성 재정렬, 양/음 예제로 방향을 정하는 Discovery와 Context 검색, 멀티벡터 | 조인, 윈도우 함수, PostGIS, TimescaleDB와 결합 |

pgvector는 검색과 업무 데이터를 한 질의에서 다룬다. "5km 이내이면서 유사도가 0.7을 넘는 상품"이나 "최근 7일 문서의 카테고리별 Top-N"을 SQL 하나로 쓰고, 같은 트랜잭션에서 원본과 임베딩을 갱신할 수 있다. SQL 예제는 [[2025-10-13-pgvector-PostgreSQL-Vector-Database-Extension|pgvector 상세 글]]에 있다.

### 확장성과 멀티테넌시

| 데이터베이스 | 벡터 규모 | 클러스터링 | 샤딩 | 복제 |
|------------|------------|-----------|------|------|
| Milvus 2.6 | 100억+ | 기본 제공 | 자동 | 다중 복제본 |
| Qdrant 1.15 | 10억+ | 기본 제공 | 수동 | 다중 복제본 |
| pgvector (PG18) | 수백만 | Citus 필요 | 수동 (Citus) | 스트리밍 복제 |

규모 열은 대략적인 구분이다. Tiger Data의 측정처럼 PostgreSQL에서도 pgvectorscale을 쓰면 단일 노드에서 50M개를 검색할 수 있다.

테넌트를 나누는 방식은 격리 수준과 관리 비용으로 고른다.

| 방식 | 장점 | 단점 |
|------|------|------|
| 테넌트별 컬렉션 | 격리가 확실하고 삭제가 쉬움 | 테넌트가 많으면 컬렉션 상한과 메타데이터 부담을 확인해야 함 |
| 한 컬렉션 안의 파티션 | 메타데이터 부담이 적음 | 격리가 제한적 |
| `tenant_id` 필터 | 구조가 단순함 | 물리적 격리가 없고 필터 누락이 곧 데이터 노출로 이어짐 |

## 5. 운영과 비용

### 설치와 유지보수

| 항목 | pgvector | Qdrant | Milvus |
|------|----------|--------|--------|
| 설치 | brew/apt + make, 3단계, 5분 | Docker 컨테이너 하나, 2단계, 10분 | Kubernetes Helm, 10+ 단계, 30분+ |
| 의존성 | PostgreSQL | Docker | Etcd, MinIO, Pulsar 등 |
| 모니터링 | pgAdmin, pg_stat | Qdrant UI, Prometheus | Milvus UI, Grafana |
| 백업 | pg_dump | Snapshot | Milvus Backup |
| 업그레이드 | pg_upgrade | In-place | Rolling Update |
| 학습 부담 | 낮음 (SQL) | 중간 (새 API) | 높음 (분산 시스템) |
| 관리형 서비스 | AWS RDS, Supabase, Neon | Qdrant Cloud | Zilliz Cloud |

설치 시간은 출처 미확인 값이며 대략적인 난이도로만 읽는다. Milvus의 의존성은 클러스터 구성 기준이다.

### 적재와 PostgreSQL 설정

| 데이터베이스 | 배치 크기 (1536차원) | 범위 | 삽입 방식 |
|------------|--------------|----------|-------------|
| Milvus 2.6 | 5,000개 | 3,000-7,000 | 스트리밍 노드 |
| Qdrant 1.15 | 3,000개 | 1,000-5,000 | 배치 upsert |
| pgvector (PG18) | 1,000개 | 500-2,000 | `COPY` 또는 `INSERT` |

배치 크기도 공식 권장값으로 확인된 것은 아니므로 시험을 시작할 값으로 쓴다. pgvector는 [`COPY`로 적재하고 데이터를 넣은 뒤 인덱스를 만드는 순서](https://github.com/pgvector/pgvector#loading)를 권한다.

RAM 64GB 서버의 PostgreSQL 설정 예는 `shared_buffers` 16GB(RAM의 25%), `work_mem` 256MB, `maintenance_work_mem` 4GB, `max_parallel_workers` 8이다. `work_mem`은 정렬이나 해시 작업마다 할당되므로 동시 접속이 많으면 낮춘다.

### 월 비용 추정

벡터 100M개를 AWS에서 운영한다고 가정한 추정이다. 요금 기준일과 계산 근거는 확인되지 않는다.

| 항목 | pgvector (RDS) | Qdrant (ECS) | Milvus (EKS) |
|------|------------------|----------------|----------------|
| 컴퓨팅 | \$2,000 (r6i.8xlarge) | \$2,500 (8xlarge 2대) | \$4,000 (클러스터 5노드) |
| 스토리지 | \$500 (1TB EBS) | \$600 (1.2TB EBS) | \$250 (S3 Tiered) |
| 운영 인력 | \$5,000 (0.5 FTE) | \$10,000 (1 FTE) | \$20,000 (2 FTE) |
| 월 합계 | \$7,500 | \$13,100 | \$24,250 |

합계 차이의 대부분은 운영 인력 가정에서 나온다. 인력을 빼면 \$2,500, \$3,100, \$4,250로 좁혀지므로 팀의 운영 경험에 맞춰 이 항목부터 다시 계산한다.

Milvus의 압축과 계층형 스토리지 효과는 스토리지 \$1,000에서 \$500(50%), 메모리 \$2,800에서 \$784(72%), 컴퓨팅 \$4,000에서 \$1,000(75%)로 추정했다. 메모리와 컴퓨팅은 RaBitQ의 72%와 QPS 4배를 비용에 그대로 적용한 값이라 실제 절감액은 더 작을 수 있다. 계층형 스토리지는 최근 30일 데이터를 NVMe SSD에, 30일 이상을 S3에, 90일 이상을 Glacier에 두는 식으로 구성한다. Qdrant는 관리형 서비스나 Spot 인스턴스, pgvector는 읽기 복제본과 Aurora Serverless로 비용을 조정한다.

## 6. 시나리오별 권장안

아래 인프라와 비용도 출처 미확인 추정이다.

| 시나리오 | 주요 요구사항 | 권장 | 구성 예 | 예상 월 비용 |
|------|------|------|------|------|
| 트래픽이 큰 웹 서비스 | 일 1억+ 검색, p99 100ms 미만, SQL 조인 | pgvector | r6i.8xlarge(256GB RAM) 1대, 읽기 복제본 r6i.4xlarge × 5대, PgBouncer | \$7,500 |
| 실시간 응답 서비스 | p99 50ms 미만, 복잡한 필터, 잦은 업데이트 | Qdrant | c6i.4xlarge × 3, 복제본 3개, Prometheus와 Grafana | \$13,100 |
| 대규모 AI 플랫폼 | 100억+ 벡터, 컬렉션 100,000개, 멀티모달 | Milvus | 쿼리 노드 c6i.8xlarge × 5, 데이터 노드 r6i.4xlarge × 3, S3, RaBitQ | \$15,000 |
| 하이브리드 검색 | BM25 랭킹, 실시간 인덱싱, 낮은 운영 부담 | Milvus, Qdrant, pgvector 순 | BM25와 RRF가 내장된 쪽을 우선 | - |
| MVP와 프로토타입 | 빠른 개발, 기존 스택 활용 | pgvector | Supabase 무료 또는 \$25/월(500MB DB) | \$50-500 |

첫 시나리오의 일 1억 건은 평균으로도 초당 약 1,160건이다. 2절의 단일 노드 처리량은 recall 99%에서 471 QPS, 90%에서 1,589 QPS이므로 피크 트래픽까지 고려하면 읽기 복제본이 필요하다. 이 수치에는 pgvectorscale이 필요하니 사용할 관리형 서비스가 확장을 지원하는지도 확인한다. 표의 \$7,500은 앞의 비용표와 같은 값이고 그 표의 컴퓨팅은 r6i.8xlarge 한 대분이라 복제본 비용이 빠져 있다.

하이브리드 검색에서 운영 부담을 가장 중요하게 본다면 순서가 달라진다. Milvus를 직접 운영할 인력이 없으면 BM25와 RRF를 함께 제공하는 Qdrant가 더 맞다.

## 7. 마이그레이션

### pgvector에서 Qdrant로

벡터 10M개 초과, p99 100ms 초과, 필터 조건 3개 이상, 초당 1000+ 업데이트 가운데 해당하는 항목이 늘어날 때 검토한다. 먼저 인덱스 파라미터, 메모리 설정, iterative scan을 조정하고도 목표에 못 미치는지 확인한다.

1. Qdrant 컬렉션과 페이로드 인덱스를 만든다. (1분)
2. pgvector에서 데이터를 나눠 읽는다.
3. 1,000개씩 Qdrant에 넣는다. (1M당 ~2분)
4. 같은 질의로 두 DB의 recall과 지연시간을 비교한다. (10-30분)

### Qdrant에서 Milvus로

벡터 100M개 초과, 메모리 비용 월 \$10,000+, 스토리지 비용 월 \$5,000+에서 검토한다.

1. Kubernetes에 Milvus 클러스터를 구성한다. (1-2시간)
2. JSON 필드 매핑을 포함해 스키마를 설계한다. (30분)
3. Qdrant Scroll API로 메모리 사용량을 제한하며 읽는다.
4. 3,000-5,000개씩 넣는다. (10M당 ~20분)
5. 인덱스를 만들고 HNSW 파라미터와 결과를 검증한다. (1-3시간)

임계값과 소요 시간은 출처 미확인 추정이다. 두 경우 모두 이전하는 동안 들어오는 쓰기를 양쪽에 반영할 방법과 되돌릴 절차를 먼저 정한다.

## 참고 자료

### 공식 문서

- [pgvector GitHub](https://github.com/pgvector/pgvector)
- [PostgreSQL 18 Release Notes](https://www.postgresql.org/docs/18/release-18.html)
- [Qdrant Documentation](https://qdrant.tech/documentation/)
- [Milvus 2.6 Release](https://milvus.io/blog/milvus-26-preview-72-memory-reduction-without-compromising-recall-and-4x-faster-than-elasticsearch.md)

### 성능 벤치마크

- [Qdrant Benchmarks](https://qdrant.tech/benchmarks/)
- [TigerData: pgvector vs Qdrant](https://www.tigerdata.com/blog/pgvector-vs-qdrant)
- [Zilliz: Milvus vs Qdrant](https://zilliz.com/comparison/milvus-vs-qdrant)

### 관련 글

- [[2025-10-13-pgvector-PostgreSQL-Vector-Database-Extension|pgvector: PostgreSQL의 벡터 검색 익스텐션]]
- [[RAG+Groq]]: RAG 시스템 구축
