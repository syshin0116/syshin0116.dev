---
title: LangChain Open Tutorial - 대화 메모리 관리 시스템
date: 2025-02-01
tags:
- langchain
- conversation-memory
- chatbot
- memory-management
- tutorial
- rag
draft: false
enableToc: true
description: "LangGraph의 체크포인터와 스토어로 단기, 장기 메모리를 관리하는 챗봇을 만들고, 저장한 메모리가 프롬프트에 들어가는 과정을 확인한다."
summary: "LangChain Open Tutorial에서 작성한 대화 메모리 관리 튜토리얼을 정리한 글이다. 단기 메모리는 스레드별 체크포인터에, 장기 메모리는 사용자별 스토어에 저장한다. 모델이 upsert_memory 도구로 기억할 내용을 고르고, call_model이 저장된 메모리를 시스템 프롬프트에 넣는다. 장기 메모리를 제대로 시험하려면 새 스레드에서 질문해야 하며, 유사도 검색에는 스토어 인덱스 설정이 필요하다."
published: 2025-02-01
modified: 2026-12-26
---
LangGraph로 사용자를 기억하는 챗봇을 만든다. 한 대화 안의 맥락은 체크포인터가 스레드별로 저장하고, 대화가 바뀌어도 남아야 할 정보는 스토어가 사용자별로 저장한다. 기억할 내용은 모델이 `upsert_memory` 도구를 호출해 고르고, 다음 응답부터 저장된 메모리가 시스템 프롬프트에 들어간다.

LangChain Open Tutorial에 영어로 작성한 노트북을 줄인 글이다. 전체 셀과 출력은 [GitHub 원본 노트북](https://github.com/LangChain-OpenTutorial/LangChain-OpenTutorial/blob/main/19-Cookbook/05-AIMemoryManagementSystem/09-ConversationMemoryManagementSystem.ipynb)과 [Colab](https://colab.research.google.com/github/LangChain-OpenTutorial/LangChain-OpenTutorial/blob/main/19-Cookbook/05-AIMemoryManagementSystem/09-ConversationMemoryManagementSystem.ipynb)에 있다.

- 작성: [syshin0116](https://github.com/syshin0116)
- 소속 프로젝트: [LangChain Open Tutorial](https://github.com/LangChain-OpenTutorial/LangChain-OpenTutorial)

## 단기 메모리와 장기 메모리의 차이

| 종류 | 범위 | 저장하는 내용 | LangGraph 구성 요소 |
|---|---|---|---|
| 단기 메모리 | 스레드(대화) 하나 | 최근 메시지, 업로드한 파일, 검색한 문서 등 대화 상태 | 체크포인터 |
| 장기 메모리 | 여러 스레드와 세션 | 사용자 선호, 주요 사실, 진행 상황 | 스토어 |

체크포인터는 단계마다 그래프 상태를 저장한다. 오류가 나면 이전 체크포인트에서 다시 시작할 수 있고, 사람의 검토를 기다리며 멈추거나 과거 상태로 돌아가 다른 경로를 시험할 수도 있다. 저장소는 메모리, SQLite, Postgres 중에서 고르며 각각 `MemorySaver`, `SqliteSaver`, `PostgresSaver`를 쓴다.

장기 메모리를 운영하려면 다음을 함께 설계해야 한다.

- 확장성: 사용자와 기록이 늘어도 관련 메모리를 빠르게 찾아야 한다.
- 관련성: 과거 정보가 모두 매번 필요하지는 않으므로 관련 없는 내용을 걸러야 한다.
- 개인정보: 민감한 정보의 저장과 처리는 개인정보 규정을 따라야 한다.

## 그래프 구조

`call_model`이 도구를 호출하면 `store_memory`가 메모리를 저장하고 다시 `call_model`로 돌아가 답변을 만든다. 도구 호출이 없으면 끝난다.

```mermaid
flowchart TB
    S([시작]) --> C[call_model: 메모리 검색 후 LLM 호출]
    C -->|도구 호출 있음| M[store_memory: 메모리 저장]
    M --> C
    C -->|도구 호출 없음| E([끝])
    DB[(스토어)] -.->|기존 메모리| C
    M -.->|새 메모리| DB
```

## 환경 설정

OpenAI API 키가 필요하다. 자세한 환경 설정은 [Environment Setup](https://wikidocs.net/257836)에 있다. [`langchain-opentutorial`](https://github.com/LangChain-OpenTutorial/langchain-opentutorial-pypi)은 튜토리얼 공통 설정을 모은 패키지이다.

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
        "LANGCHAIN_PROJECT": "ConversationMemoryManagementSystem",
    }
)
```

```python
# import for asynchronous tasks
import asyncio
import nest_asyncio

nest_asyncio.apply()
```

## 프롬프트와 실행 설정

시스템 프롬프트의 `{user_info}` 자리에 저장된 메모리가 들어간다.

```python
# Define simple system prompt template used by the chatbot.
SYSTEM_PROMPT = """You are a helpful and friendly chatbot. Get to know the user! \
Ask questions! Be spontaneous!
{user_info}

System Time: {time}"""
```

`Configuration`은 사용자 ID, 모델 이름, 시스템 프롬프트를 실행 시점에 받는다.

```python
import os
from dataclasses import dataclass, field, fields
from typing import Any, Optional

from langchain_core.runnables import RunnableConfig
from typing_extensions import Annotated


# Define the Configuration class to handle runtime settings, including user ID, model name, and system prompt
@dataclass(kw_only=True)
class Configuration:
    """Main configuration class for the memory graph system."""

    user_id: str = "default"
    """The ID of the user to remember in the conversation."""
    model: Annotated[str, {"__template_metadata__": {"kind": "llm"}}] = field(
        default="openai/gpt-4o",
        metadata={
            "description": "The name of the language model to use for the agent. "
            "Should be in the form: provider/model-name."
        },
    )
    system_prompt: str = SYSTEM_PROMPT

    @classmethod
    def from_runnable_config(
        cls, config: Optional[RunnableConfig] = None
    ) -> "Configuration":
        """Create a Configuration instance from a RunnableConfig."""
        configurable = (
            config["configurable"] if config and "configurable" in config else {}
        )
        values: dict[str, Any] = {
            f.name: os.environ.get(f.name.upper(), configurable.get(f.name))
            for f in fields(cls)
            if f.init
        }

        return cls(**{k: v for k, v in values.items() if v})
```

같은 이름의 환경 변수가 있으면 실행 설정보다 먼저 쓴다. `USER_ID`나 `MODEL`이 셸에 설정되어 있으면 모든 사용자가 같은 값을 쓰게 되므로 주의한다.

## 모델과 상태

모델 이름은 호출할 때 `Configuration`에서 받으므로 여기서는 비워 둔다.

```python
# Import and initialize the OpenAI-based LLM
from langchain.chat_models import init_chat_model

llm = init_chat_model()
```

```python
from langchain_core.messages import AnyMessage
from langgraph.graph import add_messages
from typing_extensions import Annotated
from dataclasses import dataclass


# Define the State class to store the list of messages in the conversation
@dataclass(kw_only=True)
class State:
    """Main graph state."""

    messages: Annotated[list[AnyMessage], add_messages]
    """The messages in the conversation."""
```

`openai/gpt-4o` 형식의 이름은 제공사와 모델로 나눠 전달한다.

```python
# Define a utility function to split model provider and model name from a string
def split_model_and_provider(fully_specified_name: str) -> dict:
    """Initialize the configured chat model."""
    if "/" in fully_specified_name:
        provider, model = fully_specified_name.split("/", maxsplit=1)
    else:
        provider = None
        model = fully_specified_name
    return {"model": model, "model_provider": provider}
```

원본 노트북은 제공사를 `provider` 키로 반환하지만, `init_chat_model`이 받는 키는 [`model_provider`](https://reference.langchain.com/python/langchain/chat_models/)이다. `gpt-4o`는 이름으로 제공사를 추론하므로 원본도 동작하지만, 다른 모델로 바꿀 때를 위해 키를 고쳤다.

## 메모리 저장 도구

모델이 호출할 도구이다. 기존 메모리와 충돌하면 `memory_id`를 받아 덮어쓴다. `config`와 `store`는 `InjectedToolArg`로 표시해 모델에 보이지 않고 실행할 때 넣는다.

```python
import uuid
from typing import Annotated, Optional

from langchain_core.runnables import RunnableConfig
from langchain_core.tools import InjectedToolArg
from langgraph.store.base import BaseStore


# Define a function to upsert (create or update) memory in the database
async def upsert_memory(
    content: str,
    context: str,
    *,
    memory_id: Optional[uuid.UUID] = None,
    config: Annotated[RunnableConfig, InjectedToolArg],
    store: Annotated[BaseStore, InjectedToolArg],
):
    """Upsert a memory in the database.

    If a memory conflicts with an existing one, then just UPDATE the
    existing one by passing in memory_id - don't create two memories
    that are the same. If the user corrects a memory, UPDATE it.

    Args:
        content: The main content of the memory. For example:
            "User expressed interest in learning about French."
        context: Additional context for the memory. For example:
            "This was mentioned while discussing career options in Europe."
        memory_id: ONLY PROVIDE IF UPDATING AN EXISTING MEMORY.
        The memory to overwrite.
    """
    mem_id = memory_id or uuid.uuid4()
    user_id = Configuration.from_runnable_config(config).user_id
    await store.aput(
        ("memories", user_id),
        key=str(mem_id),
        value={"content": content, "context": context},
    )
    return f"Stored memory {mem_id}"
```

메모리는 `("memories", user_id)` 네임스페이스에 저장된다. 스레드 ID가 들어가지 않으므로 같은 사용자의 다른 대화에서도 읽을 수 있다.

## 노드와 분기

`call_model`은 최근 메시지 3개로 메모리를 최대 10개 찾아 시스템 프롬프트에 넣고 LLM을 호출한다.

```python
from datetime import datetime
from langgraph.graph import StateGraph, START, END
from langchain_core.runnables import RunnableConfig
from langgraph.store.base import BaseStore


# Define function to process the user's state and update memory based on conversation context
async def call_model(state: State, config: RunnableConfig, *, store: BaseStore) -> dict:
    """Extract the user's state from the conversation and update the memory."""
    configurable = Configuration.from_runnable_config(config)

    # Retrieve the most recent memories for context
    memories = await store.asearch(
        ("memories", configurable.user_id),
        query=str([m.content for m in state.messages[-3:]]),
        limit=10,
    )

    # Format memories for inclusion in the prompt
    formatted = "\n".join(
        f"[{mem.key}]: {mem.value} (similarity: {mem.score})" for mem in memories
    )
    if formatted:
        formatted = f"""
<memories>
{formatted}
</memories>"""

    # Prepare the system prompt with user memories and current time
    sys = configurable.system_prompt.format(
        user_info=formatted, time=datetime.now().isoformat()
    )
    print("system_msg:", sys)

    # Invoke the language model with the prepared prompt and tools
    msg = await llm.bind_tools([upsert_memory]).ainvoke(
        [{"role": "system", "content": sys}, *state.messages],
        {"configurable": split_model_and_provider(configurable.model)},
    )
    return {"messages": [msg]}
```

`store_memory`는 모델이 요청한 도구 호출을 동시에 실행하고 결과를 도구 메시지로 돌려준다.

```python
# Define function to process tool calls and store memories in the memory store
async def store_memory(state: State, config: RunnableConfig, *, store: BaseStore):
    # Extract tool calls from the last message
    tool_calls = state.messages[-1].tool_calls

    # Concurrently execute all upsert_memory calls
    saved_memories = await asyncio.gather(
        *(upsert_memory(**tc["args"], config=config, store=store) for tc in tool_calls)
    )

    # Format the results of memory storage operations
    results = [
        {
            "role": "tool",
            "content": mem,
            "tool_call_id": tc["id"],
        }
        for tc, mem in zip(tool_calls, saved_memories)
    ]
    return {"messages": results}
```

마지막 메시지에 도구 호출이 있으면 저장하고, 없으면 끝낸다.

```python
# Define a function to determine the next step in the conversation flow
def route_message(state: State):
    """Determine the next step based on the presence of tool calls."""
    msg = state.messages[-1]
    if msg.tool_calls:
        # Route to store_memory if there are tool calls
        return "store_memory"
    # Otherwise, finish
    return END
```

## 그래프 구성과 실행

```python
# Initialize and define the StateGraph, specifying nodes and edges for conversation flow
builder = StateGraph(State, config_schema=Configuration)

# Define the flow of the memory extraction process
builder.add_node(call_model)
builder.add_edge("__start__", "call_model")
builder.add_node(store_memory)
builder.add_conditional_edges("call_model", route_message, ["store_memory", END])
# Route back to the model after storing memories so that it can respond
builder.add_edge("store_memory", "call_model")
graph = builder.compile()
graph.name = "MemoryAgent"
```

스토어와 체크포인터를 연결해 다시 컴파일한다.

```python
from langgraph.checkpoint.memory import MemorySaver
from langgraph.store.memory import InMemoryStore

# Initialize an in-memory store and compile the graph with a memory saver checkpoint
mem_store = InMemoryStore()

graph = builder.compile(store=mem_store, checkpointer=MemorySaver())
user_id = "test-user"  # temporary user ID for testing
config = {
    "configurable": {
        "thread_id": 1,  # temporary thread ID for testing
    },
    "user_id": user_id,
}
```

`MemorySaver`와 `InMemoryStore`는 프로세스가 끝나면 사라진다. 운영 환경에서는 데이터베이스를 쓰는 체크포인터와 스토어로 바꿔야 한다.

```python
# Prepare a sample conversation to test the memory agent

conversation = [
    "Hello, I'm Charlie. I work as a software engineer and I'm passionate about AI. Remember this.",
    "I specialize in machine learning algorithms and I'm currently working on a project involving natural language processing.",
    "My main goal is to improve sentiment analysis accuracy in multi-lingual texts. It's challenging but exciting.",
    "We've made some progress using transformer models, but we're still working on handling context and idioms across languages.",
    "Chinese and English have been the most challenging pair so far due to their vast differences in structure and cultural contexts.",
]
```

```python
# Process each message in the conversation asynchronously using the compiled graph
for content in conversation:
    async for chunk in graph.astream(
        {"messages": [("user", content)]},
        config=config,
        stream_mode="values",
    ):
        chunk["messages"][-1].pretty_print()
```

첫 메시지를 처리하는 과정만 옮긴다. 저장하기 전에는 시스템 프롬프트에 메모리가 없고, 저장한 뒤 다시 호출할 때는 `<memories>`가 들어간다.

```text
Hello, I'm Charlie. I work as a software engineer and I'm passionate about AI. Remember this.
system_msg: You are a helpful and friendly chatbot. Get to know the user! Ask questions! Be spontaneous!
...
Tool Calls:
  upsert_memory (call_f3b7nFwOGZZtCzSfqcRyUqVo)
  Args:
    content: Charlie is a software engineer and passionate about AI.
    context: Charlie introduced themselves and shared their profession and interest.

Stored memory 83b21302-d28d-4a7d-b0a9-45f6ab790e37
system_msg: You are a helpful and friendly chatbot. Get to know the user! Ask questions! Be spontaneous!

<memories>
[83b21302-d28d-4a7d-b0a9-45f6ab790e37]: {'content': 'Charlie is a software engineer and passionate about AI.', 'context': 'Charlie introduced themselves and shared their profession and interest.'} (similarity: None)
</memories>
...
Hello Charlie! It's great to meet you. I've noted that you're a software engineer with a passion for AI. What kind of AI projects are you working on or interested in?
```

## 저장된 메모리 확인

```python
from pprint import pprint

# Search and check stored memories for the user
namespace = ("memories", user_id)
memories = mem_store.search(namespace)
pprint(memories)
```

메시지 5개를 보냈지만 저장된 메모리는 3개이다.

| 순서 | 저장된 `content` |
|---|---|
| 1 | Charlie is a software engineer and passionate about AI. |
| 2 | Charlie specializes in machine learning algorithms and is currently working on a project involving natural language processing. |
| 3 | Charlie's main goal in their current project is to improve sentiment analysis accuracy in multi-lingual texts. |

transformer 모델을 쓴다는 네 번째 메시지와 중국어, 영어 쌍이 어렵다는 다섯 번째 메시지에서는 모델이 도구를 호출하지 않았다. 저장 여부를 모델이 정하므로 꼭 남겨야 할 정보가 있다면 프롬프트에 저장 기준을 적거나 별도 추출 단계를 두어야 한다.

## 기억 회상 시험

원본 노트북은 같은 스레드에서 이름을 묻는다.

```python
# Test memory recall by asking a question. Notice the memory the agent recalls.
async for chunk in graph.astream(
    {"messages": [("user", "Whats my name?")]},
    config=config,
    stream_mode="values",
):
    chunk["messages"][-1].pretty_print()
```

응답은 `Your name is Charlie.`이다. 다만 `thread_id`가 같아 첫 메시지가 대화 이력에 그대로 있으므로, 이 결과만으로는 장기 메모리가 동작했다고 볼 수 없다. 새 스레드에서 물으면 이력 없이 스토어의 메모리만 전달된다.

```python
new_thread = {
    "configurable": {"thread_id": 2},
    "user_id": user_id,
}

async for chunk in graph.astream(
    {"messages": [("user", "Whats my name?")]},
    config=new_thread,
    stream_mode="values",
):
    chunk["messages"][-1].pretty_print()
```

## 유사도 검색을 위한 인덱스 설정

앞의 출력에서 메모리마다 `similarity: None`이 붙은 이유는 `InMemoryStore()`에 임베딩 인덱스를 설정하지 않았기 때문이다. 이 상태에서는 `query`를 넘겨도 순위에 반영되지 않는다. 메모리가 `limit`인 10개를 넘으면 질문과 관련 있는 메모리가 빠질 수 있다. [LangGraph 문서](https://docs.langchain.com/oss/python/langgraph/add-memory)의 방법대로 인덱스를 설정하면 유사도 순으로 찾는다.

```python
from langchain.embeddings import init_embeddings

mem_store = InMemoryStore(
    index={
        "embed": init_embeddings("openai:text-embedding-3-small"),
        "dims": 1536,
    }
)

# 새 스토어를 쓰도록 그래프를 다시 컴파일한다
graph = builder.compile(store=mem_store, checkpointer=MemorySaver())
```

새 스토어는 비어 있고 체크포인터도 새로 만들었으므로, 앞의 대화를 다시 실행해 메모리를 저장한 뒤 질문해야 한다.

> [!note] 2026년 12월 기준
> 위 코드는 LangGraph 1.x에서도 실행되지만 `StateGraph(config_schema=...)`는 deprecated 경고가 나오며 2.0에서 제거될 예정이다. 새 코드에서는 `context_schema`를 쓰고 노드에서 `Runtime`의 `context`로 `user_id`를 읽는 [현재 문서의 방식](https://docs.langchain.com/oss/python/langgraph/add-memory)을 따른다.

## 참고 자료

- [LangGraph: What is memory](https://langchain-ai.github.io/langgraph/concepts/memory/#what-is-memory)
- [LangChain: memory-template](https://github.com/langchain-ai/memory-template)
- [LangChain: memory-agent](https://github.com/langchain-ai/memory-agent)
