---
title: "syshin0116.dev 리팩토링 계획: 블로그와 포트폴리오 통합"
date: 2026-03-06
tags:
  - Projects
  - syshin0116-dev
  - blog-rag
  - Nuartz
  - Refactoring
  - architecture
  - MoAI-ADK
draft: false
enableToc: true
description: 흩어져 있던 4개 레포를 3개로 재편하고 블로그와 포트폴리오를 한 사이트로 합치는 2026년 3월의 리팩토링 계획과, 이후 실제로 달라진 구조를 기록한다.
summary: "portfolio-web, portfolio-ai, nuartz, syshin0116.github.io 4개 레포를 syshin0116.dev, blog-rag, nuartz 3개로 재편하는 계획이다. syshin0116.dev는 Nuartz 기반 블로그와 포트폴리오를 합친 사이트로, blog-rag는 Modular RAG 백엔드로 만들기로 했다. 이후 RAG 백엔드는 별도 레포 대신 syshin0116.dev의 agent 폴더로 들어왔다."
---
블로그, 포트폴리오, RAG 백엔드, 라이브러리로 나뉜 레포 4개를 3개로 줄이고, 블로그와 포트폴리오를 syshin0116.dev 한 사이트로 합치기로 했다. 레포 재편 방향은 [[Projects/Nuartz/04-Headless-and-Ecosystem|Nuartz - Headless 설계와 레포 생태계 재편]]에서 처음 잡았고, 이 글은 작업에 들어가면서 구체화한 2026년 3월의 계획이다.

2026년 12월 기준 통합 사이트는 [syshin0116.vercel.app](https://syshin0116.vercel.app)에서 운영하고 있다. RAG 백엔드를 별도 레포로 두려던 계획은 바뀌었고, 달라진 내용은 [끝부분](#계획과-달라진-점)에 정리했다.

## 기존 구조의 문제

블로그에는 포트폴리오가 없고, 포트폴리오에는 블로그가 없었다.

| 레포 | 역할 | 문제 |
|------|------|------|
| `syshin0116.github.io` | Quartz 블로그 | GitHub Pages 제약, Quartz UI 커스터마이징 한계 |
| `portfolio-web` | 포트폴리오 프론트 | 블로그 없음, blog-rag와 분리됨 |
| `portfolio-ai` | RAG 백엔드 | portfolio-web과 분리, 단일 검색 전략 |
| `nuartz` | 오픈소스 라이브러리 | 문제 없음 |

방문자는 블로그와 포트폴리오를 따로 봐야 하고, 나는 프론트엔드 두 개를 유지해야 했다.

## 새 구조

```
nuartz          ← 오픈소스 라이브러리, 그대로 유지
syshin0116.dev  ← 블로그 + 포트폴리오 통합 (portfolio-web 리팩토링)
blog-rag        ← Modular RAG 백엔드 (portfolio-ai 재설계)
```

`syshin0116.github.io`는 content/ 폴더를 옮긴 뒤 archive하기로 했다.

### 사이트 라우트

```
/                  ← 랜딩 + 채팅 히어로 (blog-rag 연동)
/blog              ← Nuartz 기반 블로그 (전체 글 목록)
/blog/[slug]       ← 개별 글
/projects          ← 프로젝트 타임라인
/projects/[id]     ← 프로젝트 상세
/about             ← 소개
```

### 홈에 채팅을 두는 이유

홈에 blog-rag 연동 채팅을 전면에 두기로 했다. 방문자는 "SK Chemical 프로젝트 말해줘", "RAG 관련 글 있어?" 같은 질문으로 블로그와 프로젝트를 함께 찾을 수 있다. blog-rag도 포트폴리오 프로젝트이므로, 홈에서 동작을 바로 보여주는 것이 설명보다 낫다고 봤다.

### Nuartz 연동

Nuartz가 headless 데이터 레이어를 맡고, syshin0116.dev는 그 위에 포트폴리오에 맞는 UI를 얹는다.

```ts
import { getAllMarkdownFiles, getMarkdownBySlug } from 'nuartz'
import { renderMarkdown } from 'nuartz/markdown'

// /blog 라우트: 전체 글 목록
const files = await getAllMarkdownFiles('./content')

// /blog/[slug]: 개별 글 렌더링
const file = await getMarkdownBySlug('./content', slug)
if (file) {
  const { html, toc, frontmatter } = await renderMarkdown(file.raw)
}
```

## blog-rag 아키텍처

portfolio-ai는 이름만 바꾸지 않고 아키텍처를 다시 설계하기로 했다. 기존에는 단일 검색 전략(벡터 검색)으로 모든 쿼리를 처리했는데, 블로그에 들어오는 쿼리는 유형마다 맞는 검색 방식이 다르다.

| 모듈 | 방식 | 적합한 쿼리 |
|------|------|------------|
| Semantic | 벡터 임베딩 | "RAG가 뭐야?" |
| Keyword | BM25 | "context engineering" (영어 용어) |
| Metadata | 태그/날짜 필터 | "LangGraph 태그 달린 글 목록" |
| File | tool use 직접 읽기 | "nuartz 프로젝트 전체 내용" |
| Graph | wikilink 탐색 | "Nuartz랑 연결된 개념들" |

블로그를 고른 이유와 모듈 구조는 [[Projects/Blog-rag/00-Overview|blog-rag 개요]]와 [[Projects/Blog-rag/01-Motivation|blog-rag 동기]]에서 따로 다뤘다.

## 개발 방법론: SPEC을 먼저 쓴다

작업을 시작하면서 [BMAD Method, MoAI-ADK, GitHub Spec Kit을 비교](../../AI/2026-02-26-AI-개발-방법론-비교-BMAD-MoAI-ADK-Spec-Kit)했다. 도구는 Claude Code를 그대로 쓰고, MoAI-ADK에서는 구현 전에 SPEC 문서를 먼저 쓰는 방식만 가져오기로 했다.

MoAI-ADK를 전부 설치하지 않은 이유는 다음과 같다.

- 1인 개인 프로젝트라 Agent 병렬 실행의 이점이 작다
- CLI, YAML, 에이전트 워크플로를 배우는 부담이 이 단계에서는 크다
- Claude Code로 이미 잘 되고 있다

MoAI-ADK는 "LLM의 성능은 이미 믿고 맡길 수준. 중요한 건 컨텍스트의 품질이다."라고 주장한다. SPEC 문서가 먼저 있으면 AI가 범위 밖으로 벗어날 여지가 줄어든다. blog-rag에는 다음 세 문서를 먼저 쓰기로 했다. syshin0116.dev는 UI 작업 위주라 적용하지 않기로 했다.

```
blog-rag/
└── specs/
    ├── retrieval-module-interface.md  ← 구현 전 모듈 인터페이스 먼저 정의
    ├── evaluation-criteria.md         ← 평가 기준 먼저 설계
    └── pipeline-design.md             ← 파이프라인 흐름 먼저 그리기
```

## 로드맵

| 단계 | syshin0116.dev | blog-rag |
|---|---|---|
| Phase 1: 기반 정리 | 레포 rename (portfolio-web → syshin0116.dev)<br/>라우트 재편, Nuartz 연동과 `/blog` 구현<br/>기존 `projects.ts` 데이터 이식<br/>홈 채팅 UI (일단 현재 portfolio-ai API 연결) | 레포 rename (portfolio-ai → blog-rag)<br/>SPEC 문서 작성 (모듈 인터페이스, 평가 기준)<br/>Modular RAG 구현 (Semantic 먼저)<br/>LangSmith 연동, 배포 옵션 리서치 |
| Phase 2: 통합 | 채팅을 blog-rag API로 교체<br/>Supabase 세션 연동 (채팅 히스토리) | |
| Phase 3: 평가와 포스팅 | 실험 결과 블로그 시리즈 | 평가 데이터셋 구축<br/>모듈 조합 실험 (LangSmith 정량 비교) |

우선순위는 다음과 같이 잡았다.

```
1순위  syshin0116.dev 구조 + Nuartz 블로그 연동
2순위  blog-rag SPEC 문서 + Semantic 기본 구현 (병렬)
3순위  blog-rag 배포 결정 + syshin0116.dev 채팅 연결
4순위  나머지 RAG 모듈 + LangSmith 평가
```

## 계획과 달라진 점

2026년 12월 기준 구조는 다음과 같다. 사이트와 에이전트, 글이 모두 [syshin0116.dev 레포](https://github.com/syshin0116/syshin0116.dev) 하나에 있다.

```mermaid
flowchart TB
    C[content/<br/>블로그 글] -->|빌드할 때 렌더링| W[web/<br/>Next.js + Nuartz]
    C -->|검색 대상| A[agent/<br/>Aegra + Deep Agents]
    W -->|채팅 요청| A
    A -->|같은 검색 구현| E[eval/<br/>검색 방법 평가]
```

| 항목 | 2026년 3월 계획 | 2026년 12월 |
|---|---|---|
| RAG 백엔드 위치 | 별도 레포 `blog-rag` | 같은 레포의 `agent/` (3월 말 monorepo로 전환) |
| 첫 검색 방식 | Semantic | 한국어 형태소 분석을 붙인 BM25를 기준선으로 먼저 구현 |
| 데이터베이스 | Supabase | 로그인 계정은 Neon, 채팅 기록은 에이전트 서버의 Postgres |
| 설계 문서 | `specs/` 3개 | 결정 기록([DECISIONS.md](https://github.com/syshin0116/syshin0116.dev/blob/main/DECISIONS.md))과 ADR |
| `syshin0116.github.io` | 글 이전 후 archive | 글은 이전했고 레포는 공개 상태로 남아 있음 |

라우트는 계획대로 `/`, `/blog`, `/projects`, `/about`이 있고 홈 첫 화면은 채팅이다. Supabase는 연동하지 않았다. 2026년 7월에 다시 비교했을 때 유료 요금제가 월 \$25부터 시작하고 무료 요금제는 7일 동안 쓰지 않으면 일시 정지돼서, 쓰고 있던 Neon을 유지했다. 검색 모듈의 진행 상황은 [[Projects/Blog-rag/00-Overview|blog-rag 개요]]에 있다.

## 관련 프로젝트

- [[Projects/Nuartz/00-Overview|Nuartz]] - headless 데이터 레이어
- [[Projects/Blog-rag/00-Overview|blog-rag]] - Modular RAG 백엔드
