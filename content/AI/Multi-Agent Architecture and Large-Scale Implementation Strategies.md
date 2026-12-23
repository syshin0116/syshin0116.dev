---
title: 멀티에이전트 아키텍처와 대규모 구현 전략
date: 2025-06-23
tags:
- AI
- multi-agent
- architecture
- scalability
- MCP
- A2A
- FIPA
- Distributed-Systems
draft: false
enableToc: true
description: "단일 에이전트에서 멀티에이전트로 전환하는 기준과 아키텍처 패턴을 비교하고, LangGraph의 상태 전달과 병렬 실행, 대규모 운영에 필요한 확장과 장애 대응을 정리한다."
summary: "멀티에이전트는 도구가 너무 많거나 컨텍스트가 한 에이전트에 담기지 않거나 독립적인 작업을 병렬로 처리할 때 검토한다. 중재자, 계층형, 네트워크, 발행-구독 패턴의 적용 조건과 한계를 비교하고 LangGraph에서 핸드오프, Reducer, 서브그래프, Send로 상태와 제어를 넘기는 방법을 다룬다. MCP, A2A, ANP의 역할과 샤딩, 서킷 브레이커 같은 대규모 운영 방법도 정리한다."
published: 2025-06-23
modified: 2026-12-23
categories:
- AI
---
멀티에이전트 시스템(Multi-Agent System, MAS)은 도구가 너무 많거나, 컨텍스트가 한 에이전트에 담기지 않거나, 서로 독립적인 작업을 병렬로 처리해야 할 때 검토한다. 에이전트를 늘리면 토큰 비용과 조정 부담도 함께 늘어난다. 이 글은 전환 기준과 아키텍처 패턴을 비교하고, LangGraph로 상태와 제어를 넘기는 방법, 규모를 키울 때 필요한 확장과 장애 대응을 다룬다.

## 1. 멀티에이전트로 전환하는 기준

[[2025-06-04-Agent Architecture Comparison|단일 에이전트]]에서 다음 문제가 반복되면 역할을 나누는 방안을 검토한다.

- 사용할 수 있는 도구가 너무 많아 엉뚱한 도구를 고른다.
- 하나의 컨텍스트 윈도우로 작업에 필요한 정보를 추적하기 어렵다.
- 계획, 연구, 수학처럼 서로 다른 지식과 지시가 필요한 작업이 섞여 있다.
- 서로 의존하지 않는 하위 작업을 차례로 처리하느라 오래 걸린다.

비용도 함께 계산한다. Anthropic이 [리서치 시스템을 만들며 측정한 결과](https://www.anthropic.com/engineering/multi-agent-research-system)에서 멀티에이전트는 단일 에이전트보다 내부 리서치 평가 점수가 90.2% 높았다. 대신 일반 채팅과 비교한 토큰 사용량은 단일 에이전트가 약 4배, 멀티에이전트가 약 15배였다. 같은 글은 모든 에이전트가 같은 컨텍스트를 공유해야 하거나 작업 간 의존성이 많은 분야에는 잘 맞지 않는다고 설명하고, 대부분의 코딩 작업을 예로 든다.

도구를 줄이거나 프롬프트와 컨텍스트를 정리해서 풀리는 문제라면 단일 에이전트를 유지한다.

## 2. 아키텍처 패턴 비교

![단일 에이전트, 네트워크, Supervisor, 도구형 Supervisor, 계층형, 커스텀 구조를 비교한 그림](https://i.imgur.com/rM7O1ow.png)

| 패턴 | 제어 방식 | 맞는 경우 | 한계 |
|------|------|------|------|
| 중재자(Supervisor) | 중앙 에이전트가 모든 요청을 배분 | 흐름을 한곳에서 통제하고 관찰해야 할 때 | 중재자가 병목이자 단일 장애점 |
| 계층형 | 상위 에이전트가 하위 관리자에게 위임 | 팀이나 도메인별로 작업을 나눌 때 | 단계마다 지연과 정보 손실이 생기고 상위 장애가 아래로 번짐 |
| 네트워크 | 에이전트끼리 직접 통신 | 다음 담당자를 미리 정하기 어려울 때 | 에이전트가 늘수록 조정과 일관성 유지가 어려움 |
| 발행-구독 | 이벤트를 발행하고 관심 있는 쪽이 구독 | 비동기로 반응하는 느슨한 결합이 필요할 때 | 메시지 순서와 중복 처리, 디버깅이 어려움 |

중앙 통제가 필요한 대부분의 업무는 중재자 패턴으로 시작하고, 한 중재자가 다룰 에이전트가 너무 많아지면 계층으로 나눈다.

### 2.1 중재자 패턴

모든 통신이 중재자를 거치므로 에이전트끼리 직접 메시지를 주고받지 않는다. 메시지 형식과 모니터링 지점을 한곳에서 관리할 수 있다.

```mermaid
flowchart TB
    U["사용자"] <--> M["중재자"]
    M <--> A["연구 에이전트"]
    M <--> B["분석 에이전트"]
    M <--> C["작성 에이전트"]
```

하위 에이전트를 도구로 만들면 LLM의 도구 호출이 라우팅을 맡는다. 어떤 에이전트를 부르고 어떤 인자를 넘길지 LLM이 정하므로 분기 코드를 따로 쓰지 않아도 된다.

```python
from langchain_openai import ChatOpenAI

# 각 에이전트를 도구로 정의
def researcher_agent(query: str) -> str:
    """연구 작업을 수행하는 에이전트"""
    # 연구 로직 구현
    return research_result

def analyst_agent(data: str) -> str:
    """데이터 분석을 수행하는 에이전트"""
    # 분석 로직 구현
    return analysis_result

# Supervisor가 어떤 에이전트 도구를 호출할지, 어떤 인자를 전달할지 결정
tools = [researcher_agent, analyst_agent]
supervisor = ChatOpenAI(model="gpt-4").bind_tools(tools)
```

이 코드는 도구 선택까지만 보여준다. 실제로는 선택된 도구를 실행하고 결과를 다시 모델에 전달하는 반복이 필요하다.

### 2.2 계층형 패턴

중재자를 여러 단계로 쌓은 구조다. 각 관리자는 자기 팀의 에이전트만 알면 되므로 책임 범위가 분명하다.

```mermaid
flowchart TB
    A["총괄 에이전트"] --> B["연구팀 관리자"]
    A --> C["제작팀 관리자"]
    B --> D["검색"]
    B --> E["분석"]
    C --> F["작성"]
    C --> G["검토"]
```

LangGraph에서는 팀 하나를 서브그래프로 만들어 상위 그래프의 노드로 넣는다. 팀별로 따로 개발하고 여러 그래프에서 다시 쓸 수 있다.

![상위 그래프의 노드에서 상태 스키마가 다른 두 서브그래프로 이어지는 구조](https://i.imgur.com/UHogHzz.png)

### 2.3 네트워크 패턴

에이전트가 직접 다음 담당자를 정한다. 중앙 장애점이 없고 협업 순서를 유연하게 바꿀 수 있지만, 모든 에이전트가 서로를 부를 수 있으면 N개일 때 연결이 N(N-1)/2개로 늘어난다. 호출 가능한 상대와 최대 전달 횟수를 제한해 서로 일을 넘기기만 하는 순환을 막는다.

### 2.4 발행-구독 패턴

발행자는 구독자를 알 필요가 없으므로 에이전트를 추가해도 기존 코드를 바꾸지 않는다.

```mermaid
flowchart TB
    P1["수집 에이전트"] -->|"이벤트 발행"| MB["메시지 브로커"]
    P2["감시 에이전트"] -->|"이벤트 발행"| MB
    MB -->|"구독"| S1["분석 에이전트"]
    MB -->|"구독"| S2["알림 에이전트"]
```

브로커가 메시지를 두 번 전달하거나 순서를 바꿀 수 있으므로 같은 이벤트를 다시 처리해도 결과가 같도록 만든다.

## 3. 에이전트 간 제어와 상태 전달

패턴을 정한 뒤에는 제어권을 넘기는 방법, 함께 넘길 정보, 상태를 합치는 규칙을 정한다. 아래 코드는 LangGraph 기준이다.

### 3.1 핸드오프와 도구 호출

핸드오프는 제어권을 다른 에이전트에 넘긴다. 넘겨받은 에이전트가 사용자와 계속 대화할 수 있다. 도구 호출은 Supervisor가 제어권을 유지한 채 하위 에이전트의 결과만 돌려받는다. 전달할 정보가 도구 인자로 정해지므로 인터페이스도 더 분명하다.

핸드오프는 노드에서 `Command`를 반환해 구현한다. `goto`에 다음 에이전트를, `update`에 넘길 상태를 넣는다.

```python
from typing import Literal

from langgraph.types import Command

def agent_node(state) -> Command[Literal["agent", "another_agent"]]:
    # 라우팅 조건 결정 (LLM 도구 호출, 구조화된 출력 등)
    goto = get_next_agent(...)  # 'agent' 또는 'another_agent'
    return Command(
        # 다음에 호출할 에이전트 지정
        goto=goto,
        # 해당 에이전트에 전달할 정보 (상태 업데이트)
        update={"messages": [new_message]}
    )
```

LLM이 핸드오프 도구를 호출하게 만들면 메시지 기록도 맞춰야 한다. 대부분의 LLM 공급자는 도구 호출이 있는 AI 메시지 뒤에 도구 결과가 없으면 요청을 거부한다. "에이전트 X로 성공적으로 전달됨" 같은 도구 메시지를 추가하거나, 도구 호출이 담긴 AI 메시지를 제거한다. 실제로는 앞의 방법을 많이 쓴다.

### 3.2 공유할 메시지의 범위

| 공유 범위 | 장점 | 부담 | 맞는 경우 |
|------|------|------|------|
| 전체 사고 과정(스크래치패드) | 다음 에이전트가 앞선 판단의 근거를 알 수 있음 | 에이전트가 늘수록 컨텍스트가 빠르게 커짐 | 에이전트가 적고 작업이 이어질 때 |
| 최종 결과만 | 컨텍스트가 작고 역할이 분리됨 | 결과에 빠진 정보는 전달되지 않음 | 에이전트가 많거나 작업이 독립적일 때 |

최종 결과만 공유한다면 결론과 함께 근거 출처, 실패한 시도, 남은 문제를 결과 형식에 포함한다. 컨텍스트를 줄이고 분리하는 방법은 [[2025-10-26-context-engineering-for-ai-agents|컨텍스트 엔지니어링]] 글에서 자세히 다룬다.

### 3.3 동시 업데이트를 합치는 Reducer

여러 에이전트가 같은 단계에서 한 필드를 갱신하면 값을 합칠 규칙이 필요하다. LangGraph에서는 필드마다 Reducer를 지정한다.

```python
import operator
from typing import Annotated

from langchain_core.messages import AnyMessage
from langgraph.graph.message import add_messages
from typing_extensions import TypedDict

class MultiAgentState(TypedDict):
    # 메시지는 자동으로 누적
    messages: Annotated[list[AnyMessage], add_messages]
    # 결과는 리스트에 추가
    agent_results: Annotated[list[dict], operator.add]
    # 점수는 합산
    total_score: Annotated[float, operator.add]
    # 일반 필드는 덮어쓰기 (기본값)
    current_step: str
```

Reducer가 없는 필드에 병렬 노드 둘이 동시에 값을 쓰면 LangGraph는 오류를 낸다. 병렬로 실행할 에이전트의 출력 필드에는 Reducer를 지정하거나 필드를 따로 둔다.

### 3.4 서브그래프로 상태 분리

에이전트의 내부 메시지를 상위 그래프에 노출하지 않으려면 스키마가 다른 서브그래프를 만든다. 상위 노드에서 입력과 출력만 변환한다.

```python
from typing import Annotated

from langchain_core.messages import AnyMessage
from langgraph.graph import StateGraph, MessagesState, START
from langgraph.graph.message import add_messages
from typing_extensions import TypedDict

class SubgraphMessagesState(TypedDict):
    subgraph_messages: Annotated[list[AnyMessage], add_messages]

# 서브그래프 정의
def call_specialized_model(state: SubgraphMessagesState):
    response = specialized_model.invoke(state["subgraph_messages"])
    return {"subgraph_messages": response}

subgraph_builder = StateGraph(SubgraphMessagesState)
subgraph_builder.add_node(call_specialized_model)
subgraph_builder.add_edge(START, "call_specialized_model")
subgraph = subgraph_builder.compile()

# 부모 그래프에서 서브그래프 호출
def call_subgraph(state: MessagesState):
    # 상태 변환: MessagesState -> SubgraphMessagesState
    response = subgraph.invoke({"subgraph_messages": state["messages"]})
    # 결과 변환: 서브그래프의 마지막 메시지만 부모 상태에 추가
    return {"messages": response["subgraph_messages"][-1:]}

builder = StateGraph(MessagesState)
builder.add_node("subgraph_node", call_subgraph)
builder.add_edge(START, "subgraph_node")
graph = builder.compile()
```

### 3.5 병렬 실행과 결과 통합

하위 작업의 수를 실행할 때 알 수 있다면 `Send`로 필요한 만큼 노드를 띄운다. 다음 그래프는 질의를 작업으로 나누고, 작업마다 연구와 분석 에이전트를 병렬로 실행한 뒤 결과를 모은다.

```mermaid
flowchart TB
    Q["질의"] --> D["작업 분배"]
    D -->|"작업마다 Send"| R["연구 에이전트 n개"]
    D -->|"작업마다 Send"| A["분석 에이전트 n개"]
    R --> C["결과 통합"]
    A --> C
```

```python
import operator
from typing import Annotated

from langgraph.graph import END, START, StateGraph
from langgraph.types import Send
from typing_extensions import TypedDict

class ResearchState(TypedDict):
    user_query: str
    agent_results: Annotated[list[dict], operator.add]
    final_response: str

def distribute_work(state: ResearchState):
    """작업마다 연구와 분석 에이전트를 하나씩 실행"""
    tasks = split_task(state["user_query"])
    return [
        Send(agent, {"task": task})
        for task in tasks
        for agent in ("research_agent", "analysis_agent")
    ]

def research_agent(state: dict):
    """연구 작업 수행"""
    result = perform_research(state["task"])
    return {"agent_results": [{"type": "research", "result": result}]}

def analysis_agent(state: dict):
    """분석 작업 수행"""
    result = perform_analysis(state["task"])
    return {"agent_results": [{"type": "analysis", "result": result}]}

def collect_results(state: ResearchState):
    """모든 에이전트 결과 수집 및 통합"""
    return {"final_response": synthesize_results(state["agent_results"])}

builder = StateGraph(ResearchState)
builder.add_node("research_agent", research_agent)
builder.add_node("analysis_agent", analysis_agent)
builder.add_node("collect_results", collect_results)

builder.add_conditional_edges(
    START, distribute_work, ["research_agent", "analysis_agent"]
)
builder.add_edge(["research_agent", "analysis_agent"], "collect_results")
builder.add_edge("collect_results", END)
graph = builder.compile()
```

`Send` 목록은 조건부 엣지 함수가 반환한다. 질의의 복잡도를 먼저 평가해 단순한 질의에는 에이전트 하나, 복잡한 질의에는 여러 전문 에이전트를 보내면 비용을 줄일 수 있다.

## 4. MCP, A2A, ANP의 역할

에이전트가 한 프로세스 안에 있으면 위의 그래프 상태로 충분하다. 다른 팀이나 회사가 만든 도구와 에이전트를 연결할 때 표준 프로토콜이 필요하다.

| 프로토콜 | 연결 대상 | 정하는 내용 |
|------|------|------|
| MCP(Model Context Protocol) | AI 애플리케이션과 도구, 데이터 | 도구, 리소스, 프롬프트의 조회와 호출 |
| [A2A(Agent2Agent)](https://github.com/a2aproject/A2A) | 서로 다른 프레임워크로 만든 에이전트 | 능력 조회, 상호작용 방식 협상, 오래 걸리는 작업의 협업 |
| [ANP(Agent Network Protocol)](https://github.com/agent-network-protocol/AgentNetworkProtocol) | 서로 모르는 도메인의 에이전트 | W3C DID 기반 신원 확인, 에이전트 설명과 탐색, 메시징 |

MCP는 Anthropic, A2A는 Google이 처음 발표했다. MCP의 구조와 구현은 [[MCP(Model Context Protocal)|MCP(Model Context Protocol)]] 글에서 다룬다. A2A로 통신하는 에이전트는 내부 상태나 메모리, 도구를 서로 공개하지 않는다. 세 프로토콜은 작업 배분, 부하 분산, 장애 복구를 대신 처리하지 않으므로 다음 절의 문제는 별도로 설계한다.

## 5. 규모를 키울 때의 설계

### 5.1 확장과 장애 대응

에이전트 실행기를 상태 없이 만들고 상태를 외부 저장소에 두면 큐의 대기량에 따라 실행기 수를 늘리거나 줄일 수 있다. 같은 대화의 요청을 한곳에서 순서대로 처리해야 한다면 대화 ID를 일관성 해싱으로 샤드에 배정한다. 샤드가 늘거나 줄어도 일부 대화만 옮겨진다.

| 문제 | 방법 | 주의점 |
|------|------|------|
| 부하 쏠림 | 최소 연결 수나 가중 라운드 로빈으로 분산 | LLM 요청은 처리 시간이 크게 달라 요청 수만으로 부하를 판단하기 어려움 |
| 연쇄 장애 | 서킷 브레이커로 실패가 잦은 에이전트 호출을 차단 | CLOSED(정상), OPEN(차단), HALF_OPEN(복구 확인) 전환 기준을 정해야 함 |
| 갑작스러운 비용 증가 | 에이전트 수, 단계 수, 토큰의 상한 설정 | 상한에 걸렸을 때 돌려줄 부분 결과를 정해야 함 |
| 분산 상태의 불일치 | Raft 같은 합의 알고리즘을 쓰는 저장소 사용 | 네트워크 분리 때는 가용성이 떨어질 수 있음 |

Raft는 노드가 멈추는 장애를, PBFT(Practical Byzantine Fault Tolerance)는 노드가 잘못된 값을 보내는 장애까지 다룬다. 두 알고리즘은 저장된 상태를 일치시킬 뿐 LLM이 낸 답의 옳고 그름을 판정하지 않는다. 답의 품질은 별도의 검증 단계나 평가로 확인한다.

### 5.2 관찰 지표

- 에이전트별 응답 시간과 오류율, 분당 처리량
- 에이전트 사이의 메시지 전달 지연과 큐 대기 시간
- 요청 하나에 쓰인 에이전트 수, 모델 호출 수, 토큰
- CPU, 메모리, 네트워크 사용량

요청 하나가 여러 에이전트를 거치므로 추적 ID를 끝까지 전달해야 느린 구간과 잘못된 판단이 시작된 지점을 찾을 수 있다.

### 5.3 권한과 통신 보안

에이전트마다 신원을 부여하고 역할 기반 접근 제어(RBAC)로 필요한 도구만 허용한다. 통신 구간은 TLS로 암호화하고, 조직 밖의 에이전트와는 디지털 서명으로 발신자를 확인하며 논스(nonce)와 타임스탬프로 재전송을 막는다. 다른 에이전트가 보낸 메시지도 외부 입력으로 다루고, 어떤 에이전트가 누구의 권한으로 무엇을 실행했는지 감사 로그에 남긴다.

## 6. 적용 예: 금융 트레이딩 시스템

여러 패턴을 함께 쓰는 예로 금융 트레이딩 시스템을 들 수 있다. 분석은 병렬로 처리하고 주문은 리스크 관리 에이전트를 반드시 거치게 한다.

```mermaid
flowchart TB
    MD["시장 데이터 수집"] --> TA["기술적 분석"]
    MD --> FA["기본적 분석"]
    MD --> SA["감성 분석"]
    TA --> ST["거래 전략 결정"]
    FA --> ST
    SA --> ST
    ST --> RM["리스크 관리"]
    RM -->|"승인"| OE["주문 실행"]
    RM -->|"노출 한도 전달"| PM["포트폴리오 관리"]
```

에이전트는 데이터 수집, 분석, 전략, 실행의 네 계층으로 나뉘고 계층 사이는 발행-구독으로 통신한다. 각 계층에 에이전트를 여러 개 두고 로드 밸런서로 작업을 나눈다.

발행 당시 이 시스템의 성능으로 초당 거래 신호 10,000건 처리, 평균 50ms 내 의사결정, 99.9% 가용성, 에이전트 수에 따른 선형 성능 향상을 적었으나, 출처와 측정 조건을 확인하지 못했다. LLM 호출이 포함된 경로의 목표치로 쓰지 말고 구조의 예로만 참고한다.

## 7. 도입 순서

1. 단일 에이전트로 만들고 평가 데이터셋으로 실패 유형을 확인한다.
2. 도구 선택이나 컨텍스트 문제가 원인인 부분만 하위 에이전트로 분리한다.
3. 단일 에이전트와 품질, 지연시간, 토큰 비용을 비교해 늘어난 비용만큼 나아졌는지 확인한다.
4. 부하가 늘면 외부 상태 저장소, 큐, 서킷 브레이커를 추가한다.
5. 조직 밖의 에이전트와 연결할 때 A2A 같은 프로토콜을 도입한다.

에이전트가 많아질수록 전체 동작을 예측하기 어려워진다. 되돌릴 수 없는 작업에는 사람의 승인 단계를 남긴다.
