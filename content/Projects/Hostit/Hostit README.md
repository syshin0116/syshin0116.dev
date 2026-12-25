---
title: Hostit README
date: 2025-05-04
tags:
- project
- HostIt
- MCP
- Nextjs
- AI
- documentation
draft: false
enableToc: true
description: "MCP 도구를 등록하고 채팅에서 사용하는 플랫폼 Host it!의 주요 기능과 설치, 사용 방법을 정리한 README."
summary: "Host it!은 MCP(Model Context Protocol) 도구를 등록하고 채팅 화면에서 사용하는 플랫폼이다. 개발자가 아닌 사용자도 대화로 도구를 쓸 수 있다. 주요 기능과 설치 명령, 사용 순서, 기술 스택을 한국어와 영어로 정리했다."
published: 2025-05-04
modified: 2026-12-26
---
프로젝트 저장소의 README를 옮긴 글이다. 구성 요소와 API는 [[Hostit 개요]], 디렉토리 구성은 [[Hostit 구조]]에 정리했다.

> [!note] 2026년 12월 기준
> 아래 설치 명령의 GitHub 저장소(`jioni-jioni/web`)는 공개 상태로 접근되지 않는다. 설치 절차는 당시 기록으로 남겨 둔다.

## 한국어

Host it!은 MCP(Model Context Protocol) 도구를 호스팅하고 사용하는 플랫폼이다. 개발자가 아닌 사용자도 채팅 화면에서 AI와 대화하며 도구를 쓸 수 있다.

### 주요 기능

- MCP 도구 호스팅: 여러 MCP 도구를 호스팅하고 관리한다.
- 채팅 인터페이스: 개발 지식 없이 AI와 대화하며 도구를 사용한다.
- 도구 관리: 사용 가능한 도구를 확인하고 관리한다.
- API 키 설정: 설정 화면에서 API 키를 관리한다.

### 시작하기

Node.js 18.0.0 이상과 npm 또는 yarn이 필요하다.

```bash
# 저장소 복제
git clone https://github.com/jioni-jioni/web.git
cd web

# 의존성 설치
npm install
# 또는
yarn install

# 개발 서버 실행
npm run dev
# 또는
yarn dev
```

브라우저에서 [http://localhost:3000](http://localhost:3000)을 연다.

### 사용 방법

1. 설정 페이지에서 API 키를 입력한다.
2. 도구 관리 탭에서 사용할 MCP 도구를 확인하고 관리한다.
3. 채팅 인터페이스에서 AI와 대화하며 도구를 사용한다.

### 기술 스택

- [Next.js](https://nextjs.org/): React 프레임워크
- [Tailwind CSS](https://tailwindcss.com/): UI 스타일링
- [LangChain](https://js.langchain.com/): AI 모델과 도구 통합
- [MCP Adapters](https://github.com/langchain-ai/langchainjs/tree/main/libs/langchain-mcp-adapters): MCP 도구 통합

## English

Host it! is a platform for hosting and using MCP (Model Context Protocol) tools. Non-developers can talk to an AI in a chat interface and use the tools without technical knowledge.

### Key features

- MCP tool hosting: Host and manage multiple MCP tools.
- Chat interface: Talk to the AI and use tools without development knowledge.
- Tool management: Check and manage available tools.
- API key settings: Manage API keys on the settings screen.

### Getting started

You need Node.js 18.0.0 or higher and npm or yarn.

```bash
# Clone the repository
git clone https://github.com/jioni-jioni/web.git
cd web

# Install dependencies
npm install
# or
yarn install

# Run the development server
npm run dev
# or
yarn dev
```

Open [http://localhost:3000](http://localhost:3000) in your browser.

### How to use

1. Enter your API key on the Settings page.
2. Check and manage MCP tools in the Tool Management tab.
3. Use the tools by talking to the AI in the Chat Interface.

### Tech stack

- [Next.js](https://nextjs.org/): React framework
- [Tailwind CSS](https://tailwindcss.com/): UI styling
- [LangChain](https://js.langchain.com/): AI model and tool integration
- [MCP Adapters](https://github.com/langchain-ai/langchainjs/tree/main/libs/langchain-mcp-adapters): MCP tool integration

## License / 라이선스

This project is distributed under the MIT license.  
이 프로젝트는 MIT 라이선스에 따라 배포된다.
