---
title: Modular RAG - Short Term & Long Term Memory 구현
date: 2024-12-22
tags:
- modular-rag
- memory
- chatbot
- short-term-memory
- long-term-memory
- architecture
draft: false
enableToc: true
description: "챗봇의 최신 대화는 단기 기억으로, 중요한 정보는 장기 기억으로 나누는 메모리 설계와 Redis를 쓴 첫 구현 계획을 정리한다."
summary: "Modular RAG 챗봇이 대화를 기억하는 방식을 단기 기억과 장기 기억으로 나눴다. 단기 기억은 대화 스레드 하나의 최신 정보를, 장기 기억은 여러 스레드에서 공유할 중요 정보를 담는다. LangGraph의 메모리 개념과 심리학의 의미 기억을 정리하고, 단기 기억을 Redis로 먼저 구현하는 계획을 적었다."
published: 2024-12-22
modified: 2026-12-26
---
챗봇이 사람처럼 기억하게 하는 방법과 가장 도움이 되는 구현을 고민했다. 그 결과 각 채팅방의 최신 정보는 단기 기억(Short-term memory)으로, 중요한 정보는 장기 기억(Long-term memory)으로 나눠 구현하기로 했다.

## 단기 기억과 장기 기억

[LangGraph의 메모리 문서](https://langchain-ai.github.io/langgraph/concepts/memory/)는 기억을 유지하는 범위로 둘을 나눈다.

| | 단기 기억 | 장기 기억 |
|---|---|---|
| 범위 | 대화 스레드 하나 | 여러 대화 스레드 |
| 내용 | 대화 이력을 포함한 에이전트 상태 | 사용자나 조직의 정보 |
| 저장 단위 | 스레드별 checkpoint | namespace로 구분한 JSON 문서 |
| 관리 방법 | 길어지면 메시지를 줄이거나 요약 | 새 정보가 나오면 추가하거나 갱신 |

장기 기억을 채팅방 안에만 두면 다른 방에서 같은 사용자를 알아보지 못한다. 방마다 따로 기억할 정보와 사용자 단위로 공유할 정보는 namespace로 구분한다.

## 장기 기억에 저장할 내용

심리학에서 말하는 의미 기억(Semantic Memory)은 사실과 지식의 기억이다. 챗봇에서는 이름, 취향, 관계 같은 사용자 정보가 여기에 해당한다. 벡터 스토어에서 쓰는 의미 검색(Semantic Search)과 이름이 비슷하지만 다른 개념이다. 의미 기억은 저장할 내용의 종류이고, 의미 검색은 뜻이 비슷한 데이터를 찾는 방법이다.

![대화와 기존 프로필을 LLM에 넣어 나이와 친구 정보가 갱신된 새 프로필을 만드는 과정](https://i.imgur.com/56d6RXa.png)

그림은 사용자 정보를 프로필 하나로 관리하는 방식이다. 새 대화와 기존 프로필을 LLM에 함께 넣어 갱신한 프로필을 받는다. LangGraph 문서는 이 밖에 과거의 사건을 담는 일화 기억(Episodic Memory)과 작업 규칙을 담는 절차 기억(Procedural Memory)도 [구분한다](https://docs.langchain.com/oss/python/concepts/memory).

## 구현 계획

공부하면서 구현하는 상황이라 단기 기억을 Redis로 먼저 만들고 차차 발전시킬 생각이다.

> [!note] 2026년 12월 기준
> 글을 쓸 때 참고한 문서는 Redis checkpointer를 직접 만드는 방법을 설명했다. 지금은 [`langgraph-checkpoint-redis`](https://docs.langchain.com/oss/python/langgraph/add-memory) 패키지가 단기 기억용 `RedisSaver`와 장기 기억용 `RedisStore`를 제공한다. 처음 사용할 때 `setup()`을 호출해야 한다.

장기 기억을 도구로 저장하고 다시 불러오는 LangGraph 코드는 [[2025-02-01-conversation-memory|대화 메모리 관리 시스템 튜토리얼]]에 있다. 대화를 테이블로 저장하는 구조는 [[2024-11-17-Modular RAG - Chat History|Chat History 설계]]에서 다뤘다.

## 출처

- [LangGraph: Memory](https://langchain-ai.github.io/langgraph/concepts/memory/)
- [LangGraph: BaseStore.put](https://langchain-ai.github.io/langgraph/reference/store/#langgraph.store.base.BaseStore.put)
- [LangGraph: Persistence](https://langchain-ai.github.io/langgraph/concepts/persistence/#basic-usage)
- [How to add summary of the conversation history](https://langchain-ai.github.io/langgraph/how-tos/memory/add-summary-conversation-history/)
- [How to create a custom checkpointer using Redis](https://langchain-ai.github.io/langgraph/how-tos/persistence_redis/#how-to-create-a-custom-checkpointer-using-redis)
