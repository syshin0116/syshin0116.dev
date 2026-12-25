---
title: "Quartz 플러그인 해부: 무엇을 재사용할 수 있나"
date: 2026-03-01
tags:
  - Projects
  - Nuartz
  - Quartz
  - remark
  - rehype
  - OFM
draft: false
enableToc: true
description: Quartz 플러그인을 뜯어보고 Next.js에서 재사용할 수 있는 부분과 없는 부분을 나눈 기록. 직접 가져올 가치가 있는 것은 OFM이었다.
summary: "Quartz의 GFM, LaTeX, SyntaxHighlighting 플러그인은 npm 패키지를 감싼 것이라 직접 써도 결과가 같다. Quartz가 직접 구현한 부분은 wikilink, callout, tag를 파싱하는 OFM이다. externalResources는 Quartz 자체 런타임에 의존해 Next.js에서 쓸 수 없고 React 컴포넌트로 대체한다. nuartz는 이후 OFM 파일을 복사하지 않고 파싱 부분만 remark 플러그인으로 다시 구현했다."
---
Quartz는 Obsidian 노트를 웹에 퍼블리싱하는 정적 사이트 생성기다. 이 글은 Quartz의 기능을 Next.js 블로그에서 재사용하려고 플러그인 구조를 뜯어본 기록이다. 마크다운을 변환하는 부분은 재사용할 수 있고, 브라우저에서 실행되는 스크립트는 쓸 수 없다. 변환 플러그인도 상당수는 npm 패키지를 감싼 것이어서, 가져올 가치가 있는 것은 Obsidian 문법을 처리하는 OFM이었다.

Quartz를 통째로 복사해 쓰려던 첫 전략이 막힌 과정은 [[01-Motivation|첫 번째 글]]에 있다. 코드는 [Quartz v4](https://github.com/jackyzha0/quartz/tree/v4) 기준이며, 설명에 필요한 부분만 줄여 옮겼다.

## 플러그인 인터페이스

Quartz의 Transformer 플러그인은 메서드 4개로 구성된다.

```typescript
// quartz/plugins/types.ts
type QuartzTransformerPluginInstance = {
  name: string
  textTransform?: (ctx: BuildCtx, src: string) => string     // 파싱 전 텍스트 변환
  markdownPlugins?: (ctx: BuildCtx) => PluggableList          // remark 플러그인 목록 반환
  htmlPlugins?: (ctx: BuildCtx) => PluggableList              // rehype 플러그인 목록 반환
  externalResources?: (ctx: BuildCtx) => { js, css }         // 브라우저 런타임 리소스
}
```

`markdownPlugins`와 `htmlPlugins`는 remark/rehype 플러그인 배열을 반환한다. Quartz도 unified 파이프라인을 쓰므로, 이 배열은 다른 unified 파이프라인에도 넣을 수 있다. 반면 `externalResources`는 Quartz 런타임에 묶여 있다.

```mermaid
flowchart TB
    P[Transformer 플러그인] --> M[textTransform<br/>markdownPlugins<br/>htmlPlugins]
    P --> E[externalResources]
    M --> U[unified 파이프라인]
    E --> R[Quartz SPA 런타임]
    U --> Y[Next.js에서 재사용 가능]
    R --> N[React 컴포넌트로 대체]
```

## GFM, Latex, SyntaxHighlighting은 npm 패키지 래퍼

GFM(GitHub Flavored Markdown):

```typescript
// quartz/plugins/transformers/gfm.ts
markdownPlugins() {
  return [remarkGfm, smartypants]  // 그냥 npm 패키지 반환
}
htmlPlugins() {
  return [rehypeSlug, rehypeAutolinkHeadings]  // 그냥 npm 패키지 반환
}
```

Latex:

```typescript
// quartz/plugins/transformers/latex.ts
import remarkMath from "remark-math"
import rehypeKatex from "rehype-katex"

markdownPlugins() { return [remarkMath] }
htmlPlugins() { return [[rehypeKatex, { output: "html" }]] }
```

SyntaxHighlighting:

```typescript
// quartz/plugins/transformers/syntax.ts
import rehypePrettyCode from "rehype-pretty-code"

htmlPlugins() { return [[rehypePrettyCode, opts]] }
```

이 세 플러그인은 Quartz 래퍼 없이 npm 패키지를 직접 써도 결과가 같다.

## Quartz가 직접 구현한 부분: OFM

ObsidianFlavoredMarkdown(OFM)은 wikilink, callout, highlight(`==text==`), block reference(`^id`), tag를 파싱한다. 이 로직은 Quartz 개발자들이 직접 구현했다.

```typescript
// quartz/plugins/transformers/ofm.ts - 직접 구현한 정규식들
export const wikilinkRegex = new RegExp(
  /!?\[\[([^\[\]\|\#\\]+)?(#+[^\[\]\|\#\\]+)?(\\?\|[^\[\]\#]*)?\]\]/g
)
export const calloutRegex = new RegExp(/^\[\!([\w-]+)\|?(.+?)?\]([+-]?)/)
export const tagRegex = new RegExp(
  /(?<=^| )#((?:[-_\p{L}\p{Emoji}\p{M}\d])+(?:\/[-_\p{L}\p{Emoji}\p{M}\d]+)*)/gu
)
```

callout은 blockquote 노드의 첫 줄을 정규식으로 확인해 클래스와 `data-callout` 속성을 붙인다.

```typescript
markdownPlugins(ctx) {
  plugins.push(() => {
    return (tree: Root, _file) => {
      visit(tree, "blockquote", (node) => {
        const match = firstLine.match(calloutRegex)
        if (match) {
          node.data = {
            hProperties: {
              className: ["callout", calloutType],
              "data-callout": calloutType,
            }
          }
        }
      })
    }
  })
}
```

플러그인별 출처는 다음과 같다.

| 플러그인 | 출처 |
|---|---|
| Latex | npm 래퍼 (`remark-math`, `rehype-katex`) |
| SyntaxHighlighting | npm 래퍼 (`rehype-pretty-code`) |
| GFM | npm 래퍼 (`remark-gfm`, `rehype-slug`) |
| FrontMatter | npm 래퍼 (`gray-matter`, `remark-frontmatter`) |
| OFM | Quartz 자체 구현 |
| TOC, Links | 부분 자체 구현 |

## externalResources를 Next.js에서 쓸 수 없는 이유

첫 전략을 막았던 inline script는 `externalResources()`에서 나온다. 플러그인이 브라우저에서 실행될 JS/CSS를 선언하는 메서드다.

```typescript
// ofm.ts
externalResources() {
  return {
    js: [
      { script: calloutScript, loadTime: "afterDOMReady", contentType: "inline" },
      { script: checkboxScript, loadTime: "afterDOMReady", contentType: "inline" },
      { script: mermaidScript, loadTime: "afterDOMReady", moduleType: "module" },
    ]
  }
}
```

Quartz 빌드 파이프라인은 이 목록을 모아 생성된 HTML에 `<script>` 태그로 주입한다. callout 접기와 펼치기, mermaid 렌더링이 이렇게 동작한다.

문제는 스크립트가 Quartz 고유 이벤트를 기다린다는 점이다.

```typescript
// callout.inline.ts
document.addEventListener("nav", setupCallout)
//                         ↑
//          Quartz SPA 라우터가 dispatch하는 커스텀 이벤트
//          Next.js에는 이 이벤트가 없음
```

Quartz의 자체 SPA 라우터(`spa.inline.ts`)는 페이지를 이동할 때마다 `nav` 이벤트를 dispatch하고, 스크립트는 이 이벤트를 받아 다시 초기화한다. Quartz는 완전한 `.html` 파일을 생성하고 React 런타임이 없으므로 인터랙션을 `<script>`로 주입해야 한다. Next.js에서는 같은 기능을 React 컴포넌트로 만들면 된다.

```diff
// Quartz 방식
- document.addEventListener("nav", () => {
-   document.querySelectorAll(".callout-title").forEach(el => {
-     el.addEventListener("click", toggle)
-   })
- })

// Next.js 방식
+ function Callout({ type, title, children }) {
+   const [collapsed, setCollapsed] = useState(false)
+   return (
+     <div onClick={() => setCollapsed(!collapsed)}>{title}</div>
+   )
+ }
```

## 재사용 전략

분석 결과에 따라 다음과 같이 나눴다.

- Latex, GFM, SyntaxHighlighting은 npm 패키지를 직접 쓴다
- `externalResources()`는 가져오지 않고 React 컴포넌트로 대체한다
- OFM은 `markdownPlugins()`와 `htmlPlugins()`를 재사용한다

OFM 플러그인을 직접 가져온다면 다음과 같이 연결한다.

```typescript
import { ObsidianFlavoredMarkdown } from "../quartz/plugins/transformers/ofm"

const ofm = ObsidianFlavoredMarkdown({ wikilinks: true, callouts: true })

const processor = unified()
  .use(remarkParse)
  .use(ofm.markdownPlugins({ allSlugs: [] }))  // wikilink, callout, tag 파싱
  .use(remarkRehype)
  .use(ofm.htmlPlugins())                       // block reference, YouTube embed
  .use(rehypeStringify)
```

`ctx.allSlugs`는 broken wikilink 감지 옵션에서만 쓰여서 빈 배열을 넘겨도 된다. 다만 이 예시에는 빠진 것이 있다. `markdownPlugins()`는 상대 경로를 계산할 때 `file.data.slug`를 읽으므로 vfile에 값을 채워야 한다. `textTransform()`도 호출하지 않았다. OFM은 여기서 주석을 지우고, callout 제목 뒤에 줄을 나누고, 표 안의 wikilink를 이스케이프하므로([ofm.ts](https://github.com/jackyzha0/quartz/blob/v4/quartz/plugins/transformers/ofm.ts)) 실제로 쓰려면 파싱 전에 원문에 적용해야 한다.

이 글을 쓸 때는 `ofm.ts` 파일 하나만 복사한다면 sync-quartz 전략도 여전히 의미가 있다고 봤다. 문제는 Quartz 전체를 래핑하려 한 초기 설계였다.

공개된 nuartz는 OFM 파일도 복사하지 않는다. 마크다운을 변환하는 부분만 `remarkWikilink`, `remarkCallout`, `remarkTag` 같은 독립된 remark 플러그인으로 다시 구현했고, 접히는 callout이나 체크박스 같은 인터랙션은 React 컴포넌트가 맡도록 설계했다. 이유는 [DESIGN.md](https://github.com/syshin0116/nuartz/blob/main/DESIGN.md)에 적은 대로 OFM의 `externalResources()`가 React의 이벤트 모델과 맞지 않기 때문이다. 구현 결과는 [[03-Vercel-Deployment|다음 글]]에서 다룬다.
