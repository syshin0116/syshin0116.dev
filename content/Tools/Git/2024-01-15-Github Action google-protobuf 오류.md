---
title: GitHub Actions google-protobuf 오류 해결
date: 2024-01-15
tags:
- github-actions
- troubleshooting
- google-protobuf
- python
- dependency
- error-fix
draft: false
enableToc: true
description: "Jekyll 블로그 배포 중 google-protobuf 3.25.2 설치가 실패한 원인과 Ruby 버전을 고정한 해결 방법"
summary: "GitHub Actions에서 Jekyll 블로그를 빌드하다가 google-protobuf 3.25.2 설치 오류가 났다. ruby-version을 3으로 적어 Ruby 3.3.0이 설치됐는데 이 gem의 사전 컴파일 버전은 3.3을 지원하지 않았다. 워크플로의 Ruby 버전을 3.2로 고정해 해결했다."
published: 2024-01-15
modified: 2026-12-26
---
GitHub Actions로 Jekyll 블로그를 배포하다가 `google-protobuf` 설치 오류로 빌드가 실패했다. Ruby 버전이 맞지 않아 생긴 문제였고, 워크플로의 `ruby-version`을 `3`에서 `3.2`로 바꿔 해결했다.

## 오류

![pages-deploy.yml의 build 단계가 실패한 GitHub Actions 화면](https://i.imgur.com/K6npfCb.png)

```shell
An error occurred while installing google-protobuf (3.25.2), and Bundler cannot
continue.

In Gemfile:
  jekyll-theme-chirpy was resolved to 5.6.1, which depends on
    jekyll-archives was resolved to 2.2.1, which depends on
      jekyll was resolved to 4.3.3, which depends on
        jekyll-sass-converter was resolved to 3.0.0, which depends on
          sass-embedded was resolved to 1.69.7, which depends on
            google-protobuf
Error: The process '/opt/hostedtoolcache/Ruby/3.3.0/x64/bin/bundle' failed with exit code 5
```

## 원인

마지막 줄의 경로를 보면 Ruby 3.3.0이 쓰였다. `ruby-version: 3`은 3.x 중 최신 버전을 뜻하므로, 2023년 12월에 나온 3.3이 자동으로 선택됐다. `google-protobuf` 3.25.2의 Linux용 사전 컴파일 gem은 [Ruby 2.7 이상 3.3 미만](https://rubygems.org/gems/google-protobuf/versions/3.25.2-x86_64-linux)만 지원한다.

## 해결 방법

`.github/workflows/pages-deploy.yml`에서 Ruby 버전을 `3.2`로 고정했다.

```yml
jobs:
  build:
    runs-on: ubuntu-latest

    steps:
      - name: Checkout
        uses: actions/checkout@v3
        with:
          fetch-depth: 0
          # submodules: true
          # If using the 'assets' git submodule from Chirpy Starter, uncomment above
          # (See: https://github.com/cotes2020/chirpy-starter/tree/main/assets)

      - name: Setup Pages
        id: pages
        uses: actions/configure-pages@v3

      - name: Setup Ruby
        uses: ruby/setup-ruby@v1
        with:
          ruby-version: 3.2   # reads from a '.ruby-version' or '.tools-version' file if 'ruby-version' is omitted
          bundler-cache: true

```

버전을 바꾼 뒤 배포가 다시 성공했다.

![Ruby 버전을 바꾼 뒤 성공한 배포 목록](https://i.imgur.com/AvImp0M.png)

Ruby를 낮추지 않고 gem을 올리는 방법도 있다. 2024년 2월 15일에 나온 [3.25.3](https://rubygems.org/gems/google-protobuf/versions/3.25.3-x86_64-linux)부터 사전 컴파일 gem이 Ruby 3.3을 지원하므로 `bundle update google-protobuf`로 갱신하면 된다. 어느 쪽이든 `ruby-version`에는 `3`처럼 넓은 값보다 `3.2`처럼 마이너 버전까지 적는 것이 안전하다. 새 Ruby가 나올 때 빌드 환경이 저절로 바뀌는 일을 막을 수 있다.
