---
title: 정적 사이트 생성기(SSG) 비교 - Jekyll vs Hugo vs Hexo
date: 2024-01-03
tags:
- ssg
- jekyll
- hugo
- hexo
- gatsby
- blog
- comparison
draft: false
enableToc: true
description: "GitHub Pages로 배포할 블로그를 새로 만들기 위해 Jekyll, Hexo, Hugo, Gatsby의 언어, 빌드 속도, 배포 방법을 비교하고 Hugo를 먼저 시도하기로 한 이유를 정리한다."
summary: "깃 블로그를 새로 만들기 위해 Jekyll, Hexo, Hugo, Gatsby를 비교한 기록이다. GitHub Star 수와 사용 언어, 장단점, Markdown과 Obsidian 연결, GitHub Pages 배포 여부를 살펴봤다. Obsidian과 연결되고 GitHub Pages에 배포할 수 있다는 조건에서 Hugo 테마를 먼저 찾고, 마음에 들지 않으면 Gatsby를 시도하기로 했다."
published: 2024-01-03
modified: 2026-12-26
---
깃 블로그를 새로 만들려고 알아보던 중, GitHub Pages로 배포할 수 있는 정적 사이트 생성기(SSG, Static Site Generator)가 기존에 쓰던 Jekyll 말고도 Hexo, Hugo, Gatsby 등 많다는 것을 알게 되었다. 네 가지를 비교한 결과 Hugo 테마를 먼저 찾아보기로 했다.

## 선택 조건

새 SSG를 알아보게 된 계기는 다음과 같다.

1. 기존 테마가 마음에 들지 않는다.
2. 새로운 시도를 해보고 싶다.
3. 많이 쓰이는 프레임워크를 써보고 싶다.

반드시 충족해야 하는 조건은 두 가지이다.

1. Obsidian에 연결할 수 있어야 한다(너무 편리하다).
2. GitHub Pages에 배포할 수 있어야 한다.

## 네 가지 SSG 비교

네 가지 모두 Markdown으로 글을 쓰고 GitHub Pages에 배포할 수 있다. 차이는 실행 환경과 빌드 속도, 커스터마이징에 필요한 지식에 있다.

| 항목 | Jekyll | Hexo | Hugo | Gatsby |
|---|---|---|---|---|
| 언어 | Ruby | JavaScript(Node.js) | Go | JavaScript(React) |
| 특징 | GitHub Pages와 통합하기 쉬움 | 렌더링이 빠르고 사용법이 간단함 | 빌드가 매우 빠르고 대규모 사이트에 적합 | React 기반의 웹사이트, 앱 프레임워크 |
| 장점 | 블로그나 개인 웹사이트를 빠르게 설정 | 플러그인과 테마가 많고 블로그 관리가 쉬움 | 설치가 간편하고 내장 기능이 많음 | 성능 최적화, 많은 플러그인 |
| 단점 | Ruby 환경 필요, 사이트가 커지면 빌드가 느려짐 | Node.js 환경 필요, 플러그인과 종속성 문제 가능 | 테마를 고치려면 Go 템플릿 문법을 익혀야 함 | React와 GraphQL을 배워야 하고 간단한 사이트에는 과할 수 있음 |
| Markdown | 가능 | 가능 | 가능 | 플러그인으로 가능 |
| Obsidian 연결 | 가능(Markdown 파일 기반) | 가능(Markdown 파일 기반) | 가능(Markdown 파일 기반) | 가능하지만 설정이 복잡할 수 있음 |
| GitHub Pages 배포 | 가능 | 가능 | 가능 | 가능, 추가 설정 필요 |

Hugo는 Go로 만들었지만 블로그를 쓰는 데 Go 언어를 알 필요는 없다. 테마의 레이아웃을 고칠 때 [Go 템플릿 문법](https://gohugo.io/templates/introduction/)을 사용한다.

### 테마 모음

- Jekyll: [Jekyll Themes](https://jekyllthemes.io/), [Dr. Jekyll's Themes](https://drjekyllthemes.github.io/), [Jekyll Templates](https://www.jekylltemplates.com/)
- Hexo: [Hexo Themes](https://hexo.io/themes/)
- Hugo: [Hugo Themes](https://themes.gohugo.io/)
- Gatsby: [Gatsby Themes](https://www.gatsbyjs.com/plugins/?=gatsby-theme)

## GitHub Star 수

많이 쓰이는 도구를 고르기 위해 GitHub Star 수를 비교했다. 작성 당시(2024년 1월) 순서는 Hugo, Gatsby, Jekyll, Hexo였다.

| SSG | Star 수 |
|---|---|
| Hugo | 69,144 |
| Gatsby | 54,736 |
| Jekyll | 47,294 |
| Hexo | 37,457 |

위 수치는 [Jamstack의 Site Generators 목록](https://jamstack.org/generators/)에서 확인했다. 당시 화면은 다음과 같다.

![Jamstack 사이트 생성기 목록을 GitHub Star 순으로 정렬한 화면. Next.js, Hugo, Gatsby 순으로 표시된다](https://i.imgur.com/9NHYVlP.png)

[Star History](https://star-history.com/)에서는 시간에 따른 변화를 볼 수 있다. 이 차트는 접속 시점의 값으로 갱신된다.

[![Star History Chart](https://api.star-history.com/svg?repos=jekyll/jekyll,hexojs/hexo,gatsbyjs/gatsby,gohugoio/hugo&type=Date)](https://star-history.com/#jekyll/jekyll&hexojs/hexo&gatsbyjs/gatsby&gohugoio/hugo&Date)

언어별로 나눠 본 [ssg-dataset](https://ssg-dataset.streamlit.app/)에서도 네 SSG의 순서는 같다.

![언어별 SSG의 GitHub Star 수 막대그래프. Hugo, Gatsby, Jekyll, Hexo 순으로 많다](https://i.imgur.com/lzPCS5D.png)

## 결론

Obsidian 연결과 GitHub Pages 배포는 네 가지 모두 가능하다. 위 내용을 종합해 Hugo 기반 테마를 먼저 찾아보고, 정 마음에 들지 않으면 Gatsby를 시도해 볼 생각이다. Hugo를 실습한 과정은 [[2024-01-05-Hugo 블로그 생성 연습|Hugo 블로그 생성 연습]]에 정리했다.
