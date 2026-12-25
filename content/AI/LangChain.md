---
title: LangChain
date: 2024-02-02
tags:
- AI
- deep-learning
- langchain
- llm
- OpenAI
- llama2
- gemini-pro
- streamlit
draft: false
enableToc: true
description: "LangChain을 처음 배우며 정리한 노트. 기본 구성 요소, Astra DB를 쓴 PDF 질의응답, Llama 2 논문 요점, 블로그 생성 앱의 구현 순서를 담았다."
summary: "Krish Naik의 LangChain 입문 강의를 따라가며 정리한 2024년 2월의 학습 노트다. 프롬프트 템플릿과 모델, 출력 파서를 잇는 기본 구성, 벡터 검색을 이용한 PDF 질의응답, Llama 2 논문의 학습 설정, Llama 2와 Streamlit으로 만드는 블로그 생성 앱의 순서를 다룬다. 2026년 12월 기준으로 달라진 패키지 구성도 덧붙였다."
published: 2024-02-02
modified: 2026-12-26
---
LangChain은 LLM을 프롬프트, 외부 데이터, 도구와 연결해 애플리케이션을 만드는 프레임워크다. 공식 문서의 분량이 많아서, 처음부터 정독하는 대신 실습을 먼저 하고 문서를 체계적으로 읽기로 했다. 이 글은 Krish Naik의 [LangChain 입문 강의](https://www.youtube.com/watch?v=aWKrL4z5H6w)를 따라가며 정리한 학습 노트다.

> [!note] 2026년 12월 기준
> 글을 쓴 2024년 2월 이후 LangChain은 1.x로 올라가면서 패키지를 나눴다. `langchain`에는 `create_agent`를 중심으로 한 기능만 남았고, `LLMChain` 같은 예전 체인은 [`langchain-classic`](https://docs.langchain.com/oss/python/migrate/langchain-v1)으로 옮겨졌다. 2024년 강의의 코드를 따라 할 때는 `langchain-classic`을 설치하고 가져오는 경로를 바꾼다.

## 기본 구성: 프롬프트, 모델, 출력 파서

첫 실습은 OpenAI API를 연동하고 기본 애플리케이션을 만드는 것이다. 구성 요소는 세 가지이며, 앞 단계의 출력이 다음 단계의 입력이 된다.

```mermaid
flowchart TB
    I["사용자 입력"] --> P["PromptTemplate: 프롬프트 완성"]
    P --> M["LLM 또는 채팅 모델: 응답 생성"]
    M --> O["OutputParser: 문자열이나 JSON으로 변환"]
```

> [!note]
> `ipykernel`은 노트북으로 개발할 때만 필요하고 배포한 앱에는 필요하지 않아 `requirements.txt`에 넣지 않았다.

## PDF 질의응답: Astra DB와 벡터 검색

PDF 질의응답은 PDF를 나눠 임베딩으로 저장하고, 질문과 가까운 부분을 찾아 LLM에 넘기는 방식이다. 강의에서는 저장소로 Astra DB를 썼다.

- Apache Cassandra: 확장성과 가용성이 높은 오픈소스 NoSQL 데이터베이스
- Astra DB: DataStax가 제공하는 Cassandra 기반 관리형 데이터베이스. 벡터 검색을 지원한다
- 벡터 검색(Vector Search): 임베딩의 거리를 비교해 [질문과 비슷한 내용을 찾는](https://docs.datastax.com/en/astra-db-serverless/get-started/concepts.html) 방식

대화 기록까지 반영하는 검색은 [[LLM Chain Chatbot + RAG]]에, PDF에서 텍스트를 뽑는 도구의 차이는 [[RAG용 PDF Loader 비교]]에 정리했다. PostgreSQL을 이미 쓰고 있다면 [[2025-10-13-pgvector-PostgreSQL-Vector-Database-Extension|pgvector]]도 선택지다.

## Llama 2 논문 요점

블로그 생성 앱에서 쓰는 Llama 2의 구조와 학습 방법을 [논문](https://arxiv.org/pdf/2307.09288.pdf)에서 정리했다.

![Llama 2의 7B, 13B, 70B 모델 구성. 사전 학습 2조 토큰, 컨텍스트 길이 4096](https://i.imgur.com/S4Ysuim.png)

### Llama 1에서 바뀐 점

학습 데이터를 40% 늘리고 컨텍스트 길이를 2,048토큰에서 4,096토큰으로 늘렸다. 추론 확장성을 높이려고 GQA(Grouped-Query Attention)도 도입했다. 나머지 사전 학습 설정과 모델 아키텍처는 대부분 Llama 1을 따른다.

### 사전 학습 설정

모델은 표준 트랜스포머에 RMSNorm 사전 정규화와 SwiGLU 활성화 함수를 적용했다. 주요 하이퍼파라미터는 다음과 같다.

| 항목 | 값 |
|---|---|
| 옵티마이저 | AdamW |
| 학습률 스케줄 | 코사인, 2,000스텝 워밍업, 최대 학습률의 10%까지 감소 |
| 가중치 감소 | 0.1 |
| 그래디언트 클리핑 | 1.0 |

학습에는 Meta의 Research Super Cluster와 내부 프로덕션 클러스터를 썼고, 두 곳 모두 NVIDIA A100 GPU를 사용했다. 사전 학습의 탄소 배출량은 모두 539 tCO₂eq로 추정된다.

![모델 크기별 사전 학습 GPU 시간, 전력, 탄소 배출량. 합계 3,311,616 GPU 시간과 539 tCO₂eq](https://i.imgur.com/wquoJ3D.png)

### 미세 조정

대화용 모델인 Llama 2-Chat은 지도 미세 조정(SFT)으로 초기 버전을 만든 뒤, 사람의 선호 데이터로 학습한 보상 모델을 써서 RLHF(인간 피드백 기반 강화 학습)를 반복했다.

![사전 학습, 지도 미세 조정, RLHF로 이어지는 Llama 2-Chat의 학습 과정](https://i.imgur.com/WmosUsb.png)

SFT 데이터는 작업자가 프롬프트와 답변을 모두 작성했다. 아래는 유용성과 안전성 예시다.

![SFT 데이터 예시. 주기율표를 외우는 시와 욕설 요청을 거절하는 답변](https://i.imgur.com/uFChR4F.png)

## 블로그 생성 앱 구현 순서

Llama 2를 로컬에서 불러와 주제를 입력하면 블로그 글을 생성하는 앱이다.

1. Hugging Face에서 Llama 2 모델을 내려받는다.
2. 모델을 불러와 초기화한다.
3. 블로그 생성용 프롬프트 템플릿을 작성한다.
4. Streamlit으로 입력 화면을 만든다.
5. 사용자 입력을 템플릿에 넣어 글을 생성하고 화면에 보여준다.

Llama 2를 내려받으려면 [Hugging Face의 모델 페이지](https://huggingface.co/meta-llama/Llama-2-7b-chat-hf)에서 먼저 라이선스에 동의해야 한다.

## 이어서 읽을 글

- [[LLM Chain Chatbot + RAG]]: 대화 기록을 반영하는 문서 챗봇
- [[Agent 사용 RAG+Tavily]]: 검색 도구를 모델이 고르게 하는 방법
- [[RAG+Groq]]: 생성 모델을 Groq로 바꿔 응답을 빠르게 하는 방법
- [[LangGraph]]: 순환과 상태가 있는 워크플로
