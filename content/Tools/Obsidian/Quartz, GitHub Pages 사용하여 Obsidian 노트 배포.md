---
title: Quartz, GitHub Pages 사용하여 Obsidian 노트 배포
date: 2025-03-06
tags:
- obsidian
- Quartz
- github-pages
- blog
draft: false
enableToc: true
description: "Obsidian 노트를 Quartz로 정적 사이트로 만들고 GitHub Actions로 GitHub Pages에 배포하는 방법을 Quartz 4 기준으로 설명한다."
summary: "Obsidian에서 쓴 마크다운 노트를 Quartz로 정적 웹사이트로 만들고 GitHub Pages에 배포하는 과정을 정리한다. Quartz 저장소를 클론해 내 저장소와 연결하고, GitHub Actions 워크플로로 배포를 자동화하고, 필요하면 사용자 정의 도메인을 연결한다. 본문은 Quartz 4.4.0 기준이며, 현재 기본 버전인 Quartz 5에서 달라진 점을 함께 적었다."
published: 2025-03-06
modified: 2026-12-25
---
Obsidian에서 쓴 마크다운 노트를 Quartz로 정적 웹사이트로 변환해 GitHub Pages에 배포하는 방법이다. 저장소를 한 번 설정해 두면 이후에는 `npx quartz sync`로 노트를 올릴 때마다 GitHub Actions가 사이트를 다시 배포한다.

![Obsidian에서 쓴 노트를 정적 사이트 생성기 Quartz가 변환하고 GitHub Pages가 호스팅하는 흐름](https://i.imgur.com/r5O2hdl.png)

> [!note] 2026년 12월 기준 Quartz 5
> 본문은 Quartz 4.4.0으로 작성했다. 지금 저장소를 클론하면 기본 브랜치 `v5`를 받고, 본문과 같은 버전은 `v4` 브랜치에 있다. v5로 따라 할 때 달라지는 점은 다음과 같다.
> - Node.js 22.22 이상이 필요하다.
> - 설정 파일이 `quartz.config.ts`에서 `quartz.config.yaml`로 바뀌었다.
> - 배포 워크플로에 `npx quartz plugin install` 단계가 추가됐다. 최신 파일은 [호스팅 문서](https://quartz.jzhao.xyz/hosting)에 있다.
> - 기존 v4 사이트를 옮길 때는 [마이그레이션 문서](https://quartz.jzhao.xyz/migrating-from-quartz-4)를 먼저 읽는다. URL이 모두 소문자로 바뀐다.

이 블로그는 이 방법으로 운영하다가 2026년 3월에 직접 만든 Nuartz로 옮겼다. 이유는 [[Projects/Nuartz/01-Motivation|Nuartz를 만든 이유]]에 적었다.

## 1. Quartz 초기화

Quartz를 클론하고, 의존성을 설치한 후 프로젝트를 초기화한다.

```bash
git clone https://github.com/jackyzha0/quartz.git
cd quartz
npm i
npx quartz create
```

`create`가 묻는 항목은 이렇게 골랐다.

- 콘텐츠: 처음부터 시작하면 Empty Quartz를 선택한다. 기존 볼트가 있다면 폴더를 복사하거나 심볼릭 링크로 연결하는 항목을 고른다.
- 링크 해석 방식: Obsidian의 링크 형식과 맞춘다. 나는 기본값인 Treat links as shortest path를 선택했다.

![npx quartz create 실행 화면. Empty Quartz, Copy an existing folder, Symlink an existing folder 중 Empty Quartz를 선택했다](https://i.imgur.com/z1HbfPW.png)
![링크 해석 방식 선택 화면. 기본값인 Treat links as shortest path를 선택했다](https://i.imgur.com/J5VcxZh.png)

## 2. 내 GitHub 저장소와 연결

공식 저장소에서 클론했기 때문에 기본 remote(`origin`)가 Quartz 저장소를 가리킨다. 이를 내 저장소로 바꾸고, 공식 저장소는 업데이트를 받을 `upstream`으로 추가한다.

```bash
# 현재 remote 저장소 확인
git remote -v
 
# origin remote를 자신의 GitHub 저장소로 변경
git remote set-url origin https://github.com/syshin0116/syshin0116.github.io.git
 
# 공식 Quartz 저장소의 업데이트를 받기 위해 upstream remote 추가
git remote add upstream https://github.com/jackyzha0/quartz.git
```

저장소 이름을 `사용자이름.github.io`로 만들면 사이트 주소가 `https://사용자이름.github.io/`가 된다. 다른 이름이면 `https://사용자이름.github.io/저장소이름/`이 된다. 자세한 절차는 Quartz 공식 문서의 [Setting up your GitHub repository](https://quartz.jzhao.xyz/setting-up-your-github-repository)에 있다.

## 3. GitHub Actions로 배포 자동화

### 워크플로 작성

`.github/workflows/deploy.yml` 파일을 만든다. Quartz 4의 기본 브랜치는 `v4`지만 나는 `main`으로 바꿔 사용했다.

```yml
name: Deploy Quartz site to GitHub Pages

on:
  push:
    branches:
      - main

permissions:
  contents: read
  pages: write
  id-token: write

concurrency:
  group: "pages"
  cancel-in-progress: false

jobs:
  build:
    runs-on: ubuntu-22.04
    steps:
      - uses: actions/checkout@v4
        with:
          fetch-depth: 0 # git 이력 전체를 가져옴
      - uses: actions/setup-node@v4
        with:
          node-version: 22
      - name: Install Dependencies
        run: npm ci
      - name: Build Quartz
        run: npx quartz build
      - name: Upload artifact
        uses: actions/upload-pages-artifact@v3
        with:
          path: public

  deploy:
    needs: build
    environment:
      name: github-pages
      url: ${{ steps.deployment.outputs.page_url }}
    runs-on: ubuntu-latest
    steps:
      - name: Deploy to GitHub Pages
        id: deployment
        uses: actions/deploy-pages@v4
```

>[!Note]- 브랜치를 `main`으로 바꿨다면 `quartz/cli/constants.js` 파일도 수정해야 한다.
>```javascript
>import path from "path"
>import { readFileSync } from "fs"
>
>export const ORIGIN_NAME = "origin"
>export const UPSTREAM_NAME = "upstream"
>export const QUARTZ_SOURCE_BRANCH = "main" // 브랜치 업데이트
>export const cwd = process.cwd()
>export const cacheDir = path.join(cwd, ".quartz-cache")
>export const cacheFile = "./quartz/.quartz-cache/transpiled-build.mjs"
>export const fp = "./quartz/build.ts"
>export const { version } = JSON.parse(readFileSync("./package.json").toString())
>export const contentCacheFolder = path.join(cacheDir, "content-cache")
>``` 
>
> 이 값은 내 저장소와 동기화하는 `npx quartz sync`와 공식 저장소의 업데이트를 받는 `npx quartz update`가 함께 쓴다. 공식 저장소에는 `main` 브랜치가 없으므로, 업데이트할 때는 `git pull upstream v4`를 직접 실행해야 한다.

### GitHub Pages 활성화

GitHub 저장소의 Settings → Pages에서 Source를 GitHub Actions로 설정한다. 첫 배포가 끝나면 같은 화면에서 사이트 URL을 확인할 수 있다.

## 4. 로컬에서 확인하고 올리기

배포하기 전에 로컬에서 빌드되는지 확인한다.

```bash
npx quartz build --serve
```

브라우저에서 [http://localhost:8080](http://localhost:8080)을 열어 사이트를 미리 본다. 문제가 없으면 변경사항을 올린다.

```bash
npx quartz sync
```

`sync`는 커밋, pull, push를 차례로 실행한다. 저장소에 아직 아무것도 올리지 않은 첫 실행에는 `npx quartz sync --no-pull`을 쓴다. [push는 강제로 이루어지므로](https://quartz.jzhao.xyz/cli/sync) 원격에 다른 기기에서 올린 커밋이 있을 때 `--no-pull`을 쓰면 그 커밋이 사라진다.

## 5. 사용자 정의 도메인 연결 (선택)

### GitHub에 도메인 등록

DNS보다 GitHub 설정을 먼저 한다. 순서가 바뀌면 다른 사람이 내 서브도메인에 사이트를 올릴 수 있다고 [GitHub 문서](https://docs.github.com/en/pages/configuring-a-custom-domain-for-your-github-pages-site/managing-a-custom-domain-for-your-github-pages-site)가 경고한다.

저장소의 Settings → Pages에서 Custom domain에 도메인을 입력하고 Save를 누른다.

### DNS 레코드 추가

`example.com` 같은 루트 도메인에는 A 레코드를 추가한다.

```
185.199.108.153
185.199.109.153
185.199.110.153
185.199.111.153
```

`docs.example.com` 같은 서브도메인에는 `사용자이름.github.io`를 가리키는 CNAME 레코드를 추가한다. DNS 변경이 전파되면 같은 화면에서 Enforce HTTPS를 켠다.

## 다음 단계

사이트 설정과 테마는 `quartz.config.ts`에서 바꾼다. 깃 블로그의 장점은 커스텀이라고 생각해서, 앞으로도 꾸준히 고쳐 가며 보기 좋은 블로그를 만들어 보려 한다. 배포한 블로그를 검색에 노출시키는 방법은 [[검색 노출 시키는 방법|블로그 검색 노출 글]]에 정리했다.

### 참고자료
- YouTube: [How to publish your notes for free with Quartz](https://www.youtube.com/watch?v=6s6DT1yN4dw&t=1s)
- Quartz 공식 문서: [Quartz](https://quartz.jzhao.xyz/)
