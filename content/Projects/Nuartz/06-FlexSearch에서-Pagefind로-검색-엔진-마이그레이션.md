---
title: "FlexSearch에서 Pagefind로: nuartz 검색 엔진 마이그레이션"
date: 2026-03-26
tags:
  - Nuartz
  - pagefind
  - flexsearch
  - Search
  - Nextjs
description: "nuartz의 검색 엔진을 FlexSearch에서 Pagefind로 바꾼 이유와 검색 결과 비교, 인덱싱 범위 설정, 적용 방법을 정리한다."
---

Next.js로 빌드하는 nuartz의 검색 엔진을 FlexSearch에서 Pagefind로 바꿨다. Nextra 등 다른 문서 사이트 프레임워크를 조사하다 Pagefind를 발견해 직접 테스트해 보니, 같은 쿼리에서 의도에 맞는 문서가 더 위에 나왔다. 전체 본문을 브라우저로 보내지 않아도 된다는 점도 바꾼 이유다. Pagefind는 CloudCannon에서 만든 정적 사이트 검색 라이브러리로, Rust로 인덱스를 만들고 WASM으로 브라우저에서 검색한다.

## FlexSearch와 Pagefind 비교

| 항목 | FlexSearch (기존 구현) | Pagefind |
|------|-----------|----------|
| 언어 | JavaScript | Rust + WASM |
| 인덱싱 시점 | 런타임 (브라우저) | 빌드 타임 |
| 데이터 전송 | 전체 콘텐츠 전송 (74KB) | 검색에 필요한 조각만 로드 |
| 랭킹 | 토큰 매칭 | BM25 |
| 한국어 처리 | 커스텀 토크나이저 필요 | 별도 설정 없이 동작, 어간 추출은 미지원 |
| 번들 크기 | ~46KB | ~65KB (초기 로드) |

기존 구현은 전체 콘텐츠를 JSON으로 받아 브라우저에서 인덱스를 만들었다. 초기 로드만 보면 Pagefind(~65KB)가 FlexSearch(~46KB)보다 크지만, FlexSearch에는 콘텐츠 JSON(74KB)이 더 필요하고 이 크기는 글이 늘어나는 만큼 커진다.

두 방식은 본문을 브라우저로 보내는 시점이 다르다.

```mermaid
flowchart TB
    subgraph F[FlexSearch]
        direction TB
        F1[전체 본문 JSON 전송] --> F2[브라우저에서 인덱싱] --> F3[검색]
    end
    subgraph P[Pagefind]
        direction TB
        P1[빌드할 때 인덱스 생성] --> P2[검색어에 맞는<br/>인덱스 조각 로드] --> P3[결과의 본문 조각 로드]
    end
```

Pagefind는 검색어와 결과에 필요한 조각만 내려받아 콘텐츠가 늘어도 전송량이 천천히 증가한다. [공식 문서](https://pagefind.app/)는 10,000페이지 사이트의 전체 텍스트 검색을 라이브러리를 포함해 300kB 미만으로 처리할 수 있고, 대부분의 사이트는 100kB에 가깝다고 설명한다.

### 한국어 검색의 한계

[공식 문서](https://pagefind.app/docs/multilingual/)에 따르면 Pagefind는 공백으로 나뉘지 않는 중국어, 일본어, 태국어의 단어 분리를 지원한다. 한국어는 UI 번역만 지원하고 어간 추출은 지원하지 않는다. 조사나 어미가 붙은 형태를 같은 단어로 묶어 주지 않으므로, 한국어 글이 많은 사이트라면 실제 쿼리로 먼저 확인해야 한다. 아래 비교는 영어 문서와 영어 쿼리로 한 것이라 한국어 품질을 보여주지는 않는다.

## 검색 결과 비교

nuartz 문서에서 같은 쿼리로 검색했을 때 1위 결과는 다음과 같다.

| 쿼리 | FlexSearch 1위 | Pagefind 1위 |
|------|---------------|-------------|
| `draft` | Deployment | **Draft Filtering** |
| `config` | Authoring Content | **Configuration** |
| `image` | Authoring Content | **Social Images** |
| `remark plugin` | Architecture | **Processing Pipeline** |

FlexSearch는 키워드가 본문에 있는 문서를 반환했지만 가장 관련성 높은 문서를 1위로 올리지 못했다. 기존 구현이 쿼리의 각 토큰이 들어 있는 문서의 교집합만 구하고 관련도 점수로 다시 정렬하지 않은 영향도 있으므로, FlexSearch 자체의 한계로 볼 수는 없다. Pagefind는 단어 빈도와 문서 길이를 점수에 반영하고, [제목에 나온 단어에 더 높은 가중치](https://pagefind.app/docs/ranking/)를 준다. 1위로 올라온 문서는 대부분 제목에 쿼리의 단어가 들어 있다.

쿼리 4개로 1위만 비교한 결과라 전반적인 검색 품질을 잰 수치는 아니다.

## 본문만 인덱싱하기

Pagefind를 처음 적용했을 때는 `graph view`를 검색하면 "Table of Contents" 페이지가 1위로 나왔다. 네비게이션, 사이드바, 푸터의 UI 텍스트까지 인덱싱했기 때문이다. Pagefind는 [`<nav>`와 `<footer>` 요소를 기본으로 건너뛰지만](https://pagefind.app/docs/indexing/), 다른 태그로 만든 UI는 본문과 함께 인덱싱한다.

메인 콘텐츠 영역에 `data-pagefind-body` 속성을 지정하면 그 영역만 인덱싱한다. 사이트의 어느 페이지든 이 속성을 쓰면 속성이 없는 페이지는 인덱스에서 빠진다.

```tsx
<article data-pagefind-body>
  {/* 본문 콘텐츠만 인덱싱 대상 */}
  <MDXContent />
</article>
```

이 속성을 추가하자 인덱싱 대상 페이지가 91개에서 57개로 줄었고, UI 텍스트 때문에 엉뚱한 페이지가 올라오던 문제가 사라졌다.

## 구현 방법

### 1. 빌드 타임 인덱싱

`next build`가 끝난 뒤 Pagefind를 실행한다.

```json
{
  "scripts": {
    "build": "next build --webpack && pagefind --site .next/server/app --output-path public/pagefind"
  }
}
```

Pagefind는 빌드된 HTML을 읽어 인덱스를 만들고 `public/pagefind/`에 저장한다.

### 2. Command Palette에서 동적 로드

검색 UI는 기존 command-palette 컴포넌트를 유지하고 검색 엔진만 교체했다. `pagefind.js`는 빌드 뒤에 생기는 파일이라 번들러가 import를 해석하지 않게 해야 한다.

```ts
let pagefind: PagefindInstance | null = null;

async function getPagefind() {
  if (!pagefind) {
    pagefind = await import(
      /* webpackIgnore: true */ "/pagefind/pagefind.js"
    );
    await pagefind.init();
  }
  return pagefind;
}
```

### 3. 개발 모드 fallback

Pagefind 인덱스는 빌드 후에만 존재하므로 `next dev` 중에는 없을 수 있다. 인덱스를 불러오지 못하면 기존 API route 기반 검색을 쓴다.

```ts
async function search(query: string) {
  try {
    const pf = await getPagefind();
    return await pf.search(query);
  } catch {
    return fetchFromApiRoute(query);
  }
}
```

## 이후 바뀐 점

`.next/server/app`은 Next.js의 내부 출력 경로라 버전에 따라 달라질 수 있다. 이 블로그에서는 Next.js 16.3.8부터 Vercel 빌드가 HTML을 다른 경로에 쓰기 시작해, 원래 경로 구조로 되돌린 뒤 Pagefind를 실행하는 스크립트를 따로 두었다. HTML을 하나도 찾지 못하면 빌드가 실패한다.

2026년 12월 기준 nuartz는 Next.js 출력물을 읽지 않고, 렌더링한 노트의 HTML을 Pagefind Node API에 직접 넘겨 `bun run generate` 단계에서 인덱스를 만든다. 그래서 개발 모드에서도 같은 인덱스를 쓴다.

## Pagefind가 맞는 경우

빌드할 때 HTML이 만들어지는 정적 사이트라면 검색 서버 없이 붙일 수 있고, 글이 늘어도 초기 로드가 거의 커지지 않는다. 요청마다 내용이 달라지는 페이지나 로그인 뒤에만 보이는 콘텐츠처럼 빌드 시점에 HTML이 없는 자료에는 맞지 않는다.
