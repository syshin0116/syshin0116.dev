---
title: "Nuartz 첫 배포: 구현 내용과 Vercel에서 만난 것들"
date: 2026-03-06
tags:
  - Projects
  - Nuartz
  - Vercel
  - Nextjs
  - Deployment
  - debugging
draft: false
enableToc: true
description: Nuartz의 첫 구현 구조와, Vercel 배포에서 만난 workspace 프로토콜, Turbopack 문제, 그래프 뷰와 KaTeX, 한국어 검색 버그의 원인과 해결을 기록한다.
summary: "monorepo 구조와 3-column 레이아웃을 구현하고 Vercel에 첫 배포를 시도했다. workspace 프로토콜 문제는 monorepo 루트에서 설치해서, Turbopack의 worker_threads 오류는 webpack 빌드로 돌려서 해결했다. D3 graph view 노드 좌표, KaTeX CSS 누락, 한국어 FlexSearch 토크나이저도 함께 고쳤다."
---
Obsidian 노트를 Next.js로 서빙하는 라이브러리 Nuartz의 Phase 1을 구현하고 Vercel에 처음 배포했다. 빌드를 막은 문제는 두 가지였고, 배포 뒤 화면에서 네 가지를 더 고쳤다. 구현 전략을 고른 과정은 [[02-Quartz-Internals|Quartz 플러그인 해부]]에서 다뤘다.

| 증상 | 원인 | 해결 |
|---|---|---|
| Vercel에서 `Can't resolve 'nuartz'` | `apps/web`에서 설치해 `workspace:*`를 풀지 못함 | monorepo 루트에서 설치하고 패키지를 먼저 빌드 |
| `cannot handle filepath worker_threads` | FlexSearch가 참조하는 Node.js 모듈을 Turbopack이 처리하지 못함 | 프로덕션 빌드를 webpack으로 전환 |
| 그래프 노드가 한 점에 겹침 | 수동 `tick()`은 tick 이벤트를 발생시키지 않음 | 좌표를 DOM에 적용하는 함수를 직접 호출 |
| 수식이 깨짐 | KaTeX CSS 누락 | `katex.min.css` import |
| 헤딩 텍스트가 밀림 | 앵커 아이콘이 텍스트 앞에 붙음 | `behavior: "append"` |
| 한국어 검색이 안 됨 | 단순 문자열 포함 검색 | FlexSearch와 CJK 토크나이저 |

## 구현 구조

### monorepo

```
nuartz/
├── packages/nuartz/          ← 마크다운 처리 라이브러리
│   └── src/
│       ├── markdown.ts       ← renderMarkdown() - unified 파이프라인
│       ├── fs.ts             ← getAllMarkdownFiles(), buildFileTree()
│       ├── search.ts         ← buildSearchIndex()
│       └── backlinks.ts      ← buildBacklinkIndex(), getBacklinks()
└── apps/web/                 ← Next.js 16 앱 (Turbopack)
    ├── app/
    │   ├── layout.tsx        ← Header + NavSidebar + CommandPalette
    │   ├── page.tsx          ← 최근 노트 리스트 (홈)
    │   ├── [...slug]/        ← 노트 상세 (3-column: nav | content | ToC)
    │   ├── tags/             ← 태그 목록
    │   └── tags/[tag]/       ← 태그별 노트 리스트
    └── components/
        ├── layout/           ← Header, NavSidebar, MobileNav
        ├── ui/               ← shadcn 컴포넌트 10종
        ├── toc.tsx           ← 오른쪽 목차 (IntersectionObserver)
        ├── backlinks.tsx     ← 역링크 표시
        ├── breadcrumb.tsx    ← 경로 표시
        └── command-palette.tsx ← Cmd+K 전역 검색
```

### 노트 상세 페이지

왼쪽에 파일 트리, 가운데에 본문과 백링크, 오른쪽에 목차를 둔 3-column 구성이다.

```
┌──────────┬──────────────────────────────┬──────────┐
│ NavSide  │  Home > folder > Note        │  ToC     │
│ bar      │  ─────────────────────────   │          │
│ (260px)  │  # Title                     │ On page  │
│          │  #tag  2026-03-01            │ ▸ Sec 1  │
│          │  ─────────────────────────   │   Sub    │
│          │  content...                  │ ▸ Sec 2  │
│          │                              │          │
│          │  Linked from (N)             │          │
└──────────┴──────────────────────────────┴──────────┘
```

### 개발 환경에서 스타일이 적용되지 않던 문제

bun workspace에서는 CSS 패키지의 hoisting이 문제였다. `tw-animate-css` 같은 third-party 패키지가 root `node_modules/`로 hoist되는데, Turbopack의 CSS `@import` resolver가 앱 디렉토리 위로 올라가지 못해서 `Module not found` 에러가 났다. `next.config.ts`에 `turbopack.root`를 monorepo 루트로 설정해서 해결했다.

또 `postcss.config.mjs`가 없어서 `@tailwindcss/postcss`가 전혀 실행되지 않았다. Tailwind utility 클래스(`flex`, `border`, `bg-muted` 등)가 CSS에 생성되지 않아 화면에 스타일이 아예 적용되지 않았다. postcss 설정 파일을 추가해 해결했다.

## Vercel 배포

### workspace 프로토콜 문제

첫 Vercel 배포는 빌드에서 실패했다.

```
Module not found: Can't resolve 'nuartz'
```

Vercel은 `apps/web` 디렉토리 기준으로 `bun install`을 실행했다. 그런데 `package.json`에는 `"nuartz": "workspace:*"`로 선언되어 있고, `workspace:*` 프로토콜은 monorepo 루트에서 설치해야 풀린다. 그래서 `apps/web/vercel.json`에 install/build 커맨드를 직접 지정했다.

```json
{
  "installCommand": "cd ../.. && bun install --frozen-lockfile",
  "buildCommand": "cd ../.. && bun run build:pkg && cd apps/web && next build --webpack"
}
```

monorepo 루트로 올라가서 설치하고, 먼저 `packages/nuartz`를 빌드한 뒤 Next.js 앱을 빌드하는 순서다. `--webpack` 플래그는 다음 문제를 해결하면서 추가했다.

### Turbopack과 worker_threads 충돌

두 번째 배포 시도에서 다른 에러가 나왔다.

```
NftJsonAsset: cannot handle filepath worker_threads
```

FlexSearch가 내부에서 `worker_threads` (Node.js 내장 모듈)를 참조하는데, Turbopack이 이 파일을 추적하다가 처리하지 못했다.

처음에는 `next.config.ts`에 Turbopack alias를 추가했다.

```ts
turbopack: {
  resolveAlias: { "worker_threads": { browser: false } }
}
```

이번에는 Vercel 빌드에서 `"boolean values are invalid in exports field entries"` 에러가 났다. Turbopack이 browser 필드의 boolean을 처리하지 못했다. 결국 프로덕션 빌드는 webpack으로 되돌렸다.

```ts
// next.config.ts
const nextConfig: NextConfig = {
  transpilePackages: ["nuartz"],
  webpack: (config, { isServer }) => {
    if (!isServer) {
      config.resolve.fallback = {
        ...config.resolve.fallback,
        worker_threads: false,  // 브라우저 번들에서 빈 모듈로 처리
      }
    }
    return config
  },
}
```

[Next.js 16부터는 `next build`도 Turbopack이 기본](https://nextjs.org/docs/app/api-reference/turbopack)이라 설정만 바꿔서는 부족하고 `next build --webpack`으로 실행해야 한다. Turbopack은 개발(`bun dev`)에서만 썼다.

이 충돌은 FlexSearch 때문에 생겼고, 이후 [[06-FlexSearch에서-Pagefind로-검색-엔진-마이그레이션|Pagefind로 교체]]하면서 `worker_threads` fallback도 지웠다. 2026년 12월 기준 `apps/web`은 여전히 webpack으로 빌드한다.

## 배포 후 고친 버그

### Graph View: 노드가 전부 (0,0)에 몰림

그래프 뷰를 열면 모든 노드가 왼쪽 상단 한 점에 겹쳐서 나타났다.

```ts
// 문제가 있던 코드
sim.stop()
for (let i = 0; i < 300; i++) sim.tick()  // 시뮬레이션 미리 실행

sim.on("tick", () => {
  node.attr("transform", d => `translate(${d.x},${d.y})`)
})
```

D3 force simulation에서 `sim.tick()`을 수동으로 호출하면 `sim.on("tick", callback)`이 실행되지 않는다. [D3 문서](https://d3js.org/d3-force/simulation#simulation_tick)에 따르면 이벤트는 내부 타이머가 돌 때만 발생하는데, 이 코드는 `sim.stop()`으로 타이머를 멈춘 상태였다.

```ts
// 수정된 코드
const updatePositions = () => {
  link
    .attr("x1", d => (d.source as SimNode).x!)
    .attr("y1", d => (d.source as SimNode).y!)
    .attr("x2", d => (d.target as SimNode).x!)
    .attr("y2", d => (d.target as SimNode).y!)
  node.attr("transform", d => `translate(${d.x},${d.y})`)
}

sim.on("tick", updatePositions)
updatePositions()  // ← 즉시 호출 - 정지된 상태에서도 좌표 적용
```

미리 실행한 시뮬레이션 결과는 노드 객체(`d.x`, `d.y`)에 이미 저장되어 있으므로, DOM에 적용하는 함수를 한 번 직접 호출하면 된다.

### KaTeX: 수식이 깨져서 출력됨

LaTeX 문서를 열면 `\frac`, `\sum` 같은 수식이 깨져 보였다. CSS를 import하지 않았기 때문이다. `rehype-katex`는 HTML 구조만 생성하고, 실제 수식처럼 보이게 하는 스타일은 `katex/dist/katex.min.css`를 별도로 로드해야 한다.

```ts
// apps/web/app/layout.tsx에 추가
import "katex/dist/katex.min.css"
```

Quartz는 플러그인 `externalResources()`에서 KaTeX CSS를 자동으로 주입했다. nuartz에서는 앱이 직접 import해야 한다.

### 헤딩 앵커: 텍스트가 오른쪽으로 밀림

앵커 아이콘이 제목 앞에 붙어 텍스트를 밀고 있어서 뒤로 옮겼다.

```ts
// 이전: behavior: "prepend" - 아이콘을 텍스트 앞에 추가
// 수정: behavior: "append" - 아이콘을 텍스트 뒤에 추가
rehypeAutolinkHeadings({ behavior: "append" })
```

### 검색: 한국어가 검색되지 않음

기존 검색은 단순한 `String.includes(query)` 방식이었다. FlexSearch와 CJK-aware 토크나이저로 교체했다.

```ts
// 한국어/일본어/중국어 처리: 각 글자를 별개 토큰으로
function cjkEncoder(str: string): string[] {
  const tokens: string[] = []
  let buf = ""
  for (const char of str.toLowerCase()) {
    const cp = char.codePointAt(0)!
    const isCJK =
      (cp >= 0x3040 && cp <= 0x309f) ||  // 히라가나
      (cp >= 0x30a0 && cp <= 0x30ff) ||  // 가타카나
      (cp >= 0x4e00 && cp <= 0x9fff) ||  // 한자
      (cp >= 0xac00 && cp <= 0xd7af)     // 한글
    if (isCJK) {
      if (buf) { tokens.push(buf); buf = "" }
      tokens.push(char)
    } else if (char === " ") {
      if (buf) { tokens.push(buf); buf = "" }
    } else {
      buf += char
    }
  }
  if (buf) tokens.push(buf)
  return tokens
}
```

한국어는 조사와 어미가 단어에 붙어서 공백 단위 토큰만으로는 "머신러닝을" 같은 형태를 찾기 어렵다. 그래서 글자마다 토큰을 만들었다. 대신 토큰이 글자 하나라 구별력이 약하고, 같은 글자가 들어간 무관한 문서도 걸릴 수 있다.

## 홈페이지 설정과 문서 정비

홈 화면을 고를 수 있도록 `nuartz.config.ts`에 `homePage` 옵션을 추가했다:

```ts
export const config: NuartzConfig = {
  homePage: "index",  // "index" | "recent"
}
```

- `"index"`: `content/index.md`를 렌더링해서 홈으로 표시
- `"recent"`: 최근 노트 리스트
- `content/index.md`가 없으면 자동으로 `"recent"` 폴백

전체 문서도 실제 코드베이스와 대조했다.

| 파일 | 문제 | 수정 |
|------|------|------|
| `features/index.md` | citations, i18n이 구현된 것처럼 표시 | Planned 섹션으로 이동 |
| `plugins/index.md` | `rehypeToc` (존재하지 않는 플러그인) | `rehypeExtractToc`으로 수정 |
| `docs/index.md` | FlexSearch를 "Pagefind"로 잘못 표기 | 수정 |

"있으면 좋겠다"고 생각한 기능을 문서에 먼저 써두면 구현하지 않았는데도 있는 것처럼 보인다. 아직 없는 기능은 "Planned" 섹션에 넣기로 했다.

## 돌아보며

Quartz는 완성도 높은 정적 사이트 생성기이고, 라이브러리로 쓰도록 만든 것은 아니다. 내부를 뜯어 다른 프레임워크에 끼워 맞추려던 첫 시도는 처음부터 설계가 맞지 않았다.

재사용할 가치가 있던 것은 wikilink와 callout을 파싱하는 OFM의 로직이었다. nuartz는 이 부분을 remark 플러그인으로 구현하고, 수식과 코드 하이라이팅 같은 나머지는 npm 패키지를 그대로 썼다.
