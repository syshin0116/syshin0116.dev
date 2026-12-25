---
title: Modular RAG 아키텍처 설계
date: 2024-10-20
tags:
- modular-rag
- rag
- architecture
- modularity
- llm
- advanced-rag
draft: false
enableToc: true
description: "RAG를 모듈 단위로 나눠 조합하는 Modular RAG 프로젝트의 기술 스택과 디렉토리 구조, 모듈별 역할을 정리한다."
summary: "재사용할 수 있는 RAG 모듈을 쌓기 위해 Modular RAG 방식을 적용한 프로젝트의 초기 설계다. 검색, 벡터 스토어, 파서, LLM 호출을 서비스 모듈로 나누고 LangGraph의 노드로 감싸 워크플로를 조합한다. 계획한 디렉토리 구조와 글을 쓴 시점의 실제 구조를 함께 담았다."
published: 2024-10-20
modified: 2026-12-26
---
Modular RAG는 RAG 시스템을 LEGO 블록처럼 모듈 단위로 나누고, 애플리케이션 요구 사항에 맞게 모듈을 조합하고 최적화하는 방식이다. 시스템의 유연성과 확장성을 높일 수 있어서, 재사용 가능한 나만의 RAG 자산을 쌓기 위해 이 방식을 적용하기로 했다. 이 글은 그 프로젝트의 기술 스택과 디렉토리 구조를 정리한다.

## Modular RAG를 고른 배경

[Modular RAG 논문](https://arxiv.org/html/2407.21059v1)은 RAG를 세 단계로 구분한다.

- Naive RAG: 색인, 검색, 생성을 차례로 한 번씩 실행한다.
- Advanced RAG: 검색 앞뒤에 질의 재작성, 재순위화 같은 처리를 더한다.
- Modular RAG: 각 단계를 모듈로 나누고, 질문에 따라 경로를 고르거나 검색을 반복하도록 흐름을 제어한다.

![Naive RAG, Advanced RAG, Modular RAG의 모듈 구성 비교](https://i.imgur.com/HUHBVIJ.png)

논문은 여러 문서와 기간을 비교해야 하는 질문으로 세 방식의 차이를 보여준다. 아래 그림에서 Naive RAG는 다른 연도의 같은 장을 가져와 답하지 못하고, Advanced RAG는 매출만 비교한다.

![Nvidia와 Apple의 3년 재무 성과를 비교하는 질문에 Naive RAG와 Advanced RAG가 답하는 과정](https://i.imgur.com/Vh7vEHw.png)

Modular RAG는 질문을 나누고, 데이터에 맞는 검색 방법을 고르고, 결과가 부족하면 다시 검색한다.

![같은 질문을 Modular RAG가 질문 분해, 하이브리드 검색, 재검색 판단을 거쳐 답하는 과정](https://i.imgur.com/kqjz87X.png)

## 기술 스택

- FastAPI: API 서버. 비동기 처리를 지원한다.
- Docker: 서비스를 컨테이너로 나눠 관리한다. DB와 Redis도 나중에 Docker Compose로 관리할 예정이다.
- Poetry: 의존성과 패키지를 관리한다.
- LangGraph: 노드와 엣지로 워크플로를 구성하고 모듈을 조합한다.
- LLM: GPT, Llama 등 여러 모델을 상황에 맞게 바꿔 쓴다.
- Chroma, Faiss, Milvus: 벡터 스토어. 필요에 따라 골라 쓴다.

## 계획한 구조

기능 코드는 `app/services/`에 모듈로 두고, `langgraph/`에서 이 모듈을 노드로 감싸 연결한다.

```

modular-rag/
│
├── app/                       # FastAPI 애플리케이션 코드
│   ├── main.py                # FastAPI 메인 엔트리 포인트
│   ├── routers/               # API 경로 관리
│   │   └── core.py            # 핵심 API 라우팅
│   ├── services/              # 서비스 모듈
│   │   ├── retrievals/        # retrieval 관련 로직
│   │   │   ├── pre_retrieval.py
│   │   │   ├── retrieval.py
│   │   │   ├── post_retrieval.py
│   │   ├── vectorstores/     # 벡터 스토어 관련
│   │   │   ├── chroma_store.py
│   │   │   ├── faiss_store.py
│   │   │   └── milvus_store.py
│   │   ├── preprocessing/     # 전처리 관련 로직
│   │   ├── web_search.py      # 웹 검색 관련
│   │   ├── llm_handler.py     # 다양한 LLM 관리 (GPT, Llama 등)
│   │   ├── prompt_manager.py  # 프롬프트 관리
│   │   ├── parsers/           # 파일 파서 모듈
│   │   │   ├── llama_parser.py
│   │   │   ├── web_parser.py
│   │   │   └── generic_parser.py
│
├── docker/                    # Docker 설정 파일
│   ├── fastapi/               # FastAPI 관련 Docker 설정
│   │   ├── Dockerfile
│   ├── nginx/                 # Nginx 관련 설정
│   │   ├── Dockerfile
│   │   ├── nginx.conf
│
├── compose.yaml          # Docker Compose 설정 파일 (루트 디렉토리에 위치)
│
├── langgraph/                 # LangGraph 관련 로직 폴더
│   ├── node_definitions.py    # 노드 정의 (LLM, 리트리버, 벡터 스토어 등)
│   ├── langgraph_handler.py   # LangGraph 구성 및 핸들러 (node_definitions 활용)
│
├── config/                    # 설정 파일
│   └── settings.py            # LLM, 리트리버, 파서 등 환경설정
│
├── tests/                     # 테스트 관련 폴더
│   ├── __init__.py            # 테스트 폴더 초기화
│
├── poetry.lock                # Poetry 잠금 파일
├── pyproject.toml             # Poetry 의존성 및 프로젝트 설정 파일
└── README.md                  # 프로젝트 설명
```

### 서비스 모듈

| 모듈 | 역할 |
|---|---|
| `services/retrievals` | `pre_retrieval`(검색 전 처리), `retrieval`(검색), `post_retrieval`(검색 후 처리)로 단계를 나눌 예정 |
| `services/vectorstores` | Chroma, Faiss, Milvus 등을 바꿔 쓸 수 있게 구성할 예정 |
| `services/preprocessing` | 파싱한 데이터를 벡터 스토어에 넣기 전에 정리하고 변환 |
| `services/web_search` | 여러 웹 검색 소스 처리 |
| `services/prompt_manager` | 프롬프트 저장과 관리 |
| `services/parsers` | LlamaParse와 파일 확장자별 파서 |
| `services/llm_handler` | 공개, 비공개 LLM 호출 함수 관리 |

### LangGraph 모듈

`node_definitions`는 LLM, 리트리버, 벡터 스토어 같은 기능을 각각 노드로 정의한다. 노드는 독립적으로 동작하므로 여러 워크플로에서 다시 쓸 수 있다.

`langgraph_handler`는 정의된 노드를 불러와 엣지로 연결하고 워크플로를 만든다. 사용자 요구에 따라 노드를 동적으로 고르거나 연결할 수 있게 한다. 노드와 조건부 엣지의 동작은 [[LangGraph]]에 정리했다.

## 글을 쓴 시점의 구현 상태

```
15 directories, 15 files
❯ tree -L 5
.
├── README.md
├── compose.yaml
├── docker
│   ├── Dockerfile.fastapi
│   ├── Dockerfile.nginx
│   └── nginx.conf
├── fastapi
│   └── app
│       ├── configs
│       │   ├── mysql.py
│       │   ├── redis.py
│       │   └── settings.py
│       ├── db
│       │   ├── crud
│       │   ├── models
│       │   │   ├── base.py
│       │   │   └── user.py
│       │   ├── schemas
│       │   │   └── user.py
│       │   └── session.py
│       ├── main.py
│       ├── routers
│       │   └── user.py
│       ├── services
│       │   └── langgraph
│       ├── static
│       │   ├── img
│       │   └── sample.css
│       └── templates
│           └── login.html
├── poetry.lock
└── pyproject.toml
```

로그인 화면과 사용자 모델, MySQL과 Redis 설정까지 만든 상태다. RAG 모듈은 아직 없고 `services/langgraph`에도 파일이 없다. 계획과 달리 FastAPI 앱은 `app/`이 아닌 `fastapi/app/`에 있고, LangGraph 디렉토리는 `services/` 아래에 있다.

이후 설계는 다음 글로 이어진다.

- [[2024-11-17-Modular RAG - Chat History|Chat History 설계]]
- [[2024-11-25-Modular RAG - RDBMS vs NoSQL|RDBMS와 NoSQL 선택]]
- [[2024-12-22-Modular RAG - Short Term, Long Term Memory|단기 기억과 장기 기억]]
