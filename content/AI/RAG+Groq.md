---
title: RAG+Groq
date: 2024-04-29
tags:
- AI
- deep-learning
- langchain
- rag
- groq
draft: false
enableToc: true
description: "RAG의 생성 모델을 Groq API로 바꿔 응답 시간을 줄이는 구성과, LPU가 LLM 추론을 빠르게 하는 이유를 정리한다."
summary: "Groq는 LLM 추론용 칩인 LPU로 모델을 실행하는 API를 제공한다. RAG에서 생성 모델만 Groq로 바꾸면 답변 생성 시간이 줄지만 검색 품질은 달라지지 않는다. LPU의 특징과 적용 구성, 2026년 12월 기준의 모델과 서비스 상황을 정리한다."
published: 2024-04-29
modified: 2026-12-26
---
RAG의 응답 시간은 검색과 LLM의 답변 생성으로 나뉜다. 생성 모델을 Groq API로 바꾸면 이 가운데 생성 시간이 줄어든다. 검색 결과는 그대로이므로 답의 정확도는 문서 분할과 임베딩, 검색, 선택한 모델에 달려 있다. 이 글은 [Groq로 웹 문서 RAG를 만드는 영상](https://www.youtube.com/watch?v=p42BzKKAO74&t=20s)을 보고 구성을 정리한 것이다.

## 구성

![웹 문서를 불러와 임베딩하고 Astra DB에 저장한 뒤, 비슷한 내용을 찾아 프롬프트에 넣고 Groq로 답을 생성하는 구성](https://i.imgur.com/HDQW885.png)

문서 수집부터 검색까지는 일반적인 RAG와 같고, 마지막 추론만 Groq API가 맡는다.

1. 문서를 수집해 청크로 나눈다.
2. 임베딩을 만들어 벡터 저장소에 저장한다.
3. 질문과 관련된 문서를 검색한다.
4. 검색 결과와 질문을 프롬프트에 넣어 Groq API로 답을 생성한다.

[[LLM Chain Chatbot + RAG]]의 구현에서는 `llm`만 바꾸면 된다. 임베딩 모델은 따로 정한다.

```python
# pip install langchain-groq, 환경 변수 GROQ_API_KEY 설정
from langchain_groq import ChatGroq

llm = ChatGroq(model="openai/gpt-oss-120b", temperature=0)
```

코드의 모델은 2026년 12월 기준이다. 2024년에 쓰던 `llama3-70b-8192`와 `mixtral-8x7b-32768`은 [2025년에 종료됐다](https://console.groq.com/docs/deprecations). 모델이 자주 바뀌므로 이름을 설정값으로 빼 두고 [모델 목록](https://console.groq.com/docs/models)을 확인한다.

## LPU가 빠른 이유

LPU(Language Processing Unit)는 Groq가 LLM 추론용으로 설계한 칩이다. LLM은 토큰을 하나씩 차례로 만들고, 토큰마다 모델 가중치를 메모리에서 읽는다. 그래서 메모리에서 데이터를 가져오는 속도가 생성 속도를 크게 좌우한다. [Groq의 설명](https://groq.com/blog/the-groq-lpu-explained)에 따르면 LPU는 두 가지로 이 시간을 줄인다.

- 가중치를 칩 안의 SRAM에 둔다. Groq는 SRAM 대역폭을 초당 80TB 이상, GPU의 외부 메모리(HBM)를 초당 약 8TB로 비교한다.
- 컴파일러가 연산과 데이터 이동 순서를 실행 전에 모두 정한다. 실행 중에 자원을 기다리는 시간이 생기지 않는다.

수치는 제조사가 공개한 값이다. 비용과 동시 처리량은 요금제와 [요청 한도](https://console.groq.com/docs/rate-limits)에 따라 달라지므로, 도입하기 전에 자기 질문과 문서 길이로 직접 재는 편이 정확하다.

## 맞는 경우

음성 대화나 실시간 상담처럼 답이 바로 나와야 하는 서비스, 한 질문에 LLM을 여러 번 부르는 [[Agent 사용 RAG+Tavily|Agent RAG]]에서 효과가 크다. 검색이 느리거나 검색 결과가 틀린 상황에서는 생성 모델을 바꿔도 나아지지 않는다. Groq가 제공하는 모델만 쓸 수 있다는 점도 확인해야 한다. LangChain의 기본 구성은 [[LangChain]]에 정리했다.

> [!note] 2026년 12월 기준
> Groq는 2025년 12월 NVIDIA와 추론 기술의 [비독점 라이선스 계약](https://groq.com/newsroom/groq-and-nvidia-enter-non-exclusive-inference-technology-licensing-agreement-to-accelerate-ai-inference-at-global-scale)을 맺었고, 창업자 Jonathan Ross를 비롯한 일부 인력이 NVIDIA로 옮겼다. GroqCloud는 계속 운영된다고 발표했다.
