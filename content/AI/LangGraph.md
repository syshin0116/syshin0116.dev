---
title: LangGraph
date: 2024-03-06
tags:
- AI
- deep-learning
- langchain
- langgraph
- agent
- llm
draft: false
enableToc: true
description: "순환과 상태를 가진 에이전트를 그래프로 만드는 LangGraph의 기본 개념을 정리하고, 라우터로 연결한 다중 에이전트 예제를 구현한다."
summary: "LangGraph는 노드와 엣지로 LLM 애플리케이션의 흐름을 만드는 라이브러리로, 이전 단계로 돌아가는 순환과 노드가 공유하는 상태를 지원한다. 역할을 나눈 에이전트를 라우터로 연결하는 다중 에이전트 구조와 실행 가능한 최소 예제를 정리하고, 2026년 12월 기준으로 달라진 점을 덧붙였다."
published: 2024-03-06
modified: 2026-12-26
---
LLM 에이전트는 다음 행동을 정하고, 실행하고, 결과를 보고 다시 정하는 과정을 반복한다. 한 방향으로 흐르는 체인으로는 이 반복을 표현하기 어렵다. LangGraph는 흐름을 그래프로 만들어 이전 단계로 돌아가는 순환과, 노드가 함께 읽고 쓰는 상태를 지원하는 라이브러리다. 이 글은 기본 개념과 다중 에이전트를 연결하는 방법을 정리한다.

## 기본 개념

글을 쓴 2024년 3월, LangChain 공식 홈페이지는 LangGraph를 다음과 같이 정의했다.

> LangGraph는 LLM을 활용한 상태 유지형 다중 에이전트 애플리케이션을 구축하기 위한 라이브러리로, LangChain 위에 구축되었다. LangChain Expression Language를 확장하여 여러 체인(또는 액터)을 순환적인 방식으로 여러 계산 단계에 걸쳐 조정할 수 있는 기능을 제공한다. Pregel과 Apache Beam에서 영감을 받았으며, 현재 인터페이스는 NetworkX에서 영감을 받았다.

- 상태(State): 모든 노드가 공유하는 데이터. 필드마다 새 값을 덮어쓸지, 기존 값에 더할지 정한다.
- 노드(Node): 상태를 받아 바꿀 부분을 돌려주는 함수. LLM 호출이나 도구 실행을 넣는다.
- 엣지(Edge): 다음에 실행할 노드. 항상 같은 곳으로 가는 엣지와, 상태를 보고 갈 곳을 고르는 조건부 엣지가 있다.

순환이 없는 DAG(Directed Acyclic Graph)로 충분하면 LangChain Expression Language를 바로 쓰는 편이 권장됐다. 정해진 순서로 한 번씩만 실행하는 RAG 체인이 여기에 해당한다.

> [!note] 2026년 12월 기준
> 현재 문서는 LangGraph를 [오래 실행되고 상태가 있는 에이전트를 위한 저수준 오케스트레이션 프레임워크이자 런타임](https://docs.langchain.com/oss/python/langgraph/overview)으로 소개하며, LangChain 없이도 쓸 수 있다고 설명한다. 도구를 반복 호출하는 일반적인 에이전트는 LangChain의 `create_agent`로 만들고, 흐름을 직접 제어해야 할 때 LangGraph로 그래프를 짠다.

## 다중 에이전트 협업

작업이나 도메인마다 전문 에이전트를 두고, 작업을 맞는 에이전트에게 넘기는 분할 정복(divide-and-conquer) 방식이다. 예를 들어 검색, 차트 생성, 코드 작성을 각각 다른 에이전트가 맡는다.

![사용자 요청을 Researcher가 받고, Router가 상태에 따라 Chart Generator, 도구 실행, 최종 답변으로 보내는 구조](https://i.imgur.com/CUNZuok.png)

그림의 라우터는 에이전트의 출력을 보고 다음으로 갈 곳을 정한다. 도구 호출이면 `Call_tool`로, 다른 에이전트의 차례면 그 에이전트로, 최종 답이면 사용자에게 보낸다. 도구를 실행한 뒤에는 `sender`에 적힌, 도구를 부른 에이전트로 돌아간다. 전체 코드는 LangGraph의 [Multi-Agent Collaboration 노트북](https://github.com/langchain-ai/langgraph/blob/main/examples/multi_agent/multi-agent-collaboration.ipynb)에 있고, 이 구조는 [AutoGen 논문](https://arxiv.org/abs/2308.08155)을 참고했다.

에이전트를 나누면 LLM 호출과 상태 전달이 늘어난다. 도구가 적고 프롬프트 하나로 처리할 수 있으면 에이전트 하나로 시작한다. 전환 기준과 구조별 장단점은 [[Multi-Agent Architecture and Large-Scale Implementation Strategies|멀티에이전트 아키텍처와 대규모 구현 전략]]에서 자세히 다룬다.

## 라우터로 연결한 그래프 예제

검색, 분석, 결정 에이전트를 차례로 실행하는 최소 예제다. 각 노드가 `next_agent`에 다음 노드의 이름을 적고, 조건부 엣지가 그 값을 읽어 이동한다. 에이전트 로직은 고정된 메시지로 대신했다.

```python
import operator
from typing import Annotated, Sequence, TypedDict

from langchain_core.messages import AIMessage, BaseMessage, HumanMessage
from langgraph.graph import END, StateGraph

# 1. 상태 정의: messages는 노드가 돌려준 값을 이어 붙인다
class AgentState(TypedDict):
    messages: Annotated[Sequence[BaseMessage], operator.add]
    next_agent: str

# 2. 노드 정의 (각 에이전트)
def search_agent(state):
    # 검색 에이전트 로직
    return {"messages": [AIMessage(content="검색 결과")], "next_agent": "analyze"}

def analyze_agent(state):
    # 분석 에이전트 로직
    return {"messages": [AIMessage(content="분석 결과")], "next_agent": "decide"}

def decide_agent(state):
    # 정보가 부족하면 "search"를 돌려줘 다시 검색하게 할 수 있다
    return {"messages": [AIMessage(content="최종 답변")], "next_agent": "end"}

# 3. 라우팅 함수
def router(state):
    return state["next_agent"]

# 4. 그래프 구성
workflow = StateGraph(AgentState)
workflow.add_node("search", search_agent)
workflow.add_node("analyze", analyze_agent)
workflow.add_node("decide", decide_agent)
workflow.set_entry_point("search")

# 5. 조건부 엣지 추가
routes = {"search": "search", "analyze": "analyze", "decide": "decide", "end": END}
for name in ("search", "analyze", "decide"):
    workflow.add_conditional_edges(name, router, routes)

# 6. 컴파일 및 실행
app = workflow.compile()
result = app.invoke({"messages": [HumanMessage(content="질문")], "next_agent": "search"})
print([m.content for m in result["messages"]])
# ['질문', '검색 결과', '분석 결과', '최종 답변']
```

LangGraph 0.0.26과 1.3.6에서 같은 결과가 나온다. `decide_agent`가 조건에 따라 `"search"`를 돌려주면 순환이 생긴다. 이때는 끝나는 조건을 반드시 두고, `invoke`의 `config`에 `recursion_limit`을 넘겨 반복 횟수도 제한한다.

## 참고 자료와 관련 글

- [LangGraph 문서](https://python.langchain.com/docs/langgraph)
- [LangGraph 리포지토리](https://github.com/langchain-ai/langgraph)
- [테디노트: LangChain의 RAG 파이프라인 이해해보기](https://www.youtube.com/watch?v=1scMJH93v0M)
- [[2025-06-04-Agent Architecture Comparison|LLM 에이전트 아키텍처 비교]]: ReAct, Plan-and-Execute, Supervisor의 선택 기준
- [[2026-04-29-LLM-에이전트-스트리밍과-durability-아키텍처|LLM 에이전트 스트리밍과 durability]]: LangGraph 에이전트를 운영할 때의 재접속과 장애 복구
- [[LangChain]], [[Agent 사용 RAG+Tavily]], [[LLM Chain Chatbot + RAG]]
