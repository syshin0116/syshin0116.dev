---
title: Spring Security 기초
date: 2022-09-04
tags:
- spring
- spring-security
- java
- thymeleaf
- authentication
- authorization
draft: false
enableToc: true
description: "Spring Security의 인증과 인가 개념, 필터 체인의 동작, Thymeleaf 연동에 필요한 의존성 정리"
summary: "Spring Security는 스프링 애플리케이션의 인증(Authentication)과 인가(Authorization)를 담당하는 프레임워크이다. 서블릿 필터 체인에서 요청을 검사하는 구조와 기본 용어를 정리하고, Thymeleaf 화면에서 로그인 여부와 권한에 따라 내용을 나누는 데 필요한 의존성을 적는다."
published: 2022-09-04
modified: 2026-12-26
---
Spring Security는 스프링 기반 애플리케이션의 보안을 담당하는 하위 프레임워크이다. 누구인지 확인하는 인증(Authentication)과 무엇을 할 수 있는지 확인하는 인가(Authorization)를 처리한다. 보안 옵션을 체계적으로 제공하므로 보안 로직을 일일이 작성하지 않아도 된다.

## 필터 체인에서 요청을 검사하는 구조

Spring Security는 서블릿 필터(Filter)와 필터 체인, 필터 체인에 처리를 넘기는 위임 모델로 동작한다. 요청은 컨트롤러에 닿기 전에 필터 체인을 지나며, 인증이나 인가에 실패하면 컨트롤러까지 가지 않는다.

```mermaid
flowchart TB
    A[클라이언트 요청] --> B[DelegatingFilterProxy]
    B --> C[FilterChainProxy]
    C -->|요청에 맞는 체인 선택| D[SecurityFilterChain]
    D -->|통과| E[컨트롤러]
    D -->|인증 또는 인가 실패| F[로그인 요구나 접근 거부]
```

`DelegatingFilterProxy`는 서블릿 컨테이너의 필터를 스프링 빈에 연결하고, `FilterChainProxy`는 요청에 맞는 `SecurityFilterChain`을 고른다. 자세한 구조는 [Spring Security 공식 문서](https://docs.spring.io/spring-security/reference/servlet/architecture.html)에 있다.

## 보안 용어

- 접근 주체(Principal): 보호된 리소스에 접근하는 대상
- 인증(Authentication): 접근한 대상이 누구인지, 애플리케이션의 작업을 수행해도 되는 주체인지 확인하는 과정. 폼 로그인이 한 예이다.
- 인가(Authorization): 인증을 마친 주체가 리소스에 접근할 권한을 가졌는지 확인하는 과정
- 권한(Authority): 리소스 접근을 허용하는 단위. 인가 과정에서는 리소스가 요구하는 최소한의 권한을 가졌는지 확인한다.

## Thymeleaf 화면에서 쓰는 기능

1. 로그인 여부에 따라 보여줄 내용을 구분한다.
2. Role이나 Permission에 따라 보여줄 내용을 구분한다.
3. 로그인한 사용자의 이름과 권한 같은 정보를 표시한다.

화면에서 요소를 숨기는 것은 표시만 바꾼다. 주소를 직접 호출하는 요청은 막지 못하므로 서버의 인가 설정도 함께 해야 한다.

### pom.xml에 의존성 추가

위 기능은 Thymeleaf 확장 모듈이 제공한다.

```xml
<dependency>
    <groupId>org.thymeleaf.extras</groupId>
    <artifactId>thymeleaf-extras-springsecurity5</artifactId>
</dependency>
```

이 모듈은 화면 연동만 담당한다. Spring Boot에서 보안 기능 자체를 쓰려면 [`spring-boot-starter-security`](https://docs.spring.io/spring-security/reference/getting-spring-security.html)도 추가해야 한다.

```xml
<dependency>
    <groupId>org.springframework.boot</groupId>
    <artifactId>spring-boot-starter-security</artifactId>
</dependency>
```

`thymeleaf-extras-springsecurity5`는 Spring Security 5.x용이다. Spring Security 6.x에서는 [`thymeleaf-extras-springsecurity6`](https://github.com/thymeleaf/thymeleaf-extras-springsecurity)를 쓴다.
