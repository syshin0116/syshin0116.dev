---
title: "Nuartz npm 배포: 버전 관리와 자동화"
date: 2026-03-06
tags:
  - Projects
  - Nuartz
  - npm
  - cicd
  - github-actions
draft: false
enableToc: true
description: Nuartz를 npm에 배포하고 CHANGELOG로 버전을 관리하며 GitHub Actions로 publish를 자동화한 과정과, dist 누락 이후 추가한 검사를 기록한다.
summary: "0.1.0을 수동으로 첫 배포하고, CHANGELOG.md로 버전 히스토리를 관리하고, git 태그를 push하면 GitHub Actions가 npm에 publish하는 파이프라인을 만들었다. 이후 dist가 빠진 패키지가 배포되는 문제를 겪어 지금은 publish 전에 패키지 내용을 확인하고, npm 토큰 대신 trusted publishing을 쓴다."
---
Obsidian 노트를 Next.js로 서빙하는 라이브러리 Nuartz를 npm 패키지로 배포했다. 첫 버전은 수동으로 올렸고, 다음부터는 `v*` 태그를 push하면 GitHub Actions가 build와 publish를 처리하게 했다. 자동화한 뒤에도 빌드 결과물이 빠진 버전이 올라간 적이 있어, 지금은 publish 전에 패키지 내용과 버전을 확인한다. UI 없는 라이브러리로 남기로 한 설계 결정은 [[04-Headless-and-Ecosystem|이전 글]]에서 다뤘다.

## 첫 배포는 수동으로

npm에 올라가는 것은 `packages/nuartz`다.

```bash
cd packages/nuartz
bun run build
npm publish --access public
```

`--access public`은 scoped 패키지(`@scope/name`)를 처음 공개할 때 필요하다. `nuartz`처럼 scope가 없는 패키지는 [항상 공개](https://docs.npmjs.com/cli/v11/commands/npm-publish)되므로 없어도 되지만, 의도를 드러내려고 남겨 두었다.

## CHANGELOG.md는 직접 편집

버전이 쌓이면 어느 버전에 무엇이 들어갔는지 추적하기 어려워진다. CHANGELOG.md를 프로젝트 루트에 두고 릴리즈할 때마다 직접 편집한다.

Changesets도 검토했다. 코드를 바꿀 때마다 `.changeset/` 폴더에 변경 메모를 커밋해두면, `changeset version` 명령이 CHANGELOG.md 생성과 package.json 버전 bump를 한 번에 처리한다. 여러 사람이 PR 단위로 변경을 모으는 프로젝트에는 맞지만, 혼자 하는 프로젝트에는 직접 편집으로 충분하다.

```markdown
## [0.1.1] - 2026-03-06

### Fixed
- FlexSearch CJK 토크나이저 - 한국어 검색 수정
- KaTeX CSS 주입
- Heading anchor 위치 수정
- defineConfig baseUrl 타입 보장

## [0.1.0] - 2026-03-01

Initial release.

### Added
- renderMarkdown() - wikilink, callout, highlight, 수식, 코드 하이라이팅
- getAllMarkdownFiles(), buildFileTree()
- buildSearchIndex() - FlexSearch CJK 지원
- buildBacklinkIndex() / getBacklinks()
- nuartz.config.ts 설정 시스템
```

## 태그 push로 publish 자동화

매번 수동으로 하면 실수가 생긴다. `v*` 태그를 push하면 build와 publish를 실행하는 워크플로를 만들었다.

```yaml
# .github/workflows/publish.yml
name: Publish

on:
  push:
    tags:
      - "v*"

jobs:
  publish:
    runs-on: ubuntu-latest
    steps:
      - uses: actions/checkout@v4
      - uses: oven-sh/setup-bun@v2
      - run: bun install --frozen-lockfile
      - run: bun run --cwd packages/nuartz build
      - run: bun publish --cwd packages/nuartz --access public
        env:
          NPM_TOKEN: ${{ secrets.NPM_TOKEN }}
          NPM_CONFIG_TOKEN: ${{ secrets.NPM_TOKEN }}
```

사전에 GitHub 레포의 Settings → Secrets에 npm Access Token을 `NPM_TOKEN`으로 등록해야 한다.

이후 릴리즈 절차는 다음과 같다.

```bash
# 1. CHANGELOG.md에 새 버전 섹션 추가
# 2. package.json 버전 bump 후 두 변경을 커밋
# 3. 태그 push
git tag v0.1.2
git push --tags
```

## 자동화 이후 고친 점

### 0.1.2에 dist가 빠졌다

npm에 올라간 0.1.0과 0.1.2에는 빌드 결과물인 `dist/`가 없다. `npm publish`는 성공했지만 설치한 쪽에서는 모듈을 찾지 못했고, 0.1.3에서 `dist/`를 포함해 고쳤다. publish 성공 여부만으로는 이런 문제를 알 수 없다. 패키지에 들어갈 파일은 배포 전에 다음 명령으로 확인할 수 있다.

```bash
npm pack --dry-run --workspace packages/nuartz
```

지금은 이 명령을 CI와 publish 워크플로에서 모두 실행한다.

### npm 토큰을 없앴다

2026년 9월에는 `NPM_TOKEN`을 쓰는 방식에서 npm의 [trusted publishing](https://docs.npmjs.com/trusted-publishers)으로 바꿨다. npm이 GitHub Actions의 OIDC 신원을 확인하므로 수명이 긴 쓰기 토큰을 저장소에 보관하지 않아도 된다. 위 워크플로를 새로 만든다면 이 방식을 먼저 검토하는 편이 낫다.

2026년 12월 기준 [publish.yml](https://github.com/syshin0116/nuartz/blob/main/.github/workflows/publish.yml)의 순서는 다음과 같다.

```mermaid
flowchart TB
    T[v* 태그 push] --> V[태그와 package.json<br/>버전 일치 확인]
    V --> C[타입 검사, 테스트, 빌드]
    C --> P[npm pack으로<br/>패키지 내용 출력]
    P --> U[OIDC로 npm publish]
```

앞 단계가 실패하면 publish하지 않는다. 다만 `npm pack --dry-run`은 파일 목록을 출력할 뿐 `dist/` 누락을 실패로 처리하지는 않으므로 로그를 직접 봐야 한다.

시리즈의 다른 글은 [[Projects/Nuartz/00-Overview|Nuartz 개요]]에 모았다.
