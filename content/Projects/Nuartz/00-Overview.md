---
title: "Nuartz: Obsidian을 Next.js 블로그로"
date: 2026-03-01
modified: 2026-12-25
tags:
  - Projects
  - Nuartz
  - Nextjs
  - Quartz
  - Digital-Garden
  - obsidian
draft: false
enableToc: true
description: Obsidian 노트를 Next.js 앱에서 렌더링하는 오픈소스 라이브러리 Nuartz 소개. UI 없이 데이터 레이어만 제공한다.
summary: "Obsidian으로 관리하는 노트를 웹에 퍼블리싱하고 싶었다. Quartz를 쓰다가 UI를 직접 만들고 AI Agent도 붙이고 싶어져 Next.js 기반으로 Nuartz를 만들었다. npm 패키지는 UI 없이 데이터 레이어만 제공하므로, 어떤 Next.js 앱이든 가져다 자기 UI를 얹을 수 있다."
---

Nuartz는 Obsidian 볼트를 Next.js 앱으로 서빙하기 위한 오픈소스 라이브러리다. 이름은 Next.js와 Quartz를 합쳐 지었다.

Quartz가 UI까지 갖춘 정적 사이트 생성기라면, Nuartz의 npm 패키지는 마크다운 파싱과 콘텐츠 유틸만 제공하는 headless 데이터 레이어다. 화면은 패키지를 쓰는 앱이 직접 만든다. 만든 계기는 [[01-Motivation|01편]], UI를 뺀 이유는 [[04-Headless-and-Ecosystem|04편]]에 적었다.

```ts
import { getAllMarkdownFiles } from 'nuartz'
import { renderMarkdown } from 'nuartz/markdown'

// 데이터만 가져오고, UI는 앱에서 만든다
const files = await getAllMarkdownFiles('./content')
const { html, toc } = await renderMarkdown(files[0].raw)
```

- GitHub: [syshin0116/nuartz](https://github.com/syshin0116/nuartz)
- npm: [nuartz](https://www.npmjs.com/package/nuartz)
- 데모/문서: [nuartz.vercel.app](https://nuartz.vercel.app)

## 맞는 경우와 맞지 않는 경우

패키지는 기존 Next.js 앱에 노트나 블로그를 넣고 화면을 직접 만들려는 경우에 맞는다. 화면까지 필요하면 저장소의 `apps/web`을 복제해 쓸 수 있다. 바로 쓸 수 있는 완성된 도구를 원하고 React로 고칠 일이 없다면 [Quartz](https://quartz.jzhao.xyz/)가 낫다.

## 구조

저장소는 npm 패키지와 그 패키지를 쓰는 앱으로 나뉜 monorepo다.

```
nuartz/
├── packages/nuartz/     ← npm 패키지 (데이터 레이어)
│   └── src/
│       ├── markdown.ts  ← renderMarkdown()
│       ├── fs.ts        ← getAllMarkdownFiles(), buildFileTree()
│       ├── search.ts    ← buildSearchIndex()
│       └── backlinks.ts ← buildBacklinkIndex()
└── apps/web/            ← 공식 데모/문서 사이트 (Next.js)
```

## 핵심 기능

패키지가 제공하는 기능과 `apps/web`에서 구현한 기능을 나누면 다음과 같다.

| 위치 | 기능 | 설명 |
|------|------|------|
| 패키지 | 마크다운 파싱 | remark/rehype 파이프라인 + OFM(Obsidian Flavored Markdown) 플러그인 |
| 패키지 | Obsidian 문법 | wikilink, callout, tag, highlight |
| 패키지 | 파일 시스템 | `getAllMarkdownFiles()`, `buildFileTree()`, draft 필터링 |
| 패키지 | 백링크 | `buildBacklinkIndex()`, `getBacklinks()` |
| 패키지 | TOC | 헤딩 추출 및 계층 구조 생성 |
| 패키지 | 검색 데이터 | `buildSearchIndex()`로 노트를 검색용 텍스트로 변환 |
| 앱 | 검색 | 처음에는 FlexSearch와 CJK 토크나이저, 2026년 3월 26일부터 Pagefind |
| 앱 | graph view | D3.js로 노트 연결 표시 |
| 앱 | 설정 | `nuartz.config.ts`로 홈페이지, 타이틀 등 변경 |

2026년 12월 기준 최신 버전은 0.5.1이다. 3월 이후 노트 임베드, Canvas와 Bases, 3D 그래프, GitHub Pages 정적 배포, AI 에이전트용 Markdown 출력과 MCP 서버가 추가됐다. 버전별 변경은 [CHANGELOG](https://github.com/syshin0116/nuartz/blob/main/CHANGELOG.md)에 있다.

## 기술 스택

| 레이어 | 기술 |
|--------|------|
| 프레임워크 | Next.js 16 (App Router) |
| UI (`apps/web`) | shadcn/ui + Tailwind v4 |
| 마크다운 | unified + remark + rehype |
| Obsidian 파싱 | Quartz의 OFM을 참고해 직접 구현한 remark 플러그인 |
| 검색 | Pagefind (이전에는 FlexSearch) |
| 그래프 뷰 | D3.js |
| 패키지 매니저 | bun (monorepo) |
| 배포 | Vercel |

## 시리즈

- [[01-Motivation|01. Quartz 대신 직접 만들기로 한 이유]]
- [[02-Quartz-Internals|02. Quartz 플러그인에서 재사용할 수 있는 부분]]
- [[03-Vercel-Deployment|03. 첫 구현과 Vercel 배포에서 만난 문제]]
- [[04-Headless-and-Ecosystem|04. Headless 설계와 레포 생태계 재편]]
- [[05-Publishing|05. npm 배포: 버전 관리와 자동화]]
- [[06-FlexSearch에서-Pagefind로-검색-엔진-마이그레이션|06. FlexSearch에서 Pagefind로 검색 엔진 교체]]

## 관련 프로젝트

- [[Projects/Blog-rag/00-Overview|blog-rag]] - Nuartz 기반 블로그를 RAG 대상으로 실험하는 프로젝트
