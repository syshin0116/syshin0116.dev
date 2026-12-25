---
title: Hostit 구조
date: 2025-05-04
tags:
- project
- HostIt
- architecture
- file-structure
- development
draft: false
enableToc: true
description: "HostIt의 src/lib 디렉토리를 core, mcp, ai, auth, utils로 나눈 구조와 각 파일의 역할을 정리한다."
summary: "HostIt의 src/lib는 공통 상태와 타입(core), MCP 서버 연결(mcp), 모델과 에이전트(ai), 인증(auth), 유틸리티(utils)로 나뉜다. MCP 연결 코드와 LLM 코드를 분리하고, 둘을 잇는 코드는 ai/integration에 모은다."
published: 2025-05-04
modified: 2026-12-26
---
[[Hostit 개요|HostIt]]의 `src/lib` 디렉토리를 기능별로 나눈 구조다. MCP 서버와 연결하는 코드는 `mcp/`에, 모델과 에이전트는 `ai/`에 두고, MCP 도구를 에이전트에 넘기는 코드는 `ai/integration/`에 모은다. `(신규)`는 이 구조에서 새로 추가하는 파일이고, `ai/tools/`는 기존 `langchain/tools`를 옮긴 것이다.

## 디렉토리별 역할

| 디렉토리 | 역할 |
|---|---|
| `core/` | 단일 스토어, 전역 설정, 공통 타입 |
| `mcp/` | MCP 클라이언트, 도구 등록과 연결, 전송 방식별 어댑터(stdio, SSE) |
| `ai/` | 모델, 에이전트, AI 도구, MCP와의 통합 |
| `auth/` | API 키와 세션 관리 |
| `utils/` | API 통신, 환경 변수, 로깅, 유효성 검사 |

모델은 `ai/models/index.ts`의 공통 인터페이스 아래 제공사별 파일로 나누고, 에이전트는 ReAct와 Plan-Execute를 각각 둔다. 두 방식의 차이는 [[2025-06-04-Agent Architecture Comparison|LLM 에이전트 아키텍처 비교]]에서 다룬다.

> [!note] 2026년 12월 기준
> MCP의 HTTP+SSE 전송은 Streamable HTTP로 대체됐다. `adapters/sse.ts`에 해당하는 원격 연결을 새로 만든다면 Streamable HTTP를 쓴다. 바뀐 내용은 [[MCP(Model Context Protocal)|MCP 정리 글]]에 있다.

## 전체 파일 구조

```text
src/
├── lib/
│   ├── core/                        # 핵심 기능
│   │   ├── store.ts                 # 단일 스토어
│   │   ├── config.ts                # 전역 설정 정의
│   │   └── types/                   # 공통 타입 정의
│   │       ├── index.ts             # 공통 타입 내보내기
│   │       ├── chat.ts              # 채팅 관련 타입
│   │       └── api.ts               # API 관련 타입
│   │
│   ├── mcp/                         # MCP 기능
│   │   ├── client.ts                # MCP 클라이언트
│   │   ├── registry.ts              # 도구 등록 관리
│   │   ├── connector.ts             # 도구 연결 관리
│   │   ├── status.ts                # 연결 상태 관리 (신규)
│   │   ├── types.ts                 # MCP 관련 타입
│   │   └── adapters/                # 다양한 도구 어댑터 (신규)
│   │       ├── stdio.ts             # stdio 어댑터
│   │       └── sse.ts               # SSE 어댑터
│   │
│   ├── ai/                          # AI 관련
│   │   ├── models/                  # 모델 관리
│   │   │   ├── index.ts             # 모델 공통 인터페이스
│   │   │   ├── anthropic.ts         # Anthropic 모델
│   │   │   └── openai.ts            # OpenAI 모델 (신규)
│   │   │
│   │   ├── agents/                  # 에이전트 관리
│   │   │   ├── index.ts             # 에이전트 공통 코드
│   │   │   ├── react.ts             # ReAct 에이전트
│   │   │   └── plan-execute.ts      # Plan-Execute 에이전트
│   │   │
│   │   ├── tools/                   # AI 도구 (기존 langchain/tools)
│   │   │   ├── index.ts
│   │   │   └── web-search.ts
│   │   │
│   │   └── integration/             # MCP + AI 통합
│   │       ├── registry.ts          # 도구 등록
│   │       └── tool-provider.ts     # 도구 제공자
│   │
│   ├── auth/                        # 인증 관련 (신규)
│   │   ├── keys.ts                  # API 키 관리
│   │   └── session.ts               # 세션 관리
│   │
│   └── utils/                       # 유틸리티
│       ├── api.ts                   # API 통신
│       ├── env.ts                   # 환경 관련
│       ├── logger.ts                # 로깅 (신규)
│       └── validation.ts            # 유효성 검사 (신규)
```
