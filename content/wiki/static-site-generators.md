---
title: "정적 사이트 생성기(SSG) 비교"
tags:
  - ssg
  - blog
  - jekyll
  - hugo
  - gatsby
  - frontend
  - github-pages
  - comparison
summary: "GitHub Pages 배포용 SSG 중 Jekyll(Ruby), Hugo(Go), Hexo(Node.js), Gatsby(React)를 비교한 가이드다. Jekyll은 GitHub Pages와 통합하기 쉽고, Hugo는 빌드가 매우 빠르며 대규모 사이트에 적합하다. Hyde 테마 기반 Jekyll 포트폴리오 블로그 설정 방법도 포함한다."
sources:
  - content/Tools/2024-01-03-Git Blog SSG 비교.md
  - content/Tools/2024-01-01-깃 블로그 생성.md
  - content/Tools/2024-01-05-Hugo 블로그 생성 연습.md
  - content/Tools/Git/2023-12-11-Git Blog Themes.md
status: budding
confidence: high
reviewed: null
created: 2026-04-26
updated: 2026-12-26
draft: false
---

## Key Claims

- SSG(Static Site Generator)는 Markdown 파일을 정적 HTML로 변환해 GitHub Pages 등에 호스팅하는 도구다.[^1]
- **Jekyll**: Ruby 기반, GitHub Pages와 통합하기 쉬움. 블로그를 빠르게 설정할 수 있음. 단점: 사이트가 커지면 빌드가 느려짐, Ruby 환경 필요.[^1]
- **Hugo**: Go 기반, 빌드가 매우 빠르고 대규모 사이트에 적합. 단점: 테마를 고치려면 Go 템플릿 문법을 익혀야 함.[^1]
- **Hexo**: Node.js 기반, 빠른 렌더링, 풍부한 플러그인. 단점: Node.js 종속성 이슈 가능.[^1]
- **Gatsby**: React 기반, 성능 최적화와 많은 플러그인. 단점: React와 GraphQL을 배워야 하고 간단한 사이트에는 과할 수 있음.[^1]
- Fork한 저장소의 커밋은 GitHub 잔디(contribution)에 집계되지 않는다. ZIP으로 받아 새 저장소를 만들거나, `git clone`으로 받았다면 원격을 자신의 새 저장소로 바꾼다.[^2]
- Jekyll Hyde 테마(chemistryx/hyde)는 2023년 9월에 보관 처리되어 더는 업데이트되지 않는다.[^2]
- Hugo가 레이아웃 파일을 찾지 못하면 `found no layout file` 경고와 함께 Page Not Found가 나온다. 테마를 `themes/` 아래에 두고 `hugo.toml`에 등록했는지 확인한다.[^3]

## Examples / Code

SSG 비교 표:

| | Jekyll | Hugo | Hexo | Gatsby |
|---|---|---|---|---|
| 언어 | Ruby | Go | Node.js | React/JS |
| 빌드 속도 | 사이트가 커지면 느려짐 | 매우 빠름 | 빠름 | 원문에 없음 |
| GitHub Pages | 통합하기 쉬움 | 가능 | 가능 | 가능, 추가 설정 필요 |

Jekyll `_config.yml` 기본 설정:

```yaml
title: My Blog
description: 포트폴리오 블로그
url: "https://username.github.io"
github: username
google_analytics: "G-XXXXXXXXXX" # Google Analytics 4 측정 ID
```

## Footnotes

[^1]: content/Tools/2024-01-03-Git Blog SSG 비교.md
[^2]: content/Tools/2024-01-01-깃 블로그 생성.md
[^3]: content/Tools/2024-01-05-Hugo 블로그 생성 연습.md
