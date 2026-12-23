---
title: LLM 에이전트 아키텍처 비교 - ReAct, Plan-and-Execute, Supervisor
date: 2025-06-04
tags:
- AI
- llm
- agent
- ReAct
- Plan-and-Execute
- Supervisor
- architecture
- langchain
- workflow
- Agentic-AI
- multi-agent
- MCP
- A2A
draft: false
enableToc: true
description: "LLM 에이전트 아키텍처인 ReAct, Plan-and-Execute, Supervisor의 작동 방식과 비용, 실패 유형을 비교하고 작업의 성격에 따라 고르는 기준을 정리한다."
summary: "대부분의 작업은 결과를 보며 다음 행동을 정하는 ReAct로 시작하고, 단계가 길고 순서가 분명하면 Plan-and-Execute를, 서로 다른 전문 영역을 병렬로 처리해야 하면 Supervisor를 검토한다. 세 아키텍처의 작동 방식과 장단점, 토큰 비용을 비교하고 워크플로우와의 차이, 도구가 많을 때의 선택 방법, 진행 과정 표시, MCP와 A2A의 역할을 다룬다."
published: 2025-06-04
modified: 2026-12-23
---
ReAct, Plan-and-Execute, Supervisor는 LLM 에이전트가 다음 행동을 정하는 방식이 다르다. ReAct는 결과를 볼 때마다 다음 행동을 고르고, Plan-and-Execute는 전체 계획을 먼저 세우며, Supervisor는 전문 에이전트에게 일을 나눈다. 대부분은 ReAct로 시작한다. 단계가 길고 순서가 분명하면 Plan-and-Execute를, 서로 다른 전문 영역을 병렬로 처리해야 하면 Supervisor를 검토한다.

## 1. 아키텍처 비교와 선택 기준

| 특성 | ReAct | Plan-and-Execute | Supervisor |
|------|-------|------------------|------------|
| 기본 방식 | 사고-행동-관찰 반복 | 계획 수립 후 단계별 실행 | 작업 분배와 결과 통합 |
| 맞는 작업 | 단일 도메인의 질의응답, 도구 몇 개를 쓰는 작업 | 순서가 있는 다단계 작업, 심층 리포트 | 여러 전문 영역이 섞인 작업 |
| 새 정보에 대한 적응 | 높음. 매 단계 다시 판단 | 재계획 단계가 없으면 낮음 | 중간~높음. 하위 에이전트에 다시 할당 |
| 과정의 투명성 | 높음. 단계별 사고와 도구 호출을 볼 수 있음 | 높음. 전체 계획을 미리 보여줄 수 있음 | 중간. 하위 에이전트의 내부 과정이 가려질 수 있음 |
| 병렬 처리 | 제한적 | 제한적. 의존성이 없는 단계만 가능 | 여러 에이전트를 동시에 실행 가능 |
| 구현 난도와 조정 비용 | 낮음 | 중간 | 높음 |
| 주된 실패 | 긴 작업에서 목표를 놓치거나 같은 행동을 반복 | 잘못된 초기 계획을 끝까지 따라감 | 작업이 겹치거나 결과가 서로 어긋남 |

작업의 성격에 따라 다음 순서로 고른다.

```mermaid
flowchart TB
    A{"처리 순서를<br/>코드로 고정"} -->|가능| W["워크플로우"]
    A -->|불가능| B{"독립된 전문 영역이<br/>여러 개"}
    B -->|예| S["Supervisor"]
    B -->|아니요| C{"실행 전에 전체 계획이<br/>필요한 긴 작업"}
    C -->|예| P["Plan-and-Execute"]
    C -->|아니요| R["ReAct"]
```

순서를 미리 정할 수 있는 작업에는 에이전트가 필요 없다. 에이전트가 필요하더라도 구조가 단순한 쪽부터 시험한다. Anthropic이 [자사 데이터로 측정한 결과](https://www.anthropic.com/engineering/multi-agent-research-system), 일반 채팅과 비교한 토큰 사용량은 에이전트가 약 4배, 멀티에이전트 시스템이 약 15배였다. 늘어난 비용만큼 작업의 가치가 있고 하위 작업을 병렬로 나눌 수 있을 때 Supervisor가 맞는다.

LLM의 추론 능력이 좋아지면서 ReAct만으로 처리할 수 있는 작업도 늘고 있다. 속도가 중요한 챗봇과 일반적인 질의응답에서는 ReAct가 더 복잡한 구조보다 효율적인 경우가 많다.

### 워크플로우와 에이전트의 차이

![LLM 활용 방식의 분류](https://i.imgur.com/cXYdfmp.png)

워크플로우에서는 LLM이 미리 작성된 코드 경로 안에서 동작한다. 프롬프트 체이닝, 병렬화, 라우팅, 오케스트레이터-워커가 여기에 속한다. 에이전트는 도구를 실행한 결과를 보고 다음 행동과 종료 시점을 스스로 정한다.

> [!quote] 에이전트의 정의
> "에이전트는 LLM을 사용하여 애플리케이션의 제어 흐름을 결정하는 시스템이다."[^1]

![단일 LLM 호출, 고정된 RAG 흐름, 단계를 스스로 갱신하는 LLM 에이전트의 비교](https://i.imgur.com/m5TO2c9.png)

RAG처럼 검색 뒤에 답변을 생성하는 순서가 정해져 있으면 워크플로우다. 답변에 부족한 정보가 있는지 판단해 검색을 반복하면 에이전트가 된다.

### 공통 구성 요소

![도구, 시스템 프롬프트, 메모리가 LLM에 연결되는 에이전트의 구성](https://i.imgur.com/DWVrTBx.png)

세 아키텍처는 모두 다음 요소를 쓴다.

- 도구 호출: LLM이 API, 데이터베이스, 웹 검색 등을 쓰려면 도구 이름과 설명, 입력 스키마를 알아야 한다. 도구를 모델에 바인딩하면 이 정보가 전달된다.[^1]
- 메모리: 단기 메모리는 현재 작업의 이전 단계에서 얻은 정보를, 장기 메모리는 이전 상호작용의 정보를 보관한다.[^1]
- 계획과 추론: 목표를 단계로 나누고 다음 행동을 고른다. 세 아키텍처의 차이는 이 판단을 언제, 누가 하는지에서 생긴다.

## 2. ReAct: 결과를 보고 다음 행동을 결정

ReAct(Reasoning + Acting)는 2022년에 [발표된 논문](https://arxiv.org/abs/2210.03629)에서 제안한 방식이다. 사고(Thought), 행동(Action), 관찰(Observation)을 충분한 정보가 모일 때까지 반복한다.[^2]

```mermaid
flowchart TB
    A["사용자 입력"] --> B["사고"]
    B -->|"정보 부족"| C["행동: 도구 호출"]
    C --> D["관찰: 도구 결과"]
    D --> B
    B -->|"정보 충분"| E["최종 응답"]
```

> [!example] ReAct 예시
> 사용자: "파리와 로마 중에 어느 도시가 더 인구가 많나요?"
> 
> 사고: 파리와 로마의 인구를 알아봐야겠다. 검색 도구를 사용해보자.
> 행동: [검색] "파리 인구"
> 관찰: 파리의 인구는 약 2,161,000명(2020년 기준)
> 
> 사고: 이제 로마의 인구를 알아봐야겠다.
> 행동: [검색] "로마 인구"
> 관찰: 로마의 인구는 약 2,873,000명(2020년 기준)
> 
> 사고: 로마의 인구가 파리보다 더 많다.
> 최종 응답: "로마의 인구가 약 2,873,000명으로, 파리(약 2,161,000명)보다 더 많습니다."

논문은 질의응답과 사실 검증에서 외부 정보를 조회하는 ReAct가 추론만 하는 방식의 환각과 오류 전파를 줄였다고 보고한다. 단계마다 사고와 결과가 남으므로 잘못된 판단을 추적하기도 쉽다.

대신 행동마다 LLM을 호출하므로 단계가 길어질수록 느려지고 비용이 늘어난다. 바로 다음 행동을 고르는 방식이라 전체 순서를 최적화하지 못할 수도 있다. 최대 반복 횟수와 같은 도구 호출이 반복될 때의 종료 조건을 정해 둔다. 고객 지원 챗봇, 정보 검색, 간단한 작업 자동화에 맞는다.

### LangGraph의 create_react_agent

LangGraph의 prebuilt 모듈에 있는 `create_react_agent`로 ReAct 에이전트를 만들 수 있다. 모델 호출 앞뒤에 처리를 추가하고 최종 출력 형식도 지정할 수 있다.

- [`tools`](https://langchain-ai.github.io/langgraph/agents/tools/): 에이전트가 쓸 함수나 API
- [`pre_model_hook`](https://langchain-ai.github.io/langgraph/how-tos/create-react-agent-manage-message-history/): 모델 호출 전 처리. 긴 메시지 기록을 줄일 때 사용
- `post_model_hook`: 모델 호출 후 처리. 가드레일이나 사람의 승인을 넣을 때 사용
- [`response_format`](https://langchain-ai.github.io/langgraph/agents/agents/#6-configure-structured-output): 최종 출력의 구조. `pydantic`의 `BaseModel` 등으로 지정

```mermaid
flowchart TB
    S["시작"] --> A["pre_model_hook"]
    A --> B["모델 호출"]
    B --> C["post_model_hook"]
    C -->|"도구 호출 있음"| T["도구 실행"]
    T --> A
    C -->|"도구 호출 없음"| R["response_format에 맞춰 응답 생성"]
```

```python
from langgraph.prebuilt import create_react_agent
from langchain_openai import ChatOpenAI
from pydantic import BaseModel

model = ChatOpenAI(model="o4-mini")

def tool() -> None:
    """Testing tool."""
    ...

def pre_model_hook() -> None:
    """Pre-model hook."""
    ...

def post_model_hook() -> None:
    """Post-model hook."""
    ...

class ResponseFormat(BaseModel):
    """Response format for the agent."""
    result: str

agent = create_react_agent(
    model,
    tools=[tool],
    pre_model_hook=pre_model_hook,
    post_model_hook=post_model_hook,
    response_format=ResponseFormat,
)

agent.get_graph().draw_mermaid_png()
```

이 코드는 그래프 구조를 확인하는 예제이며 도구와 훅의 내용은 비어 있다.

> [!note] 2026년 12월 기준
> LangChain v1부터는 `create_react_agent` 대신 `langchain.agents`의 `create_agent`를 권장한다. 두 훅은 미들웨어의 `before_model`과 `after_model`로 옮겨졌다. 자세한 변경은 [마이그레이션 가이드](https://docs.langchain.com/oss/python/migrate/langchain-v1)에 있다.

## 3. Plan-and-Execute: 전체 계획을 먼저 수립

Plan-and-Execute는 계획자(Planner)와 실행자(Executor)를 나눈다. 계획자가 단계별 계획을 만들면 실행자가 차례로 처리한다.[^3] 두 역할에 서로 다른 프롬프트나 모델을 쓸 수도 있다.[^4]

```mermaid
flowchart TB
    A["사용자 입력"] --> B["계획 수립"]
    B --> C["다음 단계 실행"]
    C --> D["결과 확인과 재계획"]
    D -->|"남은 단계 있음"| C
    D -->|"완료"| E["최종 응답"]
```

재계획을 넣으면 실행 중 알게 된 정보로 남은 단계를 고칠 수 있다. 재계획이 없으면 초기 계획이 틀렸을 때 뒤의 모든 단계가 영향을 받는다.

> [!example] Plan-and-Execute 예시
> 사용자: "내일 친구들과의 피크닉을 계획해주세요. 음식, 장소, 활동을 포함해주세요."
> 
> 계획 단계:
> 1. 날씨 확인
> 2. 날씨에 맞는 피크닉 장소 추천
> 3. 준비할 음식과 물품 목록 작성
> 4. 피크닉 활동 제안
> 
> 실행 단계:
> 1. 날씨 확인: "내일 서울은 오후에 비가 예상됩니다."
> 2. 재계획: 야외 장소 대신 지붕이 있는 장소를 찾도록 다음 단계를 수정
> ...

LangChain은 이 방식의 이점으로 [단계마다 큰 모델을 부르지 않아 빠르고, 하위 작업에 작은 모델을 써서 비용을 줄일 수 있다는 점](https://www.langchain.com/blog/planning-agents)을 든다. 반대로 간단한 작업에서는 계획을 세우는 호출만큼 느려진다. 심층 리서치 리포트, 복잡한 분석 보고서, 여행 계획처럼 시간이 걸려도 완성도와 일관성이 중요한 작업에 맞는다.

## 4. Supervisor: 전문 에이전트에게 작업 배분

Supervisor는 요청을 분석해 하위 에이전트에게 작업을 나누고 결과를 모은다.[^5] 결과가 부족하면 추가로 지시하거나 다른 에이전트에 다시 맡긴다. 멀티에이전트 시스템의 한 형태이며, 각 에이전트는 자기 영역에 필요한 도구와 지시만 갖는다.[^6]

![Supervisor가 세 에이전트에 작업을 보내고 결과를 받아 사용자에게 응답하는 구조](https://i.imgur.com/opRIYTN.png)

사용자와 대화하는 쪽은 Supervisor뿐이고, 에이전트는 결과를 Supervisor에게 돌려준다.

> [!example] Supervisor 예시
> 사용자: "새로운 웹사이트를 만들고 싶어요. 디자인, 콘텐츠, 기술적 요구사항을 포함해서 제안해주세요."
> 
> Supervisor: 요청을 디자인, 콘텐츠, 기술 세 부분으로 나눈다.
> 
> - 디자인 에이전트: "웹사이트 디자인 컨셉을 제안해주세요."
> - 콘텐츠 에이전트: "웹사이트에 필요한 콘텐츠 구조와 예시를 제안해주세요."
> - 기술 에이전트: "웹사이트 구현에 필요한 기술 스택과 요구사항을 제안해주세요."
> 
> Supervisor: 세 결과를 검토하고 통합해 최종 제안서를 작성한다.

독립적인 작업을 병렬로 처리하고 에이전트를 추가하거나 교체하기 쉽다. 반면 조정에 드는 호출이 늘고, 에이전트마다 다른 전제로 답을 만들면 결과를 합치기 어렵다. 작업을 맡길 때 목표, 출력 형식, 다른 에이전트가 맡은 범위를 함께 전달해 중복과 누락을 줄인다. 여러 도메인을 조사하는 연구, 비즈니스 전략 수립, 웹사이트 기획처럼 전문 영역이 나뉘는 작업에 맞는다.

중앙 관리자 없이 에이전트끼리 제어권을 넘기는 Swarm 방식도 있다. 다음 담당자를 미리 정하기 어려운 대화에 맞지만 전체 흐름을 통제하기는 더 어렵다. 다른 멀티에이전트 패턴과 상태 관리는 [[Multi-Agent Architecture and Large-Scale Implementation Strategies|멀티에이전트 아키텍처와 대규모 구현 전략]]에서 다룬다.

## 5. 실제 적용에서 함께 정할 사항

### 여러 방식의 결합

한 가지만 고를 필요는 없다. ReAct의 적응성과 Plan-and-Execute의 계획을 결합하거나, Supervisor의 하위 에이전트를 ReAct로 만들 수 있다.[^7] 사용자에게 '빠른 모드'(ReAct)와 '심층 분석 모드'(Plan-and-Execute)를 제공하는 방법도 있다.

결과를 스스로 평가하고 고치는 반성(Reflection) 단계는 어느 구조에나 붙일 수 있다.[^1][^8] 결과를 검사할 기준이나 테스트가 있을 때 효과를 확인하기 쉽고, 반복할 때마다 비용이 늘어나므로 횟수를 제한한다. 되돌리기 어려운 행동 앞에는 사람이 승인하거나 수정하는 Human-in-the-loop 단계를 둔다.[^9]

### 도구가 많을 때의 선택 방법

도구가 늘면 에이전트가 비슷한 도구를 혼동한다. 아키텍처를 바꾸기 전에 도구 이름과 설명을 정리하고, 기능이 겹치는 도구를 합친다. 그래도 부족하면 다음 방법을 쓴다.

- 요청과 관련된 도구만 의미 검색으로 골라 모델에 전달한다.
- 비슷한 도구를 묶고, 묶음을 먼저 고른 뒤 세부 도구를 고르게 한다.
- 과거 사용 기록을 학습해 도구를 추천한다.
- 에이전트마다 담당할 도구 묶음을 나눈다.

### 진행 과정 표시

에이전트의 응답은 오래 걸릴 수 있다. 중간 과정이 보이지 않으면 사용자는 작업이 멈췄는지 판단할 수 없으므로 아키텍처에 맞춰 진행 상황을 보여준다.

| 아키텍처 | 보여줄 내용 |
|------|------|
| ReAct | 지금 쓰는 도구, 행동의 이유, 관찰한 결과 |
| Plan-and-Execute | 전체 계획, 완료된 단계와 남은 단계, 계획이 바뀐 이유 |
| Supervisor | 에이전트별 담당 작업과 상태 |

특히 오래 걸리는 Plan-and-Execute에서는 단계가 끝날 때마다 중간 결과를 보여주고, 추정할 수 있으면 남은 시간도 표시한다. 사용자가 잘못된 방향을 일찍 알아차리고 멈출 수 있다.

### 외부 도구와 에이전트 연결

Anthropic이 만든 [[MCP(Model Context Protocal)|MCP(Model Context Protocol)]]는 에이전트와 외부 도구, 데이터 소스의 연결을, Google이 발표한 A2A(Agent2Agent Protocol)는 서로 다른 조직이 만든 에이전트 사이의 통신을 표준화한다. 세 아키텍처 모두에서 MCP로 도구를 연결할 수 있고, Supervisor가 외부 에이전트에 작업을 맡길 때는 A2A를 함께 쓸 수 있다.

> [!info]
> 이 글은 [[데블챌 데이터 블로그 챌린지]] 참여 글입니다.


[^1]: [Agent architectures - LangGraph](https://langchain-ai.github.io/langgraph/concepts/agentic_concepts/)
[^2]: [ReAct: Synergizing Reasoning and Acting in Language Models](https://react-lm.github.io/)
[^3]: [Plan-and-Execute - LangGraph](https://langchain-ai.github.io/langgraph/tutorials/plan-and-execute/plan-and-execute/)
[^4]: [Plan and Execute AI Agents Architecture](https://medium.com/@shubham.ksingh.cer14/plan-and-execute-ai-agents-architecture-f6c60b5b9598)
[^5]: [Supervisor - LangGraph](https://langchain-ai.github.io/langgraph/reference/supervisor/)
[^6]: [Multi-agent - LangGraph](https://langchain-ai.github.io/langgraph/agents/multi-agent/#swarm)
[^7]: [What is a cognitive architecture?](https://blog.langchain.dev/what-is-a-cognitive-architecture/)
[^8]: [Agentic AI vs AI Agents: Definitions and Differences](https://www.moveworks.com/us/en/resources/blog/agentic-ai-vs-ai-agents-definitions-and-differences)
[^9]: [Planning Agents: Plan and Execute](https://rudaks.tistory.com/entry/langgraphPlanning-Agents-Plan-and-Execute)
