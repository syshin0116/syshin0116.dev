---
title: Hostit 개요
date: 2025-05-04
tags:
  - project
  - HostIt
  - MCP
  - langchain
  - AI
draft: false
enableToc: true
description: "여러 MCP 서버를 등록하고 조합해 채팅에서 쓰는 웹 애플리케이션 HostIt의 구성 요소와 API, 이후 계획을 정리한다."
summary: "HostIt은 여러 MCP 서버를 등록하고, 서버의 도구를 채팅에서 쓰는 웹 애플리케이션이다. LangChain의 MultiServerMCPClient로 여러 서버에 연결하고, 자주 쓰는 서버 조합은 프로필로 저장한다. 서버 관리, 프로필, 저장소, API 엔드포인트의 역할과 이후 개선 계획을 정리한다."
published: 2025-05-04
modified: 2026-12-26
---
HostIt은 여러 MCP(Model Context Protocol) 서버를 등록하고, 각 서버의 도구를 한곳에서 관리하며 쓰는 웹 애플리케이션이다. MCP는 AI 애플리케이션을 외부 도구와 연결하는 개방형 프로토콜로 [Anthropic이 공개했다](https://www.anthropic.com/news/model-context-protocol). HostIt은 LangChain의 `MultiServerMCPClient`로 여러 서버에 동시에 연결한다. 프로토콜 자체는 [[MCP(Model Context Protocal)|MCP 정리 글]]에서 다룬다.

## 전체 구조

```mermaid
flowchart TB
    U["사용자"] --> C["채팅 /api/chat"]
    U --> S["서버와 프로필 관리"]
    S --> D["Supabase 또는 메모리"]
    C --> W["클라이언트 래퍼"]
    D -->|사용할 서버 설정| W
    W --> M1["MCP 서버 A"]
    W --> M2["MCP 서버 B"]
```

도구를 하나씩 등록하지 않고 서버를 등록 단위로 삼는다. 사용자가 서버를 등록하면 그 서버가 제공하는 도구를 채팅에서 쓸 수 있다.

## 핵심 기능

### 서버 관리

사용자는 MCP를 지원하는 서버를 등록하고, 그룹으로 묶고, 필요에 따라 켜고 끈다. 서버 설정은 사용자마다 따로 관리한다.

### 서버 프로필

프로필은 함께 쓰기 좋은 MCP 서버 조합에 이름을 붙여 저장한 것이다. 사용자는 프로필을 여러 개 만들어 편집, 삭제, 공유할 수 있다. 프로필을 바꾸면 묶인 서버를 한 번에 켜고 끌 수 있어, 작업마다 서버를 하나씩 고르지 않아도 된다.

### 저장소

서버 설정, 그룹, 프로필은 Supabase에 저장해 세션이 바뀌어도 유지한다. Supabase에 연결되지 않았을 때는 메모리에 보관한다. Supabase를 고른 이유와 설정 방법은 [[2025-05-24-Supabase-NextJS|Supabase와 Next.js 글]]에 정리했다.

## 구현 구성

| 구성 요소 | 담당하는 일 |
|---|---|
| 서버 서비스 | 서버 등록, 연결과 상태 관리, 서버 도구 제공 |
| 클라이언트 래퍼 | `MultiServerMCPClient`를 감싸 여러 서버의 도구를 같은 방식으로 제공, 연결 오류와 재시도 처리 |
| 서버 저장소 | Supabase에 서버 설정 저장, 그룹 관리, CRUD, 사용자별 데이터 분리 |
| 프로필 관리자 | 서버 조합 생성과 저장, 이름과 설명 관리, 그룹 단위 전환, 사용자가 찾은 조합 추적 |

API 엔드포인트는 기능별로 나뉜다.

- `/api/servers`: 서버 등록과 관리
- `/api/tools`: 등록된 서버의 도구 조회와 접근
- `/api/chat`: MCP 도구를 사용하는 채팅
- `/api/profiles`: 서버 프로필과 조합 관리

코드의 디렉토리 구성은 [[Hostit 구조]]에, 설치와 사용 방법은 [[Hostit README]]에 있다.

## 이후 개선 계획

- 서버: 인증 방식 강화, 연결 성능 모니터링, 더 세밀한 그룹 관리, 오류 처리와 복구
- 도구: 도구 검색과 분류
- 프로필: 공유와 협업, 사용 패턴에 따른 자동 최적화, 성능 지표와 분석
