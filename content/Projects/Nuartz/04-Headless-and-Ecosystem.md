---
title: "Nuartz를 headless 라이브러리로: 설계 방향과 레포 생태계"
date: 2026-03-06
tags:
  - Projects
  - Nuartz
  - architecture
  - Monorepo
  - Headless
draft: false
enableToc: true
description: Nuartz를 UI 없는 데이터 레이어로 유지하기로 한 이유와, 개인 블로그와 포트폴리오를 포함한 레포 재편 계획, 이후 달라진 점을 기록한다.
summary: "Nuartz를 headless로 유지하기로 했다. 공식 데모 사이트와 개인 포트폴리오의 UI가 달라야 해서 packages/nuartz는 데이터 레이어만 export한다. 기존 4개 레포(syshin0116.github.io, portfolio-web, portfolio-ai, nuartz)는 nuartz, syshin0116.dev, blog-rag 3개로 재편하기로 했고, 이후 RAG 백엔드는 syshin0116.dev 안으로 들어왔다."
---
Nuartz의 첫 배포([[03-Vercel-Deployment|이전 글]])를 마치고 두 가지를 정했다. Nuartz는 UI를 넣지 않고 데이터 레이어만 제공한다. 블로그와 포트폴리오는 한 사이트로 합치고, 흩어져 있던 레포 4개를 3개로 줄인다. Nuartz에 UI가 없어야 통합 사이트를 원하는 모습으로 만들 수 있으므로 두 결정은 맞물려 있다.

## Nuartz를 headless로 유지하기로 한 이유

처음에는 Nuartz가 사이드바, 내비게이션, 레이아웃 같은 UI 컴포넌트도 제공하면 쓰기 편하겠다고 생각했다. 하지만 Nuartz를 사용하는 앱이 둘이고, 원하는 UI가 서로 다르다.

```mermaid
flowchart TB
    V[Obsidian 볼트] -->|마크다운| N[nuartz 패키지<br/>파싱, 파일 트리, 백링크]
    N -->|데이터| W[apps/web<br/>공식 데모와 문서 UI]
    N -->|데이터| S[syshin0116.dev<br/>블로그와 포트폴리오 UI]
```

공식 데모 사이트는 Nuartz 기능을 보여주는 것이 목적이고, 개인 사이트는 포트폴리오 느낌이 나야 한다. 사이드바 구조, 내비게이션 스타일, 전체 레이아웃이 모두 다르다. Nuartz가 UI를 정해 두면 둘 중 하나는 대부분을 덮어써야 한다.

### 패키지가 export하는 것

`packages/nuartz`는 다음과 같은 함수와 타입을 export한다.

```ts
// 파일 시스템 유틸
export { getAllMarkdownFiles, buildFileTree } from './fs'

// 마크다운 파싱
export { renderMarkdown } from './markdown'

// 검색 인덱스
export { buildSearchIndex } from './search'

// 백링크
export { buildBacklinkIndex, getBacklinks } from './backlinks'

// 타입
export type { Frontmatter, TocEntry, RenderResult } from './types'
```

UI 컴포넌트는 없다. 각 앱이 이 데이터를 가져다 자기 방식대로 렌더링한다. 2026년 12월 기준 `renderMarkdown`은 `nuartz/markdown`에서 import한다. 브라우저에서 써도 되는 코드와 분리하려고 0.2.0에서 경로를 나눴다.

```tsx
// syshin0116.dev에서 쓰는 방식 (단순화한 예시)
export default function BlogLayout() {
  return (
    <div>
      <MyPortfolioNavbar />   {/* 내 사이트 전용 UI */}
      <MyCustomSidebar />
      <Content />
    </div>
  )
}
```

React Query나 Zod가 UI 없이 로직만 제공하는 것과 같은 패턴이다.

### 감수하는 비용

Quartz는 완성된 UI까지 포함해 쓰기 편하지만 커스터마이징이 어렵다. Nuartz는 자유도가 높은 대신 세팅이 필요하고, 앱마다 UI를 따로 만들어야 한다. 실제로 사이드바와 그래프 UI는 두 앱에 각각 있어서, 개선한 내용을 다른 쪽에 옮기는 일이 남는다.

## 레포 생태계 재편

Nuartz의 범위를 정하고 나서 기존 레포도 정리하기로 했다.

| 레포 | 역할 | 문제 |
|------|------|------|
| `syshin0116.github.io` | Quartz 기반 블로그 | GitHub Pages 제약, Quartz UI |
| `portfolio-web` | 포트폴리오 프론트 | 블로그와 분리됨 |
| `portfolio-ai` | RAG 백엔드 | 위와 분리됨 |
| `nuartz` | 오픈소스 라이브러리 | 유지 |

`portfolio-web`에 블로그가 없고, 블로그에 포트폴리오가 없다. 둘을 따로 유지하면 방문자는 혼란스럽고 관리도 번거롭다.

### 2026년 3월의 계획

```
nuartz            ← 오픈소스 라이브러리, 그대로 유지
syshin0116.dev    ← 블로그 + 포트폴리오 통합 (portfolio-web 흡수)
blog-rag          ← RAG 실험 백엔드 (portfolio-ai 리네임)
```

`syshin0116.dev` 내부 구조는 다음과 같이 잡았다.

```
syshin0116.dev/
├── content/          ← 기존 syshin0116.github.io의 마크다운 그대로 이사
│   ├── AI/
│   ├── Dev/
│   ├── Projects/
│   └── ...
└── apps/web/         ← Nuartz 기반 Next.js 앱
```

기존 레포는 다음과 같이 처리하기로 했다.

- `syshin0116.github.io` → content/ 폴더로 이사 후 archive
- `portfolio-web` → `syshin0116.dev`로 흡수 후 archive
- `portfolio-ai` → `blog-rag`으로 rename

### 이후 달라진 점

2026년 12월 기준 구조는 계획보다 단순하다. `portfolio-web`은 `syshin0116.dev`로 이름을 바꿔 이어 쓰고 있고, 2026년 3월 말에 이 레포를 monorepo로 바꾸면서 RAG 에이전트도 같은 레포의 `agent/`에 두었다.

```
syshin0116.dev/
├── content/   ← 블로그 글
├── web/       ← Nuartz 기반 Next.js 앱
├── agent/     ← RAG 에이전트 (Python)
└── eval/      ← 검색 방법 평가
```

`blog-rag` 레포는 남아 있지만 새 작업은 `agent/`에서 한다. 통합 사이트의 상세 계획은 [[Projects/syshin0116-dev/00-Overview|syshin0116.dev 리팩토링 계획]], 검색 실험의 목표는 [[Projects/Blog-rag/00-Overview|blog-rag 개요]]에 있다.

Nuartz는 계속 데이터 레이어에 집중한다. 이 글을 쓸 때 다음 과제로 꼽은 wikilink 해석과 백링크 인덱스는 0.3.0에서 경로 해석을 통일하며 개선했고, 검색은 [[06-FlexSearch에서-Pagefind로-검색-엔진-마이그레이션|Pagefind로 교체]]했다.
