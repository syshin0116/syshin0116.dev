---
title: Google Search Console - 도메인 vs URL 접두어 속성
date: 2025-03-22
tags:
- Google
- Search
- Console
- Domain
- Property
- URL
- Prefix
- SEO
draft: false
enableToc: true
description: "Google Search Console의 도메인 속성과 URL 접두어 속성이 포함하는 URL 범위, 소유권 확인 방법, 선택 기준을 비교한다."
summary: "Google Search Console에 사이트를 등록할 때 고르는 도메인 속성과 URL 접두어 속성을 비교한다. 도메인 속성은 프로토콜과 서브도메인을 모두 포함하고 DNS로만 소유권을 확인한다. URL 접두어 속성은 입력한 주소로 시작하는 URL만 포함하고 확인 방법이 여러 가지다. DNS를 관리할 수 있으면 도메인 속성을, github.io처럼 관리할 수 없으면 URL 접두어 속성을 쓴다."
published: 2025-03-22
modified: 2026-12-25
---
구글 서치 콘솔(Google Search Console)에 사이트를 등록할 때는 도메인(Domain) 속성과 URL 접두어(URL prefix) 속성 중 하나를 고른다. DNS 레코드를 추가할 수 있는 도메인이라면 도메인 속성을 기본으로 등록하고, `github.io`처럼 DNS를 관리할 수 없는 주소라면 URL 접두어 속성을 쓴다.

![Search Console 속성 유형 선택 화면. Domain은 모든 서브도메인과 프로토콜을, URL prefix는 입력한 주소만 포함한다고 안내한다](https://i.imgur.com/2HtKzxz.png)

## 두 속성의 주요 차이점

| 구분 | 도메인 속성 | URL 접두어 속성 |
|---|---|---|
| 입력값 | `example.com` | `https://www.example.com/` |
| 포함 범위 | 모든 프로토콜, 서브도메인, 경로 | 입력한 주소로 시작하는 URL |
| 소유권 확인 | DNS 레코드만 가능 | HTML 파일, 메타 태그, Google Analytics, 태그 매니저, DNS |
| 맞는 용도 | 사이트 전체의 검색 성능 관리 | 특정 서브도메인이나 경로만 분석 |

범위와 확인 방법은 [Search Console 고객센터 문서](https://support.google.com/webmasters/answer/34592?hl=en)를 기준으로 했다.

## 포함되는 URL의 범위

같은 사이트라도 URL 접두어 속성은 프로토콜이나 서브도메인이 다르면 별도의 주소로 본다. `example.com`을 도메인 속성으로 등록한 경우와 `https://www.example.com/`을 URL 접두어 속성으로 등록한 경우를 비교하면 다음과 같다.

| URL | 도메인 속성 | URL 접두어 속성 |
|---|---|---|
| `https://www.example.com` | 포함 | 포함 |
| `http://www.example.com` | 포함 | 제외 (프로토콜이 다름) |
| `https://example.com` | 포함 | 제외 (서브도메인 없음) |
| `https://m.example.com` | 포함 | 제외 (다른 서브도메인) |

URL 접두어에는 경로도 넣을 수 있다. `https://example.com/blog/`로 등록하면 그 아래 페이지의 데이터만 따로 볼 수 있다.

## 속성 선택 기준

도메인 속성이 맞는 경우:

- 여러 서브도메인(www, m, blog 등)으로 운영하는 사이트
- http와 https 버전이 섞여 있는 사이트
- 전체 사이트의 트래픽과 검색 성과를 함께 분석할 때

URL 접두어 속성이 맞는 경우:

- 도메인의 DNS 레코드를 추가할 수 없을 때. `사용자이름.github.io`가 여기에 해당한다
- 특정 서브도메인이나 경로만 따로 관리할 때
- http와 https 중 하나만 분석할 때

두 속성은 함께 등록할 수 있다. 도메인 속성으로 전체 데이터를 보고, 자세히 볼 부분만 URL 접두어 속성으로 추가하면 된다. 계정당 속성은 1,000개까지 만들 수 있다.

실제 등록과 소유권 확인 과정은 [[검색 노출 시키는 방법|블로그 검색 노출 글]]에 정리했다.

## 참고 자료

- [Google Search Console 고객센터: 웹사이트 속성 추가](https://support.google.com/webmasters/answer/34592?hl=en)
- [SEO를 위한 구글 서치 콘솔 속성 선택법: 도메인 vs URL 접두어](https://namuscience.com/entry/SEO%EB%A5%BC-%EC%9C%84%ED%95%9C-%EA%B5%AC%EA%B8%80-%EC%84%9C%EC%B9%98-%EC%BD%98%EC%86%94-%EC%86%8D%EC%84%B1-%EC%84%A0%ED%83%9D%EB%B2%95-%EB%8F%84%EB%A9%94%EC%9D%B8-vs-URL-%EC%A0%91%EB%91%90%EC%96%B4)
- [moinnet: Google Search Console 속성 추가](https://www.moinnet.com/ko/digital-marketing/google-search-console-add-property/)
- [contactora: Domain or URL prefix in Google Search Console](https://contactora.com/domain-or-url-prefix-in-google-search-console-which-to-choose/)
- [qshop.ai: 검색엔진 최적화를 위한 구글서치콘솔 사용법](https://qshop.ai/blog/%EC%9D%B4%EC%BB%A4%EB%A8%B8%EC%8A%A4-%EC%9D%B8%EC%82%AC%EC%9D%B4%ED%8A%B8/%EA%B2%80%EC%83%89%EC%97%94%EC%A7%84-%EC%B5%9C%EC%A0%81%ED%99%94%EB%A5%BC-%EC%9C%84%ED%95%9C-%EA%B5%AC%EA%B8%80%EC%84%9C%EC%B9%98%EC%BD%98%EC%86%94-%EC%82%AC%EC%9A%A9%EB%B2%95/)
