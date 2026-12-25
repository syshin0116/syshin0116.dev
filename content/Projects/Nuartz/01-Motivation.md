---
title: "Nuartz: Quartz를 Next.js로 다시 만들기까지의 여정"
date: 2026-03-01
tags:
  - Projects
  - Nuartz
  - Nextjs
  - Quartz
  - Digital-Garden
draft: false
enableToc: true
description: Quartz 기반 블로그의 UI 한계를 느끼고, Next.js와 shadcn/ui, AI Agent를 결합한 디지털 가든 nuartz를 기획하기까지의 기술 의사결정을 기록한다.
summary: "Obsidian 호환성이 가장 좋은 Quartz로 블로그를 운영하다가, UI를 직접 만들고 AI Agent를 붙이고 싶어 Next.js로 다시 만들기로 했다. 처음에는 Quartz를 통째로 복사해 래핑했지만 Quartz 런타임에 의존하는 스크립트 때문에 막혔고, 필요한 부분만 가져오는 쪽으로 바꿨다. AI Agent는 Next.js와 분리한 LangGraph Python 서버로 만들기로 했다."
---
Quartz로 운영하던 블로그를 Next.js로 다시 만들기로 했다. UI를 직접 만들고 싶었고, 내 노트를 바탕으로 답하는 AI Agent도 붙이고 싶었기 때문이다. 처음에는 Quartz를 통째로 복사해 Next.js로 감싸려 했지만 막혔고, 필요한 부분만 가져오는 쪽으로 바꿨다. 이 글은 그 과정과 AI 스택을 고른 이유를 기록한다.

## Quartz에서 부족했던 점

노트 관리 도구로 Obsidian을 쓰기 시작하면서 웹 퍼블리싱이 필요해졌다. wikilink, callout, backlink, graph view가 웹에서도 똑같이 동작해야 했다. 여러 도구를 찾아보다 Obsidian 볼트를 웹사이트로 변환해 주는 정적 사이트 생성기 [Quartz](https://quartz.jzhao.xyz/)를 골랐다. 찾아본 도구 중 Obsidian 호환성이 가장 좋았다.

한동안은 만족스러웠지만 쓰다 보니 두 가지가 계속 걸렸다.

첫째, UI를 직접 만들고 싶었다. Quartz의 기본 디자인은 나쁘지 않지만, shadcn/ui를 쓰면 커스터마이징 여지가 생기고 React 생태계의 컴포넌트를 자유롭게 쓸 수 있다.

둘째, AI Agent를 붙이고 싶었다. 글을 보여주는 데 그치지 않고, 내 Obsidian 노트를 기반으로 질문에 답하고, 노트 간 연결을 탐색하고, 파일을 검색하는 지식 관리 도구로 확장하고 싶었다.

그래서 Obsidian으로 노트를 관리하고, Next.js와 shadcn/ui로 웹에 서빙하고, LangGraph와 RAG로 채팅을 붙이는 구성을 목표로 잡았다. 프로젝트 이름은 Next.js와 Quartz를 합쳐 nuartz로 지었다.

> [!info]
> 이 글을 쓴 2026년 3월 1일에는 블로그가 아직 Quartz로 서빙되고 있었다. 같은 달에 nuartz로 옮겨서, 지금 이 페이지는 nuartz로 렌더링된 것이다.

## 첫 번째 접근: Quartz를 통째로 복사

처음 떠올린 전략은 Quartz를 그대로 쓰되 Next.js 위에서 돌아가도록 감싸는 것이었다. 혼자 유지보수할 시간이 없으니 Quartz 개발자들의 업데이트를 가져다 쓰자는 생각이었다.

```
upstream/quartz/ (Quartz 소스코드 clone)
    ↓ sync-quartz.ts 스크립트로 복사
packages/nuartz/quartz/ (복사된 Quartz 플러그인)
    ↓ nuartz 코드가 래핑
packages/nuartz/src/ (Next.js 통합 레이어)
```

`sync-quartz.ts` 스크립트가 Quartz 레포를 clone하고 필요한 파일을 복사한다. Quartz가 업데이트되면 스크립트를 다시 돌리면 된다고 봤다.

```typescript
// scripts/sync-quartz.ts
const SYNC_TARGETS = [
  { from: 'quartz/plugins', to: 'plugins' },
  { from: 'quartz/util', to: 'util' },
  { from: 'quartz/components', to: 'components' },
  // ...
]

// upstream Quartz에서 파일 복사
await cp(sourcePath, destPath, { recursive: true })
```

### 복사로는 업데이트를 따라갈 수 없었다

이 스크립트는 "auto-sync"라고 불렀지만 실제로는 소스코드를 `cp`로 복사할 뿐이다. 버전 의존성으로 관리하는 것이 아니어서, Quartz 내부 구조가 바뀌면 복사한 뒤에 타입 에러와 런타임 에러가 난다. 결국 Quartz 내부 변화를 직접 추적해야 하고, 난이도는 포크를 유지보수하는 것과 비슷하다.

### Quartz 스크립트가 Next.js에서 동작하지 않았다

구현은 시작하자마자 막혔다. Quartz의 transformer 플러그인은 inline script를 내보내는데, 이 스크립트들이 Quartz 자체 런타임을 가정하고 있어서 Next.js에서 그대로 쓸 수 없었다. transformer wrapper는 전부 빈 배열을 반환하는 상태로 멈췄다.

```typescript
// packages/nuartz/src/plugins/transformers/index.ts
export function getDefaultTransformers(): QuartzTransformerPluginInstance[] {
  // TODO: inline script 이슈 해결 후 구현
  return []  // ← 아무것도 안 함
}
```

README에는 "✅ Full Obsidian Compatibility"라고 써 있었지만 wikilink도 callout도 처리하지 않았다. 막힌 원인을 파악하려고 Quartz 플러그인 구조를 직접 뜯어봤고, 그 결과 필요한 부분만 가져오기로 했다. 분석 내용은 [[02-Quartz-Internals|Quartz 플러그인 해부]]에 있다.

## AI 스택 선택

### Next.js를 고른 이유

AI Agent 기능에는 LLM을 호출하고 응답을 스트리밍할 서버가 필요하다. Quartz, Astro의 정적 빌드, GitHub Pages는 정적 파일만 제공하므로 별도 서버 없이는 불가능하다. Next.js는 API Routes와 Server Actions로 같은 앱에서 처리할 수 있다.

### Vercel AI SDK 대신 LangGraph

처음에는 Vercel AI SDK를 고려했다. Next.js와의 통합이 가장 깔끔하고, streaming UI도 `useChat` 훅 하나로 된다.

문서를 보니 "Skills"가 내가 생각한 것과 달랐다. Vercel Skills는 `SKILL.md` 파일로 된 프롬프트를 Cursor 같은 코드 에이전트에 로드하는 개념이고, 내가 원한 것은 그래프 기반 skill routing이었다. 당시 문서에서 확인한 한계도 있었다.

- 체크포인팅이 없어 직접 구현해야 한다
- Human-in-the-loop이 없다
- 문서에서 "비결정적(non-deterministic)으로 설계됐다"고 설명한다

내가 원하는 harness 패턴은 LangGraph 쪽 개념에 가까웠다. 2026년 12월 기준으로는 AI SDK도 [도구 실행 전 승인](https://ai-sdk.dev/docs/agents/building-agents)을 `toolApproval` 옵션으로 지원한다. 지금 다시 고른다면 human-in-the-loop 유무는 비교 기준에서 빼야 한다.

### LangGraph JS 대신 Python

| | LangGraph JS | LangGraph Python |
|---|---|---|
| 성숙도 | v1.0.x, production 가능 | 레퍼런스 구현, 가장 성숙 |
| Next.js 통합 | 동일 코드베이스 | 별도 Python 서버 필요 |
| 체크포인팅 | PostgreSQL adapter 있음 | AsyncPostgresSaver (battle-tested) |
| deepagents harness | 있음 ([npm](https://www.npmjs.com/package/deepagents)) | 있음 |
| ML 생태계 | 보통 | 압도적 |
| 새 기능 | Python 이후 도착 | 먼저 나옴 |

LangGraph Python과 deepagents를 골랐다. deepagents는 LangChain이 만든 agent harness 프레임워크로, planning, task decomposition, subagent spawn, skill routing이 구현되어 있다. 벡터 DB, 문서 로더, 임베딩 같은 Python의 ML 생태계와 함께 쓰면 RAG 파이프라인을 만들 때 고를 수 있는 도구도 많다. 처음 이 표에는 JS에 deepagents가 없다고 적었지만, npm 패키지는 2025년 8월부터 있었다. 그래서 Python을 고를 근거로는 ML 생태계와 성숙도만 남는다.

대신 서버가 하나 늘어난다. Next.js와는 기존 `portfolio-ai`처럼 Python 서버를 따로 띄우고 API로 호출해 연결한다. RAG 실험은 [[Projects/Blog-rag/00-Overview|blog-rag]] 프로젝트에서 다룬다.

## 참고자료

- [Quartz - jackyzha0](https://quartz.jzhao.xyz/)
- [Quartz GitHub](https://github.com/jackyzha0/quartz)
- [LangGraph Python Docs](https://langchain-ai.github.io/langgraph/)
- [LangGraph JS Docs](https://docs.langchain.com/oss/javascript/langgraph/overview)
- [Vercel AI SDK Docs](https://ai-sdk.dev/docs/foundations/agents)
- [[LangGraph]]
- [[2025-06-04-Agent Architecture Comparison]]
