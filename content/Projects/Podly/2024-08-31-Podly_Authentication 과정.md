---
title: Podly 인증 시스템 구현
date: 2024-08-31
tags:
- podly
- authentication
- oauth
- jwt
- security
- social-login
draft: false
enableToc: true
description: Podly의 소셜 로그인, JWT 발급과 갱신, 로그아웃 흐름과 엔드포인트
summary: "Podly는 소셜 로그인으로 사용자를 확인한 뒤 백엔드가 access token과 refresh token을 발급한다. 로그인, 사용자 정보 조회, 토큰 갱신, 로그아웃 엔드포인트와 토큰 수명을 정리하고, HttpOnly 쿠키 저장과 Authorization 헤더 방식을 함께 쓸 때의 제약을 덧붙인다."
published: 2024-08-31
modified: 2026-12-26
---
Podly는 소셜 로그인으로 사용자를 확인하고, 백엔드가 자체 access token과 refresh token을 발급한다. 이후 요청은 access token으로 인증하고, 만료 5분 전에 refresh token으로 갱신한다. 로그인 다음의 화면 흐름은 [[Projects/Podly/2024-09-01-Podly_플로우|Podly 사용자 플로우]]에 있다.

## 전체 흐름

access token은 로그인과 갱신 때 발급되고, 나머지 요청에는 이 토큰이 붙는다.

```mermaid
sequenceDiagram
    participant F as 프론트엔드
    participant P as 소셜 제공자
    participant B as 백엔드
    F->>P: 소셜 로그인 요청
    P-->>F: 인증 코드
    F->>B: 인증 코드 전송
    B->>P: 토큰 요청
    P-->>B: 제공자 토큰
    B-->>F: access token, refresh token
    F->>B: API 요청(access token)
    B-->>F: 응답
    F->>B: 만료 5분 전 갱신(refresh token)
    B-->>F: 새 access token, refresh token
```

## 1. 소셜 로그인 (초기 인증)

소셜 로그인 버튼을 누르면 소셜 제공자가 사용자를 인증하고, 프론트엔드가 받은 인증 코드를 백엔드로 보낸다. 백엔드의 응답은 다음과 같다.

```json
{
  "access_token": "...",
  "refresh_token": "...",
  "token_type": "bearer"
}
```

## 2. 인증이 필요한 요청

| 동작 | 엔드포인트 | `Authorization` 헤더 | 결과 |
| --- | --- | --- | --- |
| 사용자 정보 조회 | `GET /api/users/me` | `Bearer {access_token}` | 사용자 기본 정보(ID, 이메일, 이름 등) |
| 토큰 갱신 | `POST /api/auth/refresh` | `Bearer {refresh_token}` | 새로운 access token과 refresh token |
| 로그아웃 | `POST /api/auth/logout` | `Bearer {access_token}` | 백엔드가 토큰을 무효화하고 프론트엔드가 토큰을 삭제 |

그 밖에 인증이 필요한 요청에도 `Authorization: Bearer {access_token}` 헤더를 넣는다.

## 3. 토큰 수명

| 토큰 | 수명(config에서 설정) |
| --- | --- |
| access token | 60분 |
| refresh token | 30일 |

access token의 남은 수명이 5분이 되면 refresh token으로 access token을 다시 발급받는다.

## 4. 보안 사항

- HTTPS를 필수로 사용한다.
- 클라이언트는 토큰을 안전하게 저장한다(HttpOnly 쿠키 권장).
- 서버는 모든 요청에서 토큰을 검증한다.

HttpOnly 쿠키를 쓰려면 위의 헤더 방식을 조정해야 한다. HttpOnly 쿠키는 [JavaScript에서 읽을 수 없으므로](https://developer.mozilla.org/en-US/docs/Web/HTTP/Reference/Headers/Set-Cookie) 웹 프론트엔드가 토큰을 꺼내 `Authorization` 헤더에 넣지 못한다. 이 경우 백엔드가 `Set-Cookie` 응답 헤더로 쿠키를 설정하고 요청에서도 쿠키를 읽어야 한다. 쿠키는 브라우저가 자동으로 보내므로 [RFC 6750](https://datatracker.ietf.org/doc/html/rfc6750)은 bearer token을 쿠키에 저장할 때 CSRF 방어를 요구한다.
