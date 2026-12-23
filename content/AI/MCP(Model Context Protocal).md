---
title: MCP(Model Context Protocol)
date: 2025-03-31
tags:
- AI
- Anthropic
- MCP
- claude
- langchain
- langgraph
- tool-use
- smithery
draft: false
enableToc: true
description: "AI 애플리케이션과 외부 데이터, 도구를 잇는 개방형 프로토콜 MCP의 구조와 메시지 흐름, Python 구현, LangChain 연동, Cursor와 Claude Desktop 설정을 정리한다."
summary: "MCP(Model Context Protocol)는 Anthropic이 만든 개방형 프로토콜로, AI 애플리케이션과 외부 데이터, 도구를 같은 방식으로 연결한다. 호스트 안의 클라이언트가 서버와 JSON-RPC 메시지를 주고받으며, 로컬 도구는 stdio, 원격 도구는 HTTP로 연결한다. 글을 쓴 시점에 Smithery에는 3,200개 이상의 MCP 서버가 등록돼 있었고, Cursor와 Claude Desktop은 JSON 설정 파일로 서버를 추가한다."
published: 2025-03-31
modified: 2026-12-23
---
MCP(Model Context Protocol)는 AI 애플리케이션이 외부 데이터와 도구에 연결하는 방식을 정한 개방형 프로토콜이다. Anthropic이 만들었다. 도구 제공자가 MCP 서버를 한 번 구현하면 Claude Desktop이나 Cursor처럼 MCP를 지원하는 애플리케이션에서 같은 서버를 쓸 수 있다. 이 글은 MCP의 구조와 메시지 흐름, Python 구현, LangChain 연동, Cursor와 Claude Desktop 설정을 다룬다.

![여러 AI 모델과 에이전트가 MCP를 거쳐 GitHub, Slack, Google Drive 등에 연결되는 구조](https://i.imgur.com/q4T1fhr.png)

> [!note] 2026년 12월 기준
> 본문은 2025년 3월의 MCP를 기준으로 쓰였다. 이후 HTTP+SSE 전송은 Streamable HTTP로 바뀌었고, [2026-07-28 규격](https://modelcontextprotocol.io/specification/2026-07-28/changelog)에서는 초기화 핸드셰이크와 세션이 사라졌다. 달라진 부분은 각 절에 덧붙였다.

## MCP가 필요한 경우

MCP 없이 AI 애플리케이션 M개와 도구 N개를 잇자면 조합마다 연동 코드가 필요하다. MCP를 쓰면 애플리케이션은 클라이언트를, 도구 제공자는 서버를 각각 구현하면 된다. Anthropic은 이를 여러 기기를 한 규격으로 연결하는 USB-C에 비유한다.

![2024년 11월 Anthropic의 MCP 발표 페이지](https://i.imgur.com/LooAPju.png)

같은 도구를 여러 애플리케이션에서 쓰거나, 다른 팀이나 회사가 만든 도구를 가져다 쓸 때 이점이 크다. 애플리케이션 하나에서만 쓰는 간단한 함수라면 별도 서버를 띄우지 않고 LLM의 함수 호출 기능으로 직접 연결하는 편이 단순하다.

### 2025년 초에 확산된 배경

![2024년 12월부터 2025년 4월까지 MCP 저장소의 GitHub 스타 증가 추이](https://i.imgur.com/lPhU3Vg.png)

2024년 11월 발표 당시에는 반응이 크지 않았다. MCP를 쓸 수 있는 호스트가 Claude Desktop 정도였기 때문이다. Cursor, Windsurf, Cline 같은 개발 도구가 지원을 추가하면서 개발자들이 일상 작업에서 MCP를 쓰기 시작했다.

호스트가 늘자 서버도 늘었다. 2025년 2월까지 커뮤니티 서버가 1,000개 이상 만들어졌고, 글을 쓴 시점에는 Smithery에서 3,200개 이상의 서버를 찾을 수 있었다. OpenAI도 ChatGPT 데스크톱 앱을 포함한 제품에 MCP 지원을 추가하겠다고 발표하면서, MCP는 Anthropic 제품 밖에서도 쓰이는 사실상의 표준이 됐다.

## 호스트, 클라이언트, 서버의 역할

| 구성요소 | 역할 | 예시 |
|---------|------|------|
| 호스트(Host) | 사용자가 쓰는 애플리케이션. 클라이언트를 만들고 권한, 사용자 동의, LLM 호출을 관리 | Claude Desktop, Claude Code, Cursor, Windsurf |
| 클라이언트(Client) | 호스트 안에서 서버 하나와 1:1로 통신. 기능 목록을 받고 요청과 응답을 전달 | Cursor 내부 MCP 모듈 |
| 서버(Server) | 도구, 리소스, 프롬프트를 제공 | GitHub, PostgreSQL, 파일 시스템 MCP 서버 |

![호스트가 MCP 서버 세 개와 연결되고, 각 서버가 로컬 데이터나 원격 서비스에 접근하는 구조](https://i.imgur.com/23LhWf8.png)

호스트 하나가 여러 서버에 연결하면 서버마다 클라이언트가 하나씩 생긴다. 서버는 내 컴퓨터에서 실행할 수도 있고 원격에 둘 수도 있다. LLM은 서버와 직접 통신하지 않는다. LLM이 쓸 도구를 고르면 호스트가 클라이언트로 요청을 보낸다.

![노트북에 연결한 허브로 MCP 클라이언트, 서버, 로컬 데이터, 원격 서비스의 관계를 나타낸 그림](https://i.imgur.com/GnETyjY.png)

### 서버가 제공하는 기능

| 유형 | 설명 | 예시 |
|---------|------|------|
| 도구(Tools) | LLM이 실행을 요청하는 함수 | `run_backtest`, `place_order`, 파일 생성 |
| 리소스(Resources) | 컨텍스트로 넣을 데이터 | `price_data.csv`, 데이터베이스 결과 |
| 프롬프트(Prompts) | 사용자가 골라 쓰는 템플릿 | "기술적 분석 전략 생성해줘" |

클라이언트 쪽에는 서버가 호스트의 LLM에 생성을 요청하는 샘플링(Sampling)이 있다. 이 밖에 진행 상황 알림, 실행 취소, 오류 보고, 로깅을 위한 메시지가 규격에 정의돼 있다. 2026-07-28 규격에서 샘플링과 로깅은 [사용 중단 예정](https://modelcontextprotocol.io/specification/2026-07-28/changelog)으로 분류됐으므로 새 구현에는 쓰지 않는다.

## 메시지 흐름

사용자가 "내 파일 시스템에서 최신 보고서를 찾아줘"라고 요청하면 호스트는 LLM을 두 번 호출한다. 처음에는 쓸 도구를 고르고, 다음에는 도구 결과로 답을 만든다.

```mermaid
sequenceDiagram
    actor U as 사용자
    participant H as 호스트(클라이언트)
    participant L as LLM
    participant S as MCP 서버
    H->>S: 도구 목록 요청
    S-->>H: 검색, 읽기 도구
    U->>H: 최신 보고서를 찾아줘
    H->>L: 질문과 도구 목록
    L-->>H: 검색 도구 호출 선택
    H->>S: 도구 실행 요청
    S-->>H: 검색 결과
    H->>L: 검색 결과
    L-->>H: 최종 답변
    H-->>U: 답변 표시
```

메시지는 JSON-RPC 2.0 형식을 따른다. 응답이 필요한 요청(Request), 그 응답(Response), 응답이 필요 없는 알림(Notification)으로 나뉜다. 도구를 실행할 때 메서드는 항상 [`tools/call`](https://modelcontextprotocol.io/specification/2025-03-26/server/tools)이고, 도구 이름과 인자는 `params`에 넣는다.

백테스트 도구를 호출하는 요청은 다음과 같다.

```json
{
  "jsonrpc": "2.0",
  "id": 1,
  "method": "tools/call",
  "params": {
    "name": "run_backtest",
    "arguments": {
      "strategy": "mean_reversion",
      "period": "30d"
    }
  }
}
```

서버는 같은 `id`로 결과를 돌려준다. 도구 실행이 실패하면 `isError`가 `true`가 된다.

```json
{
  "jsonrpc": "2.0",
  "id": 1,
  "result": {
    "content": [
      { "type": "text", "text": "{\"sharpe_ratio\": 1.8, \"pnl\": 12.5}" }
    ],
    "isError": false
  }
}
```

## 전송 방식 선택

| 기준 | stdio | HTTP |
|------|------|------|
| 연결 | 클라이언트가 서버를 자식 프로세스로 실행하고 표준 입출력으로 통신 | 실행 중인 서버에 HTTP로 접속 |
| 맞는 경우 | 로컬 파일과 명령어, 개인용 도구, 개발과 테스트 | 원격 서비스, 여러 사용자가 공유하는 도구 |
| 장점 | 설정이 간단하고 네트워크에 노출되지 않음 | 기존 웹 인프라와 인증을 활용 |
| 부담 | 같은 컴퓨터에서만 사용 가능 | 웹 서버 운영과 접근 제어 필요 |

2025년 3월 26일 이전 규격의 HTTP 방식은 HTTP+SSE(Server-Sent Events)였다. 클라이언트는 별도 HTTP 요청으로 메시지를 보내고, 서버는 `text/event-stream`으로 응답을 흘려보낸다. [2025-03-26 규격](https://modelcontextprotocol.io/specification/2025-03-26/changelog)은 이를 엔드포인트 하나로 요청과 응답을 처리하는 Streamable HTTP로 대체했다. 새 원격 서버는 Streamable HTTP로 만들고, SSE는 기존 클라이언트를 지원해야 할 때만 남긴다.

## Python으로 서버와 클라이언트 구현

공식 SDK는 [Python](https://github.com/modelcontextprotocol/python-sdk), [TypeScript](https://github.com/modelcontextprotocol/typescript-sdk), [Java](https://github.com/modelcontextprotocol/java-sdk), [C#](https://github.com/modelcontextprotocol/csharp-sdk), [Swift](https://github.com/modelcontextprotocol/swift-sdk) 등으로 제공된다. 아래 코드는 글을 쓴 시점의 Python SDK v1 기준이다. 2026년 12월 기준 최신인 v2에서는 `FastMCP` 대신 `MCPServer`를 쓰며, 옮기는 방법은 [마이그레이션 가이드](https://py.sdk.modelcontextprotocol.io/migration/)에 있다.

### 서버

함수에 `@mcp.tool()`을 붙이면 타입 힌트와 docstring에서 도구의 입력 스키마와 설명이 만들어진다. LLM은 이 설명을 보고 도구를 고른다.

```python
# math_server.py
from mcp.server.fastmcp import FastMCP

mcp = FastMCP("Math")

@mcp.tool()
def add(a: int, b: int) -> int:
    """두 숫자 더하기"""
    return a + b

@mcp.tool()
def multiply(a: int, b: int) -> int:
    """두 숫자 곱하기"""
    return a * b

if __name__ == "__main__":
    mcp.run(transport="stdio")
```

### 클라이언트

다음 클라이언트는 위 서버를 자식 프로세스로 실행하고 `add` 도구를 호출한다.

```python
import asyncio

from mcp import ClientSession, StdioServerParameters
from mcp.client.stdio import stdio_client

# 서버 연결 정보 설정
server_params = StdioServerParameters(
    command="python",
    args=["/path/to/math_server.py"],
)

async def main():
    async with stdio_client(server_params) as (read, write):
        async with ClientSession(read, write) as session:
            # 연결 초기화
            await session.initialize()

            # 사용 가능한 도구 목록 가져오기
            tools = await session.list_tools()

            # 도구 호출 예시
            result = await session.call_tool("add", {"a": 5, "b": 3})
            print(f"5 + 3 = {result.content[0].text}")  # 출력: 5 + 3 = 8

asyncio.run(main())
```

### TypeScript 서버

다음은 [TypeScript SDK v2](https://github.com/modelcontextprotocol/typescript-sdk)로 작성한 날씨 서버다. 실제 API 대신 고정된 값을 돌려준다.

```typescript
// weather_server.ts
import { McpServer } from "@modelcontextprotocol/server";
import { StdioServerTransport } from "@modelcontextprotocol/server/stdio";
import * as z from "zod/v4";

const server = new McpServer({ name: "weather", version: "1.0.0" });

server.registerTool(
  "getWeather",
  {
    description: "Get current weather for a city",
    inputSchema: z.object({ city: z.string().describe("City name") }),
  },
  async ({ city }) => ({
    content: [{ type: "text", text: `${city}: 22°C, Sunny` }],
  }),
);

await server.connect(new StdioServerTransport());
```

## LangChain과 LangGraph 연동

[langchain-mcp-adapters](https://github.com/langchain-ai/langchain-mcp-adapters)는 MCP 도구를 LangChain 도구로 바꾸는 경량 래퍼다. 여러 서버의 도구를 한꺼번에 불러와 에이전트에 넘길 수 있다.

![LangGraph 에이전트가 load_mcp_tools로 MCP 클라이언트의 도구를 불러오는 구조](https://i.imgur.com/3LMvUyw.png)

다음 코드는 수학 서버와 날씨 서버를 함께 연결한다. 2026년 12월 기준의 [공식 예제](https://github.com/langchain-ai/langchain-mcp-adapters#multiple-mcp-servers)에 맞춰 HTTP 전송과 `create_agent`를 쓴다.

```python
import asyncio

from langchain.agents import create_agent
from langchain_mcp_adapters.client import MultiServerMCPClient

client = MultiServerMCPClient(
    {
        "math": {  # 수학 연산 서버
            "command": "python",
            "args": ["/path/to/math_server.py"],
            "transport": "stdio",
        },
        "weather": {  # 날씨 정보 서버
            "url": "http://localhost:8000/mcp",
            "transport": "http",
        },
    }
)

async def main():
    # 모든 서버의 도구를 LangChain 도구로 변환
    tools = await client.get_tools()
    agent = create_agent("openai:gpt-4.1", tools)
    response = await agent.ainvoke({"messages": "뉴욕의 날씨는 어때?"})
    print(response["messages"][-1].content)

asyncio.run(main())
```

기본 설정에서는 도구를 호출할 때마다 새 세션을 연다. 서버가 호출 사이에 상태를 유지해야 하면 `client.session("math")`로 세션을 직접 관리한다. 변환한 도구는 LangGraph의 노드 안에서도 일반 도구처럼 쓸 수 있으므로, 조건 분기나 반복이 필요한 작업은 그래프로 구성한다.

## 서버를 찾는 곳과 활용 예

공식 저장소와 커뮤니티에는 파일 시스템, GitHub, Google Drive, PostgreSQL, Slack, 지식 그래프 메모리, Puppeteer, Brave Search 등의 서버가 있다. 서버를 조합하면 여러 시스템을 거치는 작업을 한 대화에서 처리할 수 있다. 예를 들어 "지난 분기 매출 데이터를 분석하고 트렌드를 보여줘"라는 요청은 다음 순서로 처리된다.

1. PostgreSQL 서버로 매출 데이터를 조회한다.
2. Python 실행 서버로 추세를 계산하고 그래프를 만든다.
3. 파일 시스템 서버로 보고서를 저장한다.

코드 저장소와 테스트 실행 서버를 묶은 버그 수정, 주문과 물류 시스템을 묶은 고객 지원도 같은 방식으로 구성한다.

### Smithery

[Smithery](https://smithery.ai/)는 MCP 서버를 검색하고 설치 방법을 확인하는 디렉터리다. 글을 쓴 시점에 3,200개 이상의 서버가 등록돼 있었다.

![기능별로 MCP 서버를 분류한 Smithery 첫 화면](https://i.imgur.com/2KFvXNB.png)

| 분류 | 서버 예 |
|------|----------|
| 웹 검색 | Brave Search, Exa Search(임베딩 검색과 전통적 검색 결합), Perplexity Search(Sonar Pro 사용) |
| 메모리 | Knowledge Graph Memory, Memory Box, DuckDB Knowledge Graph |
| 브라우저 자동화 | Browserbase, Hyperbrowser, Playwright |
| 금융 데이터 | Crypto Price & Market Analysis, Alpha Vantage Stock Server |
| 날씨와 위치 | Weather, Time Server, Flightradar24 Server |
| 생산성 | Notion, Calendar, Todo |

서버 상세 화면에서 제공 기능, 필요한 권한과 API 키, 설치 명령을 확인한 뒤 호스트에 등록한다.

## 호스트 설정

Cursor와 Claude Desktop은 모두 JSON 설정 파일에 서버 실행 명령을 적는다. 다음은 공식 파일 시스템 서버에 폴더 하나의 접근을 허용하는 설정이다.

```json
{
  "mcpServers": {
    "filesystem": {
      "command": "npx",
      "args": ["-y", "@modelcontextprotocol/server-filesystem", "/path/to/documents"]
    }
  }
}
```

### Cursor

1. [Cursor](https://cursor.sh/)를 최신 버전으로 업데이트한다.
2. 프로젝트에서만 쓸 서버는 `.cursor/mcp.json`에, 모든 프로젝트에서 쓸 서버는 `~/.cursor/mcp.json`에 [위 설정을 넣는다](https://cursor.com/docs/mcp).
3. MCP 설정 화면에서 서버가 활성화됐는지, 도구 목록이 보이는지 확인한다.
4. AI 패널에서 "이 프로젝트에서 API 관련 파일을 찾아줘"처럼 요청한다.

![Cursor의 MCP Servers 설정 화면. 서버별 도구 목록과 활성화 상태가 보인다](https://i.imgur.com/X0r8WyP.png)

### Claude Desktop

1. [Claude Desktop](https://claude.ai/desktop)을 설치하고 최신 버전으로 업데이트한다.
2. [Settings의 Developer 탭에서 Edit Config](https://modelcontextprotocol.io/docs/develop/connect-local-servers)를 눌러 `claude_desktop_config.json`을 열고 설정을 넣는다.
3. 앱을 완전히 종료한 뒤 다시 실행한다.
4. "내 문서 폴더에서 지난달 작성한 보고서를 검색해줘"처럼 요청하고, 도구 실행 승인 창의 내용을 확인한다.

### 보안

로컬 MCP 서버는 사용자 권한으로 실행되는 프로그램이다. 설치 전에 다음을 확인한다.

- 배포자와 소스를 확인할 수 있는 서버만 설치하고 버전을 관리한다.
- 폴더, API 키, 데이터베이스 계정의 권한을 필요한 범위로 제한한다.
- 쓰기, 삭제, 결제처럼 되돌리기 어려운 도구는 자동 승인하지 않는다.
- 민감한 데이터에 접근하는 서버에는 추가 인증을 두고 호출 로그를 남긴다.

## 함께 볼 글

LLM 애플리케이션의 기본 구성은 [[LangChain]], [[LangGraph]], [[Agent 사용 RAG+Tavily]]에서 다룬다.

MCP가 에이전트와 도구를 연결한다면, Google이 발표한 [Agent2Agent Protocol(A2A)](https://developers.googleblog.com/en/a2a-a-new-era-of-agent-interoperability/)은 에이전트끼리 작업을 주고받는 방식을 정한다. 둘을 함께 쓰는 구성은 [[Multi-Agent Architecture and Large-Scale Implementation Strategies|멀티에이전트 아키텍처와 대규모 구현 전략]]에서 이어진다.

## 참고자료

- [Model Context Protocol 공식 문서](https://modelcontextprotocol.io/introduction)
- [Model Context Protocol GitHub](https://github.com/modelcontextprotocol)
- [Anthropic MCP 문서](https://docs.anthropic.com/en/docs/build-with-claude/mcp)
- [Agent2Agent Protocol (A2A)](https://developers.googleblog.com/en/a2a-a-new-era-of-agent-interoperability/)
- [MCP 아키텍처 완전 정리](https://datasciencebeehive.tistory.com/266)
