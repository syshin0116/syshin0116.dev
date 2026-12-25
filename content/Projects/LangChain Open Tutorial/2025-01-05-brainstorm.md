---
title: LangChain Open Tutorial - Week 2 브레인스토밍
date: 2025-01-05
tags:
- langchain
- open-tutorial
- brainstorming
- planning
- tutorial-development
- collaboration
draft: false
enableToc: true
description: "LangChain Open Tutorial Week 2 신규 튜토리얼 주제로 GraphRAG와 단기, 장기 메모리를 검토하고 제출한 제안서 초안을 기록한다."
summary: "LangChain Open Tutorial Week 2에 신규 튜토리얼 개발자 1팀에서 주제를 고른 기록이다. Neo4j를 활용한 GraphRAG의 데이터셋 후보를 살펴봤고, 단기 메모리와 장기 메모리를 나눠 관리하는 튜토리얼을 제안했다. 제출한 제안과 문의, 목차와 Overview 초안을 담았다."
published: 2025-01-05
modified: 2026-12-26
---
LangChain Open Tutorial Week 2에 신규 튜토리얼 개발자 1팀에서 주제를 고르며 남긴 기록이다. Neo4j를 활용한 GraphRAG와 LangGraph 메모리 관리를 후보로 놓고, 단기 메모리와 장기 메모리를 나눠 관리하는 튜토리얼을 제안했다. 이 주제로 작성한 튜토리얼은 [[2025-02-01-conversation-memory|대화 메모리 관리 시스템]]에 있다.

제출 항목은 다음과 같았다.

- 기능명: 기능의 제목 또는 이름
- 기능 설명: 목적과 핵심 내용 2~3줄 요약
- 필요 데이터: 기능 구현에 필요한 데이터 형식이나 예시. 모든 활용 데이터는 영어로 작성한다.

## 후보 1: Neo4j를 활용한 GraphRAG

데이터셋 후보는 Harry Potter, Movies, 맛집이었다.

- [LangChain: Neo4j](https://python.langchain.com/docs/integrations/graphs/neo4j_cypher/)
- [Neo4j: Turn a Harry Potter Book into a Knowledge Graph](https://neo4j.com/developer-blog/turn-a-harry-potter-book-into-a-knowledge-graph/)
- [Neo4j: Example Datasets](https://neo4j.com/docs/getting-started/appendix/example-data/)

## 후보 2: 단기 메모리와 장기 메모리

### 제출한 제안

- 기능명: Short-term, Long-term Memory
- 기능 설명: Short-term Memory와 Long-term Memory로 메모리를 나눠서 관리하는 기능
- 필요 데이터
    - 대화 이력(메시지 리스트)
    - 사용자/세션 메타데이터(사용자 ID, 스레드 ID, 네임스페이스 등)

LangGraph 챕터가 이미 있어 이 주제를 어디에 넣을지 애매했다. 제안과 함께 다음과 같이 문의했다.

> 제가 알기로 LangGraph 챕터가 이미 있어서, 새로 제안하는 아이디어가 어디에 들어가야 할지 애매한 부분이 있다고 생각합니다.
>
> 제가 생각하는 아이디어는 short-term과 long-term 메모리 기능인데, 이 기능을 LangGraph로 구현하다 보니 자연스럽게 LangGraph 챕터 아래로 포함시키는 게 맞는지 고민됩니다.
>
> 이런 주제여도 괜찮은지, 아니면 따로 새로운 섹션으로 구성하는 것이 더 적절할지 검토 부탁드립니다.

### 기능 세부 사항

1. Short-term Memory
    - 대화 이력을 관리하기 위해 메시지 리스트를 LangGraph 상태로 저장
    - 불필요한 오래된 메시지를 제거하거나 대화 요약 생성 가능
2. Long-term Memory
    - 장기적으로 저장할 사실, 경험, 프로파일 데이터를 커스텀 네임스페이스에 저장
    - LangGraph Store로 메모리 검색 및 유사도 기반 조회

### 목차 초안

처음에는 LangGraph를 쓰는 방법과 쓰지 않는 방법을 나란히 비교하려고 했다.

```markdown
- [Overview](#overview)
    - [What is Memory?](#what-is-memory)
    - [Short-term vs Long-term Memory](#short-term-vs-long-term-memory)
- [Environment Setup](#environment-setup)
    - [Installing Dependencies](#installing-dependencies)
    - [Database Configuration](#database-configuration)
- [Short-term Memory](#short-term-memory)
    - [Using LangGraph](#using-langgraph)
        - [ConversationBufferMemory](#conversationbuffermemory)
        - [Checkpointer](#checkpointer)
    - [Without LangGraph](#without-langgraph)
        - [Manual Buffer Management](#manual-buffer-management)
- [Long-term Memory](#long-term-memory)
    - [Using LangGraph](#using-langgraph-long-term-memory)
        - [Summarizing Conversations](#summarizing-conversations)
        - [Storing Key Information](#storing-key-information)
    - [Without LangGraph](#without-langgraph-long-term-memory)
        - [Custom Summarization Logic](#custom-summarization-logic)
        - [Manual Key-Value Storage](#manual-key-value-storage)
- [Combining Short-term and Long-term Memory](#combining-short-term-and-long-term-memory)
    - [Using LangGraph](#combining-memory-with-langgraph)
    - [Without LangGraph](#combining-memory-without-langgraph)
- [Personalization Examples](#personalization-examples)
    - [Adapting to User Preferences](#adapting-to-user-preferences)
    - [Automating Repetitive Queries](#automating-repetitive-queries)
- [Tips and Best Practices](#tips-and-best-practices)
- [Complete Code Examples](#complete-code-examples)
```

### Overview 초안

튜토리얼은 영어로 작성하므로 초안도 영어로 썼다.

> In modern AI systems, **memory management** plays a critical role in creating personalized and efficient user experiences. Imagine interacting with an AI that remembers nothing about your previous conversations-it would be frustrating to repeat the same information every time! To address this, memory management systems are designed to handle and organize information effectively.
>
> This guide focuses on managing **Short-term** and **Long-term Memory** for conversational AI, specifically for building personalized chatbots. We will explore two implementation paths:
>
> 1. **Using LangGraph**: A structured and feature-rich framework for managing AI memory.
> 2. **Without LangGraph**: A more manual, flexible approach for situations where LangGraph is unavailable.
>
> Memory in AI refers to the ability to **store, retrieve, and use information** during interactions. In conversational systems, memory can enhance user experience by:
>
> - **Adapting to user preferences**
> - **Handling repetitive queries automatically**
> - **Providing continuity across sessions**

초안에서 구분한 두 메모리의 차이는 다음과 같다.

| 종류 | 범위 | 목적 | 예 |
|---|---|---|---|
| Short-term Memory | 대화 스레드 하나 | 최근 대화를 유지해 바로 앞의 맥락을 제공 | 대화의 마지막 메시지 몇 개 |
| Long-term Memory | 여러 스레드와 세션 | 중요한 정보나 요약을 저장해 대화가 바뀌어도 이어감 | 사용자 선호, 주요 사실, 대화 요약 |
