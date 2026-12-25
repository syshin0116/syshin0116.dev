---
title: Agent 사용 RAG+Tavily
date: 2024-05-05
tags:
- rag
- agent
- langchain
- tavily
- llm
- pdf-search
- Information-Retrieval
draft: false
enableToc: true
description: "LangChain Agent에 PDF 검색과 Tavily 웹 검색을 도구로 붙여, 질문에 따라 검색할 곳을 모델이 고르게 하는 RAG 구현을 정리한다."
summary: "Agent 기반 RAG는 모델이 질문을 보고 PDF 검색과 웹 검색 중 쓸 도구를 고른다. 매번 한 번 검색하고 답하는 체인보다 유연하지만 호출 횟수와 지연 시간이 일정하지 않다. LangChain 0.1의 AgentExecutor로 PDF 검색 도구와 Tavily를 연결하는 코드와 실행 로그, 2026년 12월 기준으로 바뀐 API를 정리한다."
published: 2024-05-05
modified: 2026-12-26
---
[[LLM Chain Chatbot + RAG]]처럼 체인으로 만든 RAG는 질문이 들어올 때마다 정해진 문서 저장소를 검색한다. Agent를 쓰면 모델이 질문을 보고 PDF를 찾을지, 웹을 찾을지, 검색을 더 할지 정한다. 이 글은 LangChain Agent에 PDF 검색 도구와 Tavily 웹 검색 도구를 붙이는 방법을 정리한다.

> [!note] 2026년 12월 기준
> 본문 코드는 2024년 5월의 LangChain 0.1을 기준으로 한다. `AgentExecutor`는 LangChain 1.x의 `langchain` 패키지에서 빠졌다. 새로 만든다면 마지막 절의 `create_agent`를 쓴다.

## Agent가 적합한 경우

| | 체인(2단계 RAG) | Agent RAG |
|---|---|---|
| 검색 시점 | 답하기 전에 항상 검색 | 모델이 검색 여부와 횟수를 결정 |
| 지연 시간 | 짧고 예측하기 쉬움 | 도구 호출 횟수에 따라 달라짐 |
| 맞는 작업 | FAQ, 문서 챗봇 | 여러 도구를 오가는 조사 |

표는 [LangChain 문서의 RAG 구조 비교](https://docs.langchain.com/oss/python/langchain/retrieval)를 옮긴 것이다. 검색할 곳이 하나이고 질문 유형이 비슷하면 체인이 단순하다. 사내 문서로 답할 수 없는 질문을 웹에서 찾아야 하거나, 첫 검색 결과를 보고 다시 검색해야 하면 Agent가 맞는다.

```mermaid
flowchart TB
    Q["질문"] --> L["LLM: 다음 행동 결정"]
    L -->|문서에 있을 내용| P["PDF 검색"]
    L -->|최신 정보| W["Tavily 웹 검색"]
    P -->|검색 결과| L
    W -->|검색 결과| L
    L -->|정보가 충분함| A["답변"]
```

검색 결과가 다시 LLM으로 돌아가므로, 결과가 부족하면 검색어를 바꾸거나 다른 도구를 고를 수 있다.

Tavily는 LLM에 넣기 좋은 형태로 결과를 돌려주는 웹 검색 API다. [검색 API](https://docs.tavily.com/documentation/api-reference/endpoint/search)에서 검색 깊이(`search_depth`)와 주제(`topic`), 결과 수(`max_results`)를 정한다.

## 구현

### 환경 설정

```python
# 필요한 라이브러리 설치
!pip install "langchain==0.1.16" "langchain-community==0.0.34" "langchain-openai==0.1.3" tavily-python pypdf faiss-cpu

# API 키 설정
import os
os.environ["OPENAI_API_KEY"] = "your-openai-api-key"
os.environ["TAVILY_API_KEY"] = "your-tavily-api-key"
```

### 도구 정의

PDF 검색은 폴더의 PDF를 색인한 뒤 검색기를 도구로 감싸서 만든다. 모델은 도구의 `description`을 보고 어느 도구를 쓸지 정하므로, 어떤 질문에 쓰는 도구인지 적어 둔다.

```python
from langchain_openai import ChatOpenAI, OpenAIEmbeddings
from langchain.agents import AgentExecutor, create_openai_tools_agent
from langchain.text_splitter import RecursiveCharacterTextSplitter
from langchain.tools.retriever import create_retriever_tool
from langchain_community.document_loaders import PyPDFDirectoryLoader
from langchain_community.tools.tavily_search import TavilySearchResults
from langchain_community.vectorstores import FAISS

# LLM 설정
llm = ChatOpenAI(model="gpt-4", temperature=0)

# 웹 검색 도구
web_search = TavilySearchResults(max_results=3)

# PDF 검색 도구: documents/ 폴더의 PDF를 색인하고 검색기를 도구로 감싼다
docs = PyPDFDirectoryLoader("documents/").load()
splits = RecursiveCharacterTextSplitter(chunk_size=1000, chunk_overlap=100).split_documents(docs)
retriever = FAISS.from_documents(splits, OpenAIEmbeddings()).as_retriever()
pdf_search = create_retriever_tool(
    retriever,
    name="pdf_search",
    description="PDF 문서에서 관련 내용을 찾는다. 문서에 있을 만한 질문에는 이 도구를 먼저 사용한다.",
)

tools = [web_search, pdf_search]
```

### Agent 생성과 실행

```python
from langchain_core.prompts import ChatPromptTemplate, MessagesPlaceholder

# 프롬프트 템플릿 설정
prompt = ChatPromptTemplate.from_messages([
    ("system",
     "당신은 사용자의 질문에 정확하고 도움이 되는 답변을 제공하는 AI 비서입니다. "
     "사용자의 질문에 답변하기 위해 제공된 도구를 사용하세요."),
    ("human", "{input}"),
    MessagesPlaceholder("agent_scratchpad"),
])

# Agent 생성
agent = create_openai_tools_agent(llm=llm, tools=tools, prompt=prompt)

# Agent 실행기 생성
agent_executor = AgentExecutor(
    agent=agent,
    tools=tools,
    verbose=True,
    max_iterations=5,
    handle_parsing_errors=True,
)
```

`create_openai_tools_agent`는 한 번의 응답에서 도구 호출을 여러 개 받을 수 있다. `AgentExecutor`는 `invoke`에서는 이 호출들을 차례로, `ainvoke`에서는 동시에 실행한다. 예전 방식인 `create_openai_functions_agent`는 한 번에 함수 하나만 호출한다.

`max_iterations`는 도구 호출이 끝없이 이어지지 않게 반복 횟수를 제한한다. 실행 시간으로 제한하려면 `max_execution_time`을 쓴다.

## 실행 예: 외국인 고용보험 질문

```python
response = agent_executor.invoke({
    "input": "외국인에 대한 고용보험법에 대해 설명해줘"
})
```

```
> Entering new AgentExecutor chain...

Invoking: `pdf_search` with `{'query': '외국인 고용보험'}`

주민등록번호 또는 외국인등록번호가 포함된 자료를 처리할 수 있다. <개정 2012. 7. 10., 2016. 7. 19., 2017. 3. 27.,
2019. 6. 25., 2020. 12. 8., 2021. 6. 8., 2021. 12. 31., 2023. 6. 27.>
1. 법 제10조제1항제3호 단서 및 이 영 제3조의2에 따른 별정직ㆍ임기제 공무원의 고용보험 가입 또는 탈퇴에 관한
사무 
1의2. 다음 각 목에 해당하는 사람의 고용보험 가입에 관한 사무
가. 법 제10조의2제1항에 따른 외국인근로자 
나. 법 제10조의2제2항 및 이 영 제3조의3에 따른 근로계약 체결 외국인, 외국인예술인 및 외국인노무제공자 
...
```

Agent는 웹 대신 PDF 검색을 골랐고, 질문에서 검색어 `외국인 고용보험`을 뽑아 관련 시행령 조항을 찾았다. `verbose=True`로 두면 이렇게 고른 도구와 검색어, 검색 결과가 로그에 남아 답의 근거를 확인할 수 있다.

## 도구 추가

도구 목록에 항목을 더하면 검색 대상을 넓힐 수 있다. 아래는 유튜브 검색과 SQL 조회를 추가한 예다.

```python
from langchain_community.tools import YouTubeSearchTool
from langchain_community.tools.sql_database.tool import QuerySQLDataBaseTool
from langchain_community.utilities import SQLDatabase

# 유튜브 검색 도구
youtube_search = YouTubeSearchTool()

# 데이터베이스 쿼리 도구
db = SQLDatabase.from_uri("sqlite:///example.db")
db_query = QuerySQLDataBaseTool(db=db)

# 도구 확장
tools = [web_search, pdf_search, youtube_search, db_query]
```

SQL 도구는 모델이 만든 쿼리를 그대로 실행하므로 읽기 전용 계정으로 연결한다. 도구가 늘면 모델이 잘못 고를 여지도 커지므로 용도가 겹치는 도구는 넣지 않는다.

이미지와 표가 많은 PDF는 텍스트만 색인하면 내용이 빠진다. 이런 문서의 추출 방법은 [[문서(pdf 등) 내 시각 자료와 텍스트의 추출 및 활용 연구]]에 정리했다.

## 2026년 12월 기준으로 바뀐 API

| 본문 코드 | 현재 |
|---|---|
| `AgentExecutor`, `create_openai_tools_agent` | [`langchain.agents.create_agent`](https://docs.langchain.com/oss/python/migrate/langchain-v1) |
| `TavilySearchResults` | [`langchain-tavily`의 `TavilySearch`](https://docs.langchain.com/oss/python/integrations/tools/tavily_search) |
| `langchain-community`의 도구와 로더 | [개발 종료](https://github.com/langchain-ai/langchain-community/issues/674), 통합별 독립 패키지로 이전 |

기존 코드를 당장 옮기기 어려우면 `langchain-classic`을 설치하고 `langchain_classic.agents`에서 `AgentExecutor`를 가져온다. 새 API에서는 Agent를 만들고 실행하는 코드가 다음처럼 줄어든다.

```python
from langchain.agents import create_agent

agent = create_agent(llm, tools=tools, system_prompt="제공된 도구로 질문에 답한다.")
result = agent.invoke({"messages": [{"role": "user", "content": "외국인에 대한 고용보험법에 대해 설명해줘"}]})
print(result["messages"][-1].content)
```

## 관련 글

- [[2025-06-04-Agent Architecture Comparison|LLM 에이전트 아키텍처 비교]]: ReAct와 Plan-and-Execute, Supervisor의 선택 기준
- [[2025-02-12-cot-web-search|CoT 기반 스마트 웹 검색]]: LangGraph와 Tavily로 검색 계획을 세우고 병렬로 검색하는 예
- [[LangChain]], [[RAG+Groq]]
