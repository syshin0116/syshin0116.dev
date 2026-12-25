---
title: LangChain Open Tutorial - CoT 기반 스마트 웹 검색
date: 2025-02-13
tags:
- langchain
- chain-of-thought
- web-search
- reasoning
- tutorial
- agents
draft: false
enableToc: true
description: "질문을 검색, 분석, 응답 단계로 나누는 Plan-and-Execute 웹 검색 QA를 LangGraph로 구현하고, 병렬 검색과 단계 라우팅을 설명한다."
summary: "LangChain Open Tutorial에서 작성한 CoT 기반 웹 검색 튜토리얼을 정리한 글이다. gpt-4o가 질문을 검색, 분석, 응답 단계로 나누고, LangGraph의 Send로 검색 단계를 동시에 실행한 뒤 출처가 붙은 Markdown 답변을 만든다. 원본 노트북에서 상태가 중복되던 부분을 고친 코드와 실행 결과, 출처 품질과 라우팅의 한계를 함께 다룬다."
published: 2025-02-13
modified: 2026-12-26
---
복잡한 질문을 검색 단계로 나눠 답하는 QA 챗봇을 LangGraph로 만든다. 큰 모델이 먼저 계획을 세우고, 검색은 작은 모델이 병렬로 처리하며, 마지막에 큰 모델이 출처를 붙여 답변을 쓴다. 검색 단계가 여럿이어도 동시에 실행하므로 기다리는 시간이 줄어든다. 대신 답변의 신뢰도는 검색된 출처의 품질에 좌우되므로 결과를 거르는 과정이 따로 필요하다.

LangChain Open Tutorial에 영어로 작성한 노트북을 줄인 글이다. 전체 셀과 출력은 [GitHub 원본 노트북](https://github.com/LangChain-OpenTutorial/LangChain-OpenTutorial/blob/main/19-Cookbook/07-Agent/15-CoT-basedSmartWebSearch.ipynb)과 [Colab](https://colab.research.google.com/github/LangChain-OpenTutorial/LangChain-OpenTutorial/blob/main/19-Cookbook/07-Agent/15-CoT-basedSmartWebSearch.ipynb)에 있다. 이 구조를 고르기 전에 비교한 방식은 [[2025-01-18-web-search|Web Search 연구]]에 정리했다.

- 작성: [syshin0116](https://github.com/syshin0116)
- 소속 프로젝트: [LangChain Open Tutorial](https://github.com/LangChain-OpenTutorial/LangChain-OpenTutorial)

> [!note] 원본 노트북과 다른 점
> 원본의 `collect_search_results_node`는 상태를 그대로 반환해 `steps`와 `search_result`가 두 번 누적된다. 여기서는 빈 값을 반환하도록 고쳤다. 단계 상태값 `complete`는 모델 정의에 맞춰 `completed`로, 클래스 이름 `SearchQuries`는 `SearchQueries`로 바로잡았다. 실행 결과는 원본 노트북의 출력이다.

## 전체 흐름

계획에 검색 단계가 있으면 검색부터 실행하고, 결과가 모두 모이면 분석이나 응답으로 넘어간다. 간단한 질문은 계획에서 바로 응답으로 갈 수 있다.

![plan_steps_node에서 search_node, think_node, response_node로 분기하고, 검색 결과는 collect_search_results_node를 거쳐 think_node나 response_node로 이어지는 그래프](https://i.imgur.com/gXxyDLr.png)

| 노드 | 역할 | 모델 |
|---|---|---|
| `plan_steps_node` | 질문을 검색, 분석, 응답 단계로 나눔 | `gpt-4o` |
| `search_node` | 검색어를 만들고 웹 검색 결과에서 핵심 정보를 추출 | `gpt-4o-mini` |
| `collect_search_results_node` | 병렬 검색이 모두 끝나기를 기다림 | 없음 |
| `think_node` | 검색 결과를 분석하고 정리(선택) | `gpt-4o-mini` |
| `response_node` | 출처를 붙인 Markdown 답변 작성 | `gpt-4o` |

## 환경 설정

OpenAI와 Tavily의 API 키가 필요하다. 자세한 환경 설정은 [Environment Setup](https://wikidocs.net/257836)에 있다. [`langchain-opentutorial`](https://github.com/LangChain-OpenTutorial/langchain-opentutorial-pypi)은 튜토리얼 공통 설정을 모은 패키지이다.

```python
%pip install langchain-opentutorial
```

```python
# Set environment variables
from langchain_opentutorial import set_env

set_env(
    {
        "OPENAI_API_KEY": "",
        "LANGCHAIN_API_KEY": "",
        "LANGCHAIN_TRACING_V2": "true",
        "LANGCHAIN_ENDPOINT": "https://api.smith.langchain.com",
        "LANGCHAIN_PROJECT": "COT-based-smart-websearch",
        "TAVILY_API_KEY": "",
    }
)
```

```python
# import for asynchronous tasks
import asyncio
import nest_asyncio

nest_asyncio.apply()
```

## 데이터 모델

모델의 출력을 `Pydantic` 클래스로 받아 노드 사이의 형식을 고정한다. `TaskStep`은 단계 하나, `SearchResultData`는 검색 결과, `FinalResponse`는 답변과 참고 문헌이다.

```python
from pydantic import BaseModel, Field
from typing import Literal
from langchain.tools import tool
from typing import List, Optional, Annotated
from langgraph.graph import MessagesState
import operator
from typing_extensions import TypedDict
from pprint import pprint
from IPython.display import Markdown, display


class TaskStep(BaseModel):
    """
    Model for a task step in the research process
    Types:
      - "search": Retrieve raw information from the web
      - "think": (Optional) Further analyze or refine extracted data from search
      - "respond": Generate the final answer
    """

    id: str = Field(description="Unique identifier for the step")
    description: str = Field(
        description='Step description, e.g., "Search for latest AI news"'
    )
    status: Literal["pending", "completed"] = Field(
        description='Step status: "pending" or "completed"'
    )
    type: Literal["search", "think", "respond"] = Field(
        description='Step type: "search", "think", or "respond"'
    )


class TaskSteps(BaseModel):
    """
    Schema for a list of task steps
    """

    steps: List[TaskStep] = Field(description="List of task steps")


class SearchQueries(BaseModel):
    """
    Schema for search queries
    """

    search_queries: list = Field(
        description="List of Queries that are optimized for web search. Must contain at least 1 and at most 3 queries."
    )


class KeyInformation(BaseModel):
    """
    Schema for extracted key information from a search result.
    """

    title: str = Field(..., description="The title of the search result")
    key_information: Optional[str] = Field(
        None, description="Extracted key information with inline citations"
    )
    source_url: str = Field(..., description="The source URL of the search result")


class SearchResultData(BaseModel):
    """
    Schema for storing structured search results from Web Search.
    """

    query: str = Field(..., description="The search query that produced this result")
    results: List[KeyInformation] = Field(
        ..., description="Extracted information from search results"
    )


class Reference(BaseModel):
    """
    Schema for a reference
    """

    citation_id: int = Field(description="The citation id starting from 1")
    title: str = Field(description="The title of the reference")
    url: str = Field(description="The url of the reference")


class FinalResponse(BaseModel):
    """
    Schema for the final response
    """

    markdown: str = Field(
        description="The markdown formatted final response with inline citations. If you add any headings, make sure to start at level (##)"
    )
    references: list[Reference] = Field(description="A list of references")
```

## 상태

상태는 두 종류로 나눈다. `AgentState`는 전체 흐름을, `WorkerState`는 노드 하나가 맡은 단계를 담는다. `operator.add`를 붙인 필드는 노드가 반환한 값이 기존 리스트 뒤에 더해진다. 병렬 검색 노드 여러 개가 결과를 덮어쓰지 않고 모을 수 있는 이유이다.

```python
class AgentState(MessagesState):
    """
    The state of the agent.
    Contains the steps, search result, think result, and answer.
    """

    steps: Annotated[list, operator.add]
    search_result: Annotated[list, operator.add]
    think_result: Annotated[list, operator.add]
    answer: Optional[str]


class WorkerState(TypedDict):
    """
    The state of the worker.
    Contains the steps and the current step.
    """

    steps: Annotated[list, operator.add]
    current_step: TaskStep
    final_search_result: list
```

## 모델과 검색 도구

계획과 최종 답변에는 `gpt-4o`를, 검색어 생성과 요약에는 `gpt-4o-mini`를 써서 비용과 속도를 맞춘다.

```python
from langchain_openai import ChatOpenAI

smart_model = ChatOpenAI(model="gpt-4o", temperature=0.5)
fast_model = ChatOpenAI(model="gpt-4o-mini", temperature=0.5)
```

```python
from langchain_community.tools import TavilySearchResults

# Initialize Tavily search tool
tavily = TavilySearchResults(
    max_results=3,
    search_depth="advanced",
    include_answer=True,
    include_raw_content=True,
    include_images=False,
)
```

## 노드 구현

### 계획

```python
from datetime import datetime
from langchain_core.messages import HumanMessage, SystemMessage
from langchain_core.runnables import RunnableConfig


async def plan_steps_node(state: AgentState, config: RunnableConfig):
    """
    Generate a plan of steps for the research process.
    The plan should include steps of type "search", and "respond".
    Optionally, a "think" step may be included if further analysis is desired.
    """
    instructions = f"""
You are an assistant specialized in breaking down complex queries into actionable steps.

Generate a plan of steps to find the answer to the user's query.
If the query is simple, you may directly create one "respond" step.

Divide the query into the following steps:
- First, create one or more "search" steps to retrieve raw information from the web.
- Optionally, create a "think" step to analyze the extracted data further.
- Finally, create a "respond" step to generate the final answer in markdown format.

Current date: {datetime.now().strftime("%Y-%m-%d")}.
"""
    response = await smart_model.with_structured_output(TaskSteps).ainvoke(
        [
            SystemMessage(content=instructions),
            HumanMessage(
                content=state["messages"][0].content,
            ),
        ],
        config,
    )
    print(f"🤖 Plan:")
    pprint(response.steps)
    return {"steps": response.steps}
```

### 검색

단계 설명으로 검색어를 1~3개 만들고 `asyncio.gather`로 동시에 검색한다. 결과마다 핵심 정보를 뽑아 출처 URL과 함께 저장한다.

```python
import json
from datetime import datetime
from langchain_core.messages import SystemMessage, HumanMessage
from typing import List


async def search_node(state: WorkerState, config) -> dict:
    """
    Search node for the research process.

    1. Generate multiple search queries for the current step.
    2. For each query, asynchronously invoke the Tavily search tool and extract key information.
    3. Store the aggregated search results into current_step.data.
    """
    current_step = state.get("current_step")

    # Step 1: Generate multiple search queries
    system_instructions = f"""
You are an AI assistant specialized in generating search queries.
Based on the following step description, generate multiple relevant search queries.
Current date: {datetime.now().strftime("%Y-%m-%d")}.
"""
    human_instructions = f"Current step: {current_step.description}"

    response = await fast_model.with_structured_output(SearchQueries).ainvoke(
        [
            SystemMessage(content=system_instructions),
            HumanMessage(content=human_instructions),
        ],
        config,
    )
    search_queries: List[str] = response.search_queries

    # Step 2: Perform Tavily search and extract key information
    async def search_and_extract(query: str):
        print(f"🔎 Searching Query: {query}")
        result = await tavily.ainvoke(query)
        system_instructions_extract = """
You are an AI trained to extract key information from web search results.
Your task is to summarize the most relevant facts concisely.
Do NOT provide opinions or unnecessary details.
Format the result with inline citations like this: "Key fact[1]."
If the content is irrelevant, return only "irrelevant".
"""
        human_instructions_extract = f"""
Search Query: {query}

The following search result is provided:
{json.dumps(result, indent=2, ensure_ascii=False)}

Extract key information in the format:
- Title: <title>
- Key Information: <concise summary with inline citations>
- Source URL: <url>

If the result is irrelevant, return "irrelevant".
"""

        extract_result = await fast_model.with_structured_output(
            SearchResultData
        ).ainvoke(
            [
                SystemMessage(content=system_instructions_extract),
                HumanMessage(content=human_instructions_extract),
            ],
            config,
        )

        return extract_result

    # Step 3: Execute search queries concurrently
    search_tasks = [search_and_extract(query) for query in search_queries]
    aggregated_search_results: List[SearchResultData] = await asyncio.gather(
        *search_tasks
    )

    # Store the extracted search results
    search_result = [
        {
            "step_id": current_step.id,
            "search_result": [
                result.model_dump() for result in aggregated_search_results
            ],
        }
    ]

    return {"search_result": search_result}
```

### 검색 결과 수집

병렬 실행한 검색이 모두 끝나는 지점을 만들기 위한 노드이다. 새로 더할 값이 없으므로 빈 딕셔너리를 반환한다. 여기서 `state`를 반환하면 `operator.add` 필드가 기존 값에 한 번 더 더해져 최종 프롬프트에 검색 결과가 두 번 들어간다.

```python
async def collect_search_results_node(
    state: AgentState, config: RunnableConfig
) -> dict:
    """
    Collection node for the search process.

    This node simply waits for all search results to be aggregated and returns no update.
    It does not perform any additional processing.
    """
    return {}
```

### 분석

질문이 복잡하면 계획에 `think` 단계가 들어가고, 모인 검색 결과를 답변 전에 정리한다.

```python
async def think_node(state: WorkerState, config: RunnableConfig):
    """
    Process extracted information for further analysis.
    This node is executed if there is a pending "think" step.
    """
    current_step = state.get("current_step")

    # System and Human Instructions
    system_instructions = """
You are an advanced reasoning AI designed to analyze and refine information.
Carefully evaluate the provided data to enhance its clarity and completeness.
Focus on refining the information relevant to the given objective.
"""

    human_instructions = f"""
Objective: {current_step.description}

Based on the extracted data:

Search Results:
{state['final_search_result']}

Please analyze and refine this information to make it more useful for answering the final query.
"""

    response = await fast_model.ainvoke(
        [
            SystemMessage(content=system_instructions),
            HumanMessage(content=human_instructions),
        ],
        config,
    )
    print(f"🧠 Think Result:")

    # Display the think result
    result_for_dislay = (
        response.content[:1000] + "\n\n...output cut to prevent excessive output..."
        if len(response.content) > 1000
        else response.content
    )
    display(Markdown(result_for_dislay))
    # Store thought result
    think_result = [{"step_id": current_step.id, "think_result": response.content}]

    return {"think_result": think_result}
```

### 응답

```python
async def response_node(state: AgentState, config: RunnableConfig):
    """
    This node compiles all intermediate data (steps, search results, think results)
    into a final answer. The answer is formatted in Markdown, including inline
    citations pointing to references at the bottom.

    1. system_instructions: Provides a template for how the final answer
       should look, with examples of inline citations.
    2. human_instructions: Provides user context (query) and any relevant
       steps or data collected throughout the workflow.

    The node uses the 'smart_model' (gpt-4o) with structured output to produce
    a FinalResponse object, which contains both Markdown text and a list of
    references.
    """

    # System instructions for formatting the final answer
    system_instructions = """
You are an AI assistant tasked with producing a comprehensive final answer in Markdown format.
Your goal is to clearly address the user's original query by synthesizing all relevant steps.

Instructions:
1. Use inline citations, referencing a separate list of references at the bottom of the output.
2. If you need to include headings, start at (##) to avoid overshadowing existing documentation levels.
3. Write succinctly and accurately, ensuring any claims are supported by the references.
4. Example inline citation usage:
    This is a sentence with a reference to a source[1] and another reference[2].
    [1]: [Title of Source 1](http://example.com/source1)
    [2]: [Title of Source 2](http://example.com/source2)
"""

    # Human instructions that provide specific context (query, steps, results, etc.)
    human_instructions = f"""
User Query: {state["messages"][0].content}

Steps completed to answer user query:
{state["steps"]}

Search Results:
{state["search_result"]}

Think Results:
{state["think_result"]}
    """

    # Invoke the smart model to produce structured output (FinalResponse)
    response = await smart_model.with_structured_output(FinalResponse).ainvoke(
        [
            SystemMessage(content=system_instructions),
            HumanMessage(content=human_instructions),
        ],
        config,
    )

    # Print the final Markdown answer
    print(f"📝 Final Response:")
    display(Markdown(response.markdown))
    print()
    print("References:\n")
    for ref in response.references:
        print(f"[{ref.citation_id}] {ref.title}\n    {ref.url}\n")

    # Return the structured FinalResponse object as "answer"
    return {"answer": response}
```

## 라우팅과 그래프 구성

라우터는 남은 검색 단계가 있으면 `Send`로 단계마다 `search_node`를 하나씩 동시에 실행한다. 검색이 없으면 분석, 응답 순서로 넘어간다.

```python
from langgraph.constants import Send
from langgraph.graph import END


def task_router(state):
    """
    Route to the appropriate node based on the pending step type.
    - If a pending "search" step exists, dispatch it (via Send) so that search_node
      executes and then flows automatically into extraction_node.
    - Else if a pending "think" step exists, route to think_node.
    - Else if a pending "respond" step exists, route to response_node.
    - If no pending steps remain, return END.
    """
    steps_list = state.get("steps", [])

    pending_search = [
        step
        for step in steps_list
        if step.status == "pending" and step.type == "search"
    ]
    if pending_search:
        for step in pending_search:
            step.status = "completed"  # Update status before dispatching
        return [
            Send("search_node", {"steps": steps_list, "current_step": step})
            for step in pending_search
        ]
    else:
        for step in steps_list:
            if step.status == "pending":
                if step.type == "think":
                    step.status = "completed"
                    return Send(
                        "think_node",
                        {
                            "steps": steps_list,
                            "current_step": step,
                            "final_search_result": state.get("search_result", []),
                        },
                    )
                elif step.type == "respond":
                    return "response_node"
    return END
```

```python
from langgraph.graph import StateGraph
from langgraph.checkpoint.memory import MemorySaver

workflow = StateGraph(AgentState)

# Define nodes
workflow.add_node("plan_steps_node", plan_steps_node)
workflow.add_node("search_node", search_node)
workflow.add_node("collect_search_results_node", collect_search_results_node)
workflow.add_node("think_node", think_node)
workflow.add_node("response_node", response_node)

# Set entry point
workflow.set_entry_point("plan_steps_node")

# After planning, route according to pending step types.
workflow.add_conditional_edges(
    "plan_steps_node", task_router, ["search_node", "think_node", "response_node"]
)

# Search node flows into collect_search_results_node
workflow.add_edge("search_node", "collect_search_results_node")

# Ensure search_node automatically flows back into task_router
workflow.add_conditional_edges(
    "collect_search_results_node", task_router, ["think_node", "response_node"]
)

# If a think step exists, it flows to the response node.
workflow.add_edge("think_node", "response_node")

# Response node marks the end.
workflow.add_edge("response_node", END)

# Compile the workflow
memory = MemorySaver()
graph = workflow.compile(checkpointer=memory)
```

`think_node` 다음은 항상 `response_node`이므로 계획에 분석 단계가 둘 이상 있어도 첫 번째만 실행된다. 여러 번 분석하려면 이 간선을 조건부로 바꿔야 한다.

## 실행

```python
# Configuration
config = {
    "configurable": {
        "thread_id": 1,  # temporary thread ID for testing
    },
}

inputs = AgentState(
    messages=[
        HumanMessage(
            content="How did the implementation of artificial intelligence in supply chain management during the COVID-19 pandemic impact global trade efficiency, and what are the current trends and future projections for AI-driven supply chains in the next decade?"
        )
    ],
    steps=[],
    answer=None,
)
```

원본 노트북은 노드가 바뀔 때마다 이름을 출력하는 스트리밍 함수를 쓴다. 결과만 필요하면 다음과 같이 실행한다.

```python
result = await graph.ainvoke(inputs, config=config)
print(result["answer"].markdown)

for ref in result["answer"].references:
    print(f"[{ref.citation_id}] {ref.title}\n    {ref.url}\n")
```

`plan_steps_node`는 질문을 5단계로 나눴다. 설명은 줄여 옮긴다.

| 단계 | 종류 | 내용 |
|---|---|---|
| step1 | search | 코로나19 시기 공급망 관리에서 AI가 세계 무역 효율에 준 영향 |
| step2 | search | AI 기반 공급망의 현재 동향 |
| step3 | search | 향후 10년의 공급망 AI 전망 |
| step4 | think | 수집한 정보를 분석해 영향과 동향을 정리 |
| step5 | respond | 영향, 동향, 전망을 요약해 응답 |

검색 단계 3개가 검색어를 3개씩 만들어 모두 9번 검색했다. 검색어는 다음과 같다.

```text
🔎 Searching Query: current trends in AI-driven supply chains 2025
🔎 Searching Query: latest developments in AI supply chain management
🔎 Searching Query: impact of AI on supply chain efficiency 2025
🔎 Searching Query: future projections of AI in supply chain management 2035
🔎 Searching Query: impact of artificial intelligence on supply chain management next decade
🔎 Searching Query: AI trends in supply chain management 2025 to 2035
🔎 Searching Query: impact of AI on supply chain management COVID-19
🔎 Searching Query: AI in supply chain management global trade efficiency during pandemic
🔎 Searching Query: studies on AI effects in supply chains during COVID-19
```

최종 답변은 팬데믹의 영향, 2025년 동향, 2035년 전망으로 나뉘고 참고 문헌 12개가 붙었다. 전망의 한 항목과 그 출처는 다음과 같다.

```text
1. **Hyperconnected Supply Chains**: By 2035, supply chains are expected to be directed by artificial superintelligence, utilizing deep learning and swarm coordination algorithms. This will lead to decentralized networks supported by blockchain protocols, enhancing tracking and coordination[10].

[10] Supply Chains Chain Management 2035 and Beyond
    https://www.linkedin.com/pulse/supply-chains-chain-management-2035-beyond-mark-vernall-3bi2c
```

인용 형식은 갖췄지만 단정적인 전망의 근거가 LinkedIn 글 한 편이다. 참고 문헌에는 Emerald의 학술 논문과 기업 블로그, [스폰서 콘텐츠](https://www.bioprocessintl.com/sponsored-content/the-role-of-artificial-intelligence-in-managing-postpandemic-supply-chain-risks)가 같은 비중으로 섞여 있다. 출처가 있다는 것만으로 답변을 믿을 수 없으므로, 도메인을 제한하거나 출처 유형을 평가하는 단계를 두는 편이 안전하다.

## 적용할 때 주의할 점

- `plan_steps_node`와 `response_node`는 `messages[0]`만 읽고 `steps`는 계속 누적된다. 같은 `thread_id`로 이어서 물어도 첫 질문에 답하므로, 질문마다 새 `thread_id`를 써야 한다.
- 계획은 한 번만 세운다. 검색 결과가 부족해도 다시 계획하거나 추가로 검색하지 않는다.

> [!note] 2026년 12월 기준
> LangGraph 1.x에서 `langgraph.constants`의 `Send`는 deprecated 경고가 나오므로 `langgraph.types`에서 가져온다. `TavilySearchResults`가 있는 `langchain-community`는 [유지보수가 끝나 가므로](https://github.com/langchain-ai/langchain-community/issues/674), 새 코드에서는 [`langchain-tavily`](https://docs.langchain.com/oss/python/integrations/tools/tavily_search) 패키지의 `TavilySearch`를 쓴다.

## 참고 자료

- [Language Agent Tree Search Unifies Reasoning Acting and Planning in Language Models](https://arxiv.org/abs/2310.04406)
- [Building (and Breaking) WebLangChain](https://blog.langchain.dev/weblangchain/)
- [Plan-and-Execute Agents](https://blog.langchain.dev/planning-agents/)
- [CopilotKit](https://github.com/CopilotKit/CopilotKit)
