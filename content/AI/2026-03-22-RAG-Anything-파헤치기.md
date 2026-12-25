---
title: RAG-Anything 파헤치기 - 멀티모달 GraphRAG의 구조와 원리
date: 2026-03-22
tags:
  - rag
  - knowledge-graph
  - graphrag
  - lightrag
  - mineru
  - multimodal
  - pdf-parser
  - document-ai
  - llm
  - Embedding
draft: false
enableToc: true
description: RAG-Anything의 내부 구조를 문서 파싱, LightRAG 기반 지식 그래프 구축, 멀티모달 처리, 검색 순서로 분석하고 MinerU 2.7.6으로 학술 논문을 파싱한 결과를 정리한다.
summary: "RAG-Anything은 LightRAG(그래프 기반 RAG)에 이미지, 표, 수식 처리를 추가한 프레임워크다. MinerU로 PDF를 구조화하고 멀티모달 콘텐츠를 텍스트 설명으로 바꾼 뒤, LLM이 추출한 엔티티와 관계로 지식 그래프를 만든다. 검색은 벡터 유사도와 그래프 탐색을 결합하며, 답변할 때 원본 이미지를 VLM에 다시 전달한다. LLM 호출이 많아 표와 그림이 답의 근거가 되는 문서에 적합하다."
published: 2026-03-22
modified: 2026-12-25
---
## 들어가며

텍스트만 임베딩하는 RAG는 문서 속 그림, 표, 수식을 검색하지 못하고, 여러 문단에 흩어진 관계도 놓치기 쉽다. RAG-Anything은 이미지, 표, 수식을 VLM과 LLM으로 설명문으로 바꾼 뒤, 텍스트에서 뽑은 엔티티와 관계까지 하나의 지식 그래프로 합쳐 이 문제를 다룬다. 파싱은 [[MinerU - PDF Parser|MinerU]]에, 그래프 구축과 검색은 LightRAG에 맡기고 멀티모달 처리를 직접 구현한 프레임워크다.

이 글은 문서 파싱, 지식 그래프 구축, 검색, 캐싱의 순서로 내부 구조를 따라가고, 기본 파서인 MinerU 2.7.6으로 학술 논문 PDF를 파싱한 결과를 정리한다. 엔티티 추출부터 답변까지 LLM을 여러 번 호출하므로, 그림과 표가 답의 근거가 되고 인덱싱 비용을 감수할 수 있을 때 적합하다. 코드의 기본값은 글을 쓴 시점과 가까운 [RAG-Anything v1.2.10](https://github.com/HKUDS/RAG-Anything/tree/v1.2.10)과 [LightRAG v1.4.11](https://github.com/HKUDS/LightRAG/tree/v1.4.11)을 기준으로 적었다.

MinerU를 처음 써봤을 때 PDF 파싱 성능에 감탄했었다. 레이아웃 분석, 표 인식, 수식 변환까지 기존 PDF 로더들과는 차원이 달랐다. 하지만 PyMuPDF와 YOLO 의존성 때문에 AGPL-3.0 라이선스가 걸려 있어서 상용 서비스에는 아쉽게도 쓸 수 없었다. 그러던 중 MinerU를 기본 파서로 쓰는 RAG-Anything을 발견했다.

## MinerU 버전과 라이선스

글을 쓴 시점의 MinerU 최신 버전은 2026년 2월에 나온 2.7.6이다. 2.0에서 PyMuPDF를 pypdfium2로 교체했지만 YOLO 계열 모델(DocLayout-YOLO 등)이 남아 있어 2.7.6의 라이선스는 여전히 AGPL-3.0이다. AGPL-3.0은 수정하지 않고 실행만 하는 사용에는 조건을 붙이지 않지만, 수정한 버전을 네트워크 서비스로 제공하면 이용자에게 소스를 공개해야 한다. 상용 서비스에 넣으려면 이 조건을 먼저 검토해야 한다.

> [!info] 2026년 12월 기준
>
> MinerU는 [3.0.0](https://github.com/opendatalab/MinerU/releases/tag/mineru-3.0.0-released)(2026년 3월)에서 AGPL 모델인 `doclayoutyolo`와 `mfd_yolov8`을 제거했고, [3.1.0](https://github.com/opendatalab/MinerU/releases/tag/mineru-3.1.0-released)(2026년 4월)부터 Apache 2.0에 추가 조건을 붙인 [MinerU Open Source License](https://github.com/opendatalab/MinerU/blob/master/LICENSE.md)를 쓴다. 월간 활성 사용자 1억 명 또는 월 매출 2,000만 달러를 넘으면 별도 상용 라이선스가 필요하고, 온라인 서비스로 제공할 때는 MinerU 사용 사실을 표시해야 한다.
>
> RAG-Anything은 [MinerU 3.x만 지원](https://github.com/HKUDS/RAG-Anything#installation)한다(`mineru[core]>=3.4.1,<4`). CLI가 바뀐 4.x는 아직 쓸 수 없으므로 MinerU를 따로 업그레이드할 때 주의해야 한다.

1.x에서 2.x로 바뀐 내용과 2.7.6의 내부 모델은 [[2026-03-23-MinerU-2x-파이프라인-분석|MinerU 2.x 파이프라인 분석]]에서 다룬다.

## 전체 구조

파싱 결과는 텍스트와 멀티모달 콘텐츠로 갈라져 따로 처리된 뒤, 같은 지식 그래프에서 합쳐진다.

![텍스트 경로와 멀티모달 경로가 합쳐져 통합 지식 그래프가 되는 RAG-Anything 인덱싱 파이프라인](https://i.imgur.com/Dw0Czd6.png)

코드에서는 `RAGAnything` 클래스가 전체 과정을 조율하고, 청킹부터 검색까지는 LightRAG 인스턴스에 위임한다.

```
RAGAnything (메인 오케스트레이터)
├── ProcessorMixin    - 문서 처리 파이프라인
├── QueryMixin        - 쿼리/검색
├── BatchMixin        - 배치 처리
├── CallbackManager   - 이벤트 관측성
└── LightRAG          - 핵심 RAG 엔진 (위임)
    ├── 텍스트 청킹 + 임베딩
    ├── 엔티티/관계 추출 (LLM 기반)
    ├── 지식 그래프 구축/병합
    └── 하이브리드 검색 (벡터 + 그래프)
```

RAG-Anything이 LightRAG 위에 더하는 것은 멀티모달 파싱, VLM 기반 콘텐츠 분석, 멀티모달 엔티티를 지식 그래프(KG)에 연결하는 단계다. 저장소, 임베딩, 그래프, 쿼리 기능은 모두 LightRAG의 것을 쓴다.

## 문서 파싱

### 지원 파서

| 파서 | 특징 | 용도 |
|------|------|------|
| MineruParser (기본) | mineru CLI를 서브프로세스로 실행. 파싱 방식 선택(auto/ocr/txt) | 레이아웃 분석과 OCR이 모두 필요한 PDF |
| DoclingParser | IBM docling 기반 | 복잡한 문서 구조 |
| PaddleOCRParser | PaddleOCR 기반 경량 파서 | 가벼운 처리가 필요할 때 |

다른 파서는 `Parser`를 상속해 `register_parser()`로 등록한다. 등록한 이름을 `RAGAnythingConfig(parser=...)`에 넘기면 된다.

```python
from raganything.parser import Parser, register_parser

class MyParser(Parser):
    def check_installation(self) -> bool:
        return True

    def parse_document(self, file_path, output_dir="./output", method="auto", **kwargs):
        # 커스텀 파싱 로직
        ...

register_parser("my_parser", MyParser)
```

### 파싱 결과

어떤 파서를 쓰든 결과는 `type`으로 구분된 항목의 리스트다. 이후 단계는 모두 이 구조를 입력으로 받는다.

```python
[
    {"type": "text", "text": "Introduction...", "page_idx": 0, "text_level": 1},
    {"type": "image", "img_path": "./output/fig1.png", "image_caption": [...], "page_idx": 1},
    {"type": "table", "table_body": "<html>...</html>", "table_caption": [...], "page_idx": 2},
    {"type": "equation", "text": "E = mc^2", "page_idx": 3},
]
```

### 파싱 캐시

파일 경로, 수정 시간, 파싱 설정을 합쳐 MD5 해시로 캐시 키를 만든다. 셋 중 하나도 바뀌지 않았으면 다시 파싱하지 않는다. 아래는 핵심만 옮긴 의사코드다.

```python
cache_key = MD5(json.dumps({
    "file_path": str(absolute_path),
    "mtime": file_mtime,
    "parser": parser_name,
    "parse_method": method,
}))
```

## 텍스트와 멀티모달 처리

파싱 결과는 `separate_content()`에서 텍스트와 멀티모달(이미지, 표, 수식)로 나뉜다. 텍스트는 LightRAG에 그대로 들어가 1200토큰 단위(100토큰 오버랩)로 청킹되고, 임베딩과 엔티티/관계 추출을 거친다.

### 타입별 프로세서

멀티모달 항목은 타입마다 정해진 프로세서가 설명문으로 바꾼다.

| 프로세서 | 대상 | 분석 방식 |
|----------|------|-----------|
| ImageModalProcessor | 이미지 | Vision 모델로 이미지와 주변 텍스트를 함께 분석 |
| TableModalProcessor | 표 | LLM으로 표 구조, 데이터 패턴, 추세 분석 |
| EquationModalProcessor | 수식 | LLM으로 수식 해석과 설명 생성 |
| GenericModalProcessor | 기타 | 위에 해당하지 않는 타입의 폴백 |

각 프로세서에는 `ContextExtractor`가 뽑은 주변 텍스트가 함께 전달된다. 페이지 모드는 현재 페이지와 앞뒤 페이지의 텍스트를, 청크 모드는 인접 청크를 쓰며 기본 상한은 2000토큰이다. 그림 하나만 봐서는 알 수 없는 용어나 실험 조건을 모델이 참고하게 하려는 장치다.

### 지식 그래프에 합치는 순서

설명문을 만든 뒤에는 다음 순서로 그래프에 합친다.

1. VLM/LLM으로 각 멀티모달 항목의 설명을 동시에 생성한다.
2. 타입별 템플릿을 적용해 청크로 만든다. 이미지는 `Image Content Analysis`, 표는 `Table Content Analysis`, 수식은 `Equation Content Analysis`로 시작한다.
3. LightRAG 청크 형식으로 저장소에 저장한다.
4. `extract_entities()`로 설명문에서 엔티티와 관계를 추출한다.
5. 추출한 엔티티를 부모 멀티모달 엔티티에 `belongs_to` 관계로 연결한다.
6. `merge_nodes_and_edges()`로 기존 KG에 병합한다.
7. `doc_status`를 갱신한다.

5단계가 멀티모달 처리에만 있는 단계다. 이 관계 덕분에 표에서 나온 "GDP Growth Rate" 같은 엔티티를 찾으면 그래프를 따라 원래 표까지 갈 수 있다.

## LightRAG의 지식 그래프 구축

LightRAG는 홍콩대(HKU)에서 개발한 그래프 기반 RAG 엔진으로, [[Knowledge Graphs for RAG|지식 그래프를 활용한 RAG]]를 구현한 예다. 텍스트에서 엔티티와 관계를 뽑아 그래프를 만들고, 쿼리할 때 벡터 검색과 그래프 탐색을 함께 쓴다.

### LLM 프롬프트로 엔티티와 관계 추출

NER 모델이나 규칙은 쓰지 않는다. LLM에게 "Knowledge Graph Specialist" 역할을 주고 정해진 형식으로 추출을 요청한다.

```
---Role---
You are a Knowledge Graph Specialist responsible for extracting
entities and relationships from the input text.
```

엔티티와 관계는 한 번의 LLM 호출로 함께 추출한다.

```
# 엔티티 출력 포맷
entity<|#|>entity_name<|#|>entity_type<|#|>entity_description

# 관계 출력 포맷
relation<|#|>source_entity<|#|>target_entity<|#|>relationship_keywords<|#|>relationship_description
```

예를 들어 다음 텍스트를 넣으면

```
Stock markets faced a sharp downturn today as tech giants saw
significant declines, with the global tech index dropping by 3.4%...
Nexon Technologies saw its stock plummet by 7.8%...
```

LLM은 이렇게 출력한다.

```
entity<|#|>Global Tech Index<|#|>category<|#|>The Global Tech Index tracks the performance of major technology stocks and experienced a 3.4% decline today.
entity<|#|>Nexon Technologies<|#|>organization<|#|>Nexon Technologies is a tech company that saw its stock decline by 7.8% after disappointing earnings.
relation<|#|>Nexon Technologies<|#|>Global Tech Index<|#|>company impact, index movement<|#|>Nexon Technologies' stock decline contributed to the overall drop in the Global Tech Index.
<|COMPLETE|>
```

관계 추출에는 다음 규칙이 적용된다.

| 규칙 | 설명 |
|------|------|
| N-ary 분해 | 3자 이상 관계는 이진 관계로 분해 (Alice-Bob-Carol → Alice-Bob, Alice-Carol, Bob-Carol) |
| 무방향 | 모든 관계는 무방향(undirected). src와 tgt를 바꿔도 같은 관계 |
| 키워드 포함 | 관계에 고수준 키워드 포함 (예: "market performance, investor sentiment") |
| 자기 참조 금지 | source == target인 관계는 건너뜀 |

### 누락분 재추출(gleaning)

첫 추출이 끝나면 LLM에게 놓친 항목을 다시 찾게 한다.

```
Based on the last extraction task, identify and extract any
**missed or incorrectly formatted** entities and relationships...
```

새로 발견한 엔티티와 관계는 합치고, 기존 항목보다 설명이 길면 교체한다. 반복 횟수는 `entity_extract_max_gleaning`으로 정하며 기본값은 1이다. 횟수를 늘리면 청크마다 LLM 호출이 추가된다.

### 같은 엔티티와 관계의 병합

같은 이름의 엔티티가 여러 청크에서 나오면 기존 KG의 설명까지 모아 중복을 제거하고, `entity_type`은 가장 많이 나온 것을 고른다. 설명이 많으면 토큰 제한에 맞게 나눠 LLM으로 요약하고, 요약이 여전히 길면 같은 과정을 재귀적으로 반복하는 Map-Reduce 방식을 쓴다.

관계도 같은 (src, tgt) 쌍끼리 합친다. 이때 키워드는 중복을 제거해 모으고 가중치는 더하므로, 여러 번 언급된 관계일수록 weight가 커진다. 결과로 저장되는 노드와 엣지는 다음과 같다.

```python
# 노드 (엔티티)
{
    "entity_name": "GDP Growth Rate",
    "entity_type": "concept",
    "description": "GDP Growth Rate is an economic indicator...",
    "source_id": "chunk-abc123",
    "file_path": "economic_report.pdf",
}

# 엣지 (관계)
{
    "src_id": "GDP Growth Rate",
    "tgt_id": "Table1",
    "description": "Entity GDP Growth Rate belongs to Table1",
    "keywords": "belongs_to,part_of,contained_in",
    "weight": 10.0,
    "source_id": "chunk-abc123",
}
```

### 벡터 DB와 그래프 DB 이중 저장

엔티티는 그래프 DB의 노드이면서 벡터 DB의 임베딩으로도 저장되고, 관계도 마찬가지다. 벡터 유사도로 시작점을 찾고 그래프로 이웃을 넓히는 검색이 이 이중 저장 덕분에 가능하다.

| 스토리지 | 타입 | 용도 |
|----------|------|------|
| `chunk_entity_relation_graph` | Graph DB | 엔티티-관계 그래프 (노드 + 엣지) |
| `entities_vdb` | Vector DB | 엔티티 임베딩 (의미 검색용) |
| `relationships_vdb` | Vector DB | 관계 임베딩 (의미 검색용) |
| `chunks_vdb` | Vector DB | 텍스트 청크 임베딩 |
| `text_chunks` | KV 저장소 | 청크 원문 텍스트 |
| `full_entities` / `full_relations` | KV 저장소 | 엔티티/관계 전체 메타데이터 |
| `llm_response_cache` | KV 저장소 | LLM 응답 캐시 |
| `doc_status` | KV 저장소 | 문서 처리 상태 추적 |

## 저장소 백엔드

별도 설정이 없으면 모든 저장소가 로컬 파일로 동작하므로 외부 서비스 없이 시험해 볼 수 있다.

```python
# LightRAG 기본값 (외부 서비스 불필요)
working_dir = "./rag_storage"
vector_storage = "NanoVectorDBStorage"      # 파일 기반 벡터 DB
graph_storage = "NetworkXStorage"           # 파일 기반 그래프
kv_storage = "JsonKVStorage"                # JSON 파일 기반 KV
doc_status_storage = "JsonDocStatusStorage"  # JSON 파일 기반
```

운영 환경에서는 저장소마다 백엔드를 바꿀 수 있다.

| 백엔드 | 벡터 | 그래프 | KV | 연결 설정 |
|--------|------|--------|----|-----------|
| 로컬 파일 | NanoVectorDB (기본), FAISS | NetworkX (기본) | JsonKVStorage (기본) | 불필요 |
| PostgreSQL | pgvector | AGE 확장 | 지원 | `POSTGRES_*` |
| MongoDB | 지원 | 지원 | 지원 | `MONGO_URI` |
| Qdrant | 지원 | - | - | `QDRANT_URL` |
| Milvus | 지원 | - | - | `MILVUS_URI` |
| Neo4j | - | 지원 | - | `NEO4J_URI`, `NEO4J_USERNAME`, `NEO4J_PASSWORD` |
| Memgraph | - | 지원 | - | `MEMGRAPH_URI` |
| Redis | - | - | 지원 | `REDIS_URI` |

PostgreSQL과 MongoDB는 세 종류를 모두 맡을 수 있어 운영할 서비스 수를 줄이기 좋다. Chroma는 [구현 목록](https://github.com/HKUDS/LightRAG/blob/v1.4.11/lightrag/kg/__init__.py)에서 주석 처리되어 있다.

```python
rag = LightRAG(
    working_dir="./rag_storage",
    vector_storage="QdrantVectorDBStorage",
    graph_storage="Neo4JStorage",
    kv_storage="RedisKVStorage",
    vector_db_storage_cls_kwargs={
        "cosine_better_than_threshold": 0.3
    }
)
```

RAG-Anything에서는 같은 인자를 `lightrag_kwargs`로 넘긴다. LightRAG를 API 서버로 띄울 때는 [환경변수](https://github.com/HKUDS/LightRAG/blob/v1.4.11/env.example)로도 지정할 수 있다.

```bash
LIGHTRAG_VECTOR_STORAGE=MilvusVectorDBStorage
MILVUS_URI=http://milvus:19530
LIGHTRAG_GRAPH_STORAGE=Neo4JStorage
NEO4J_URI=bolt://localhost:7687
NEO4J_USERNAME=neo4j
NEO4J_PASSWORD=password
```

## 쿼리와 검색

### 검색 모드

| 모드 | 검색 방식 |
|------|-----------|
| `local` | Entity VDB에서 low-level 키워드로 검색 |
| `global` | Relationship VDB에서 high-level 키워드로 검색 |
| `hybrid` | local + global 결합 |
| `naive` | Chunk VDB만 사용 (단순 벡터 유사도) |
| `mix` (기본) | hybrid + naive 결합 |
| `bypass` | 검색 없이 LLM 직접 호출 |

특정 대상의 속성을 묻는 질문은 `local`, 여러 대상에 걸친 주제나 관계를 묻는 질문은 `global`의 검색 대상과 맞는다.

### 쿼리 처리 흐름

그래프를 쓰는 모드에서는 답변 생성 전에 키워드 추출용 LLM 호출이 한 번 더 들어간다.

```mermaid
flowchart TB
    Q["사용자 쿼리"] --> K["LLM 키워드 추출"]
    K -->|"low-level"| E["엔티티 벡터 검색"]
    K -->|"high-level"| R["관계 벡터 검색"]
    E --> G["그래프에서 이웃 확장"]
    R --> G
    G --> T["토큰 한도 적용"]
    T --> A["LLM 답변 생성"]
```

토큰 한도 단계에서는 우선순위가 높은 항목부터 `max_entity_tokens`, `max_relation_tokens` 안에 담는다. 최종 컨텍스트에는 KG 데이터, 텍스트 청크, 레퍼런스가 함께 들어간다.

### 검색된 이미지의 원본을 VLM에 전달

이미지는 KG에 텍스트 설명으로 저장된다.

```
Image Content Analysis:
Image Path: ./output/figure1.png
Captions: [캡션들]
Visual Analysis: [VLM이 생성한 상세 설명]
```

인덱싱할 때는 이미지를 base64로 저장하지 않고 경로만 남긴다. 쿼리 시점에 파일을 읽어 VLM에 넘기는 late binding 방식이라 KG가 커지지 않는다. `aquery_vlm_enhanced`의 처리 순서는 다음과 같다.

1. `only_need_prompt=True`로 LightRAG를 호출해 이미지 설명이 포함된 컨텍스트만 받는다.
2. 정규식으로 컨텍스트에서 `Image Path:` 뒤의 경로를 찾는다.
3. 파일이 있는지, 심볼릭 링크가 아닌지, 허용된 디렉터리 안인지, 50MB 이하인지 검사한다.
4. 이미지를 base64로 인코딩하고 본문에 `[VLM_IMAGE_N]` 마커를 넣는다.
5. 텍스트와 이미지를 섞은 OpenAI 호환 메시지를 만들어 `vision_model_func`에 전달한다.

그래서 VLM은 인덱싱 때 만든 설명과 실제 이미지를 함께 보고 답한다. 검색은 여전히 텍스트 설명으로 하므로, 설명에 빠진 내용은 검색되지 않는다. 원본 파일을 옮기거나 지우면 이미지도 전달할 수 없다.

## 임베딩 모델

임베딩 함수는 사용자가 직접 넘긴다. 저장소의 예제는 다음 구성을 쓴다.

| 환경 | 모델 | 차원 |
|------|------|------|
| OpenAI | `text-embedding-3-large` | 3072 |
| LM Studio (로컬) | `nomic-embed-text-v1.5` | 768 |
| vLLM (로컬) | `BAAI/bge-m3` | 1024 |
| Ollama (로컬) | `bge-m3:latest` | 1024 |

예제 스크립트가 읽는 환경변수는 다음과 같다.

```bash
EMBEDDING_MODEL=text-embedding-3-large
EMBEDDING_DIM=3072
EMBEDDING_BINDING=openai  # openai, ollama, lmstudio, vllm, azure_openai
```

코드에서는 `EmbeddingFunc`로 감싼다.

```python
from lightrag.llm.openai import openai_embed
from lightrag.utils import EmbeddingFunc

embedding_func = EmbeddingFunc(
    embedding_dim=3072,
    max_token_size=8192,
    func=openai_embed.func  # .func으로 언래핑 필수 (이중 래핑 방지)
)
```

> [!warning]
>
> `openai_embed`는 이미 `EmbeddingFunc` 인스턴스다. `lambda texts: openai_embed(texts, ...)`처럼 한 번 더 감싸면 "Vector count mismatch" 에러가 발생하므로, `.func`으로 내부 함수만 꺼내 써야 한다.

## 캐싱

LLM 호출과 파싱이 비싼 만큼 단계마다 결과를 재사용한다.

| 캐시 레이어 | 키 | 용도 |
|-------------|-----|------|
| 파싱 캐시 | MD5(파일경로 + mtime + 설정) | 문서 재파싱 방지 |
| 청크 벡터 캐시 | chunks_vdb | 임베딩 재계산 방지 |
| LLM 응답 캐시 | llm_response_cache | 동일 LLM 호출 방지 |
| 쿼리 캐시 | hash(query + mode + ...) | 동일 쿼리 결과 재사용 |

파싱 캐시의 키에는 파일 내용 대신 수정 시간이 들어간다. 내용이 같아도 파일을 다시 내려받거나 다른 경로로 복사하면 새로 파싱한다.

## 주요 설정값

RAG-Anything 자체의 설정은 파서 선택, 멀티모달 처리 여부, 컨텍스트 범위처럼 문서 처리에 관한 것이다.

```bash
# 파싱
PARSER=mineru          # mineru, docling, paddleocr
PARSE_METHOD=auto      # auto, ocr, txt

# 멀티모달 처리
ENABLE_IMAGE_PROCESSING=true
ENABLE_TABLE_PROCESSING=true
ENABLE_EQUATION_PROCESSING=true

# 컨텍스트 추출
CONTEXT_WINDOW=1
CONTEXT_MODE=page      # page, chunk
MAX_CONTEXT_TOKENS=2000
```

추출과 검색 품질은 LightRAG 설정에서 정한다. 기본값은 v1.4.11의 [`constants.py`](https://github.com/HKUDS/LightRAG/blob/v1.4.11/lightrag/constants.py)와 [`lightrag.py`](https://github.com/HKUDS/LightRAG/blob/v1.4.11/lightrag/lightrag.py)를 따랐다.

| 파라미터 | 기본값 | 설명 |
|----------|--------|------|
| `chunk_token_size` | 1200 | 청크 크기 |
| `chunk_overlap_token_size` | 100 | 청크 오버랩 |
| `entity_extract_max_gleaning` | 1 | gleaning 반복 횟수 |
| `top_k` | 40 | 검색할 엔티티/관계 수 |
| `chunk_top_k` | 20 | 검색할 텍스트 청크 수 |
| `cosine_threshold` | 0.2 | 벡터 유사도 컷오프 |
| `force_llm_summary_on_merge` | 8 | N개 이상 설명이면 LLM 요약 강제 |
| `kg_chunk_pick_method` | VECTOR | 청크 선택 방식 (WEIGHT/VECTOR) |

## 실제 테스트: 학술 논문 PDF 파싱

파서가 놓친 내용은 그래프에도 들어가지 않는다. 그래서 RAG-Anything의 기본 파서인 MinerU 2.7.6으로 실제 학술 논문 PDF를 파싱해 보았다. 테스트 범위는 파싱까지이며, 그래프 구축과 답변 품질은 재지 않았다.

### 테스트 환경과 문서

| 항목 | 사양 |
|------|------|
| OS | macOS 26.3 |
| Chip | Apple M4 Pro |
| RAM | 48 GB |
| Python | 3.13.12 |
| MinerU | 2.7.6 (hybrid_auto 모드) |

- 논문: "Efficient Inverted Indexes for Approximate Retrieval over Learned Sparse Representations" (SIGIR '24)
- 분량: 11 pages, 844KB
- 특징: 2단 레이아웃, 7개 차트/다이어그램, 2개 표, 수식, 알고리즘 의사코드, 참고문헌

### 처리 시간과 추출 항목

외장 GPU가 없는 Apple M4 Pro에서 총 약 7분 22초, 페이지당 약 40초가 걸렸다. NVIDIA GPU가 있으면 훨씬 빠를 것으로 예상한다.

```
Total items: 232

Type distribution:
  text:          158
  header:         20
  code:           24  (알고리즘 의사코드)
  list:           10
  image:           7  (논문 Figure 1~7)
  table:           2  (Table 1, 2)
  equation:        3  (수식 3개)
  page_footnote:   7
  aside_text:      1
```

### 레이아웃 분석

MinerU는 감지한 영역을 색으로 표시한 PDF를 함께 만든다. 자주색은 본문, 연보라색은 제목, 노란색은 표, 연두색은 이미지, 회색은 본문에서 제외한 영역이다.

1페이지에서는 2단 레이아웃을 정확하게 인식했고 제목, 저자 정보, Abstract, 본문, 참고문헌 형식이 모두 구분됐다.

![레이아웃 감지 결과 - 1페이지](https://i.imgur.com/xXwUYaK.png)

차트와 본문이 섞인 4페이지에서는 차트(Figure 1, 2)와 캡션이 정확히 분리됐다. 차트가 한 컬럼만 차지하는 경우도 올바르게 처리한다.

![레이아웃 감지 결과 - 4페이지](https://i.imgur.com/Hq7aBSO.png)

8페이지에서는 상단의 대형 성능 비교 표(Table 1)가 정확히 인식됐고, 하단의 차트(Figure 4)와 소형 표(Table 2)도 따로 분리됐다.

![레이아웃 감지 결과 - 8페이지](https://i.imgur.com/Mt7T1CZ.png)

### 그림, 표, 수식 추출

Figure 7개, 표 이미지 2개, 수식 이미지 3개로 모두 12개 파일이 추출됐다. 논문의 Figure와 표는 빠짐없이 나왔고, 페이지 번호나 장식 요소 같은 불필요한 이미지는 없었다.

Figure 3(SEISMIC 아키텍처)은 색상, 점선, 텍스트 라벨까지 원본과 같게 추출됐다.

![추출된 아키텍처 Figure](https://i.imgur.com/AbYmRG5.jpeg)

Figure 1(L1 mass 차트)도 축 라벨, 범례, 곡선이 선명하다.

![추출된 Figure - L1 Mass](https://i.imgur.com/nadR5Vl.jpeg)

표는 이미지와 HTML로 동시에 추출된다. Table 1(4개 데이터셋 × 8개 정확도 수준)은 5,507자의 `<table>` HTML로 변환됐고 행/열 구조, 소수점, 괄호 안 speedup 값까지 남아 있다.

![추출된 테이블 - Latency](https://i.imgur.com/IH9cLaV.jpeg)

Table 2(인덱스 크기와 빌드 시간)는 399자의 HTML이 됐다.

![추출된 테이블 - Index Size](https://i.imgur.com/64BCyH6.jpeg)

수식은 이미지로 저장되고, 마크다운에는 LaTeX(`$S = \arg\max_{x \in X}^{(k)} \langle q, x \rangle$`)로도 들어간다.

![추출된 수식 1](https://i.imgur.com/6TOi3eb.jpeg)

![추출된 수식 2](https://i.imgur.com/kwZdKzC.jpeg)

![추출된 수식 3](https://i.imgur.com/l7w92ei.jpeg)

### 텍스트 품질과 아쉬운 점

2단 레이아웃을 좌→우 칼럼 순서로 정확히 읽었고, `[17, 18]`, `[6, 7, 19, 35, 37]` 같은 참조 번호도 보존됐다. `$L_1$`, `$k$` 같은 수학 기호는 LaTeX로 변환됐고, URL이 포함된 각주 7개도 본문과 분리됐다.

아쉬운 점도 있다.

- Table 1 캡션의 `μsec`가 `??sec`로 바뀌었다(유니코드 μ 문자 인식 실패).
- Algorithm 1, 2의 의사코드가 `code` 타입 24개 라인으로 추출되면서 if/for 같은 구조 정보가 평문이 됐다.

복잡한 레이아웃에서 표와 차트를 정확히 분리하고 HTML 구조까지 뽑는다는 점은 RAG 파이프라인에서 큰 장점이다. 다만 단위 기호처럼 작은 오류는 표 설명을 만드는 LLM에 그대로 전달되므로, 수치 단위가 중요한 문서는 파싱 결과를 표본으로 확인하는 편이 안전하다.

## 정리: 비용과 맞는 문서

RAG-Anything은 이미지, 표, 수식을 텍스트 설명으로 바꿔 지식 그래프에 넣고, 답변할 때만 원본 이미지를 다시 꺼낸다. 엔티티를 부모 표나 그림에 `belongs_to`로 연결하고, 여러 청크의 설명을 요약해 합치는 것까지 LLM이 맡는다.

LLM 호출은 청크마다의 추출과 gleaning, 멀티모달 항목마다의 설명 생성, 병합 요약, 쿼리의 키워드 추출에서 발생한다. 문서 수가 늘면 인덱싱 비용과 지연 시간이 함께 늘어난다. 논문이나 보고서처럼 표와 그림이 많고 여러 문단의 관계를 물어야 하는 문서에 적합하다. 텍스트가 대부분이고 질문이 단일 사실 확인에 가깝다면 단순 벡터 검색부터 비교해 보는 편이 낫다.

## 참고자료

- [RAG-Anything GitHub](https://github.com/HKUDS/RAG-Anything) - RAG-Anything 공식 저장소
- [LightRAG GitHub](https://github.com/HKUDS/LightRAG) - LightRAG 공식 저장소 (홍콩대 HKU-DS)
- [LightRAG 논문](https://arxiv.org/abs/2410.05779) - "LightRAG: Simple and Fast Retrieval-Augmented Generation"
- [MinerU GitHub](https://github.com/opendatalab/MinerU) - MinerU 공식 저장소 (OpenDataLab)
- [PDF-Extract-Kit](https://github.com/opendatalab/PDF-Extract-Kit) - MinerU의 핵심 PDF 추출 엔진
- [[MinerU - PDF Parser|MinerU - 고품질 PDF 변환 및 데이터 추출 도구]] - MinerU 1.x 리뷰
- [[RAG용 PDF Loader 비교]] - PDF 로더 비교 분석
