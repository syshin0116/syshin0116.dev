---
title: "SSE 실시간 갱신"
tags:
  - Backend
  - sse
  - redis
  - realtime
  - polling
  - Pattern
summary: "폴링을 SSE로 바꾸면 알림은 빨라지지만 다음 조회 때 저절로 복구되던 성질을 잃는다. 죽은 연결 감지, 구독 뒤 목록 재조회, 놓친 알림 재전송, 폴링 폴백을 직접 만들어야 한다. Redis에서는 Pub/Sub, Pub/Sub과 List, Streams 중 복구해야 하는 범위에 맞춰 고른다."
sources:
  - content/Dev/2026-12-26-4초-폴링을-SSE와-Redis로-바꾸기.md
status: seedling
confidence: medium
reviewed: null
created: 2026-12-26
updated: 2026-12-26
draft: false
---

SSE 실시간 갱신은 HTTP 응답을 열어 두고 서버가 바뀐 내용을 밀어 주는 방식이다. 이 블로그의 사례는 4초마다 작업 목록을 읽던 화면을 바꾼 경험이다.[^1]

## Key Claims

- 폴링은 요청이 실패해도 다음 조회가 성공하면 화면이 현재 상태로 돌아온다. SSE로 바꾸면 이 복구를 직접 만들어야 한다.[^1]
- 연결이 조용히 죽을 수 있어서 서버는 15초마다 heartbeat를 보내고, 브라우저는 45초 동안 데이터가 없으면 다시 연결한다.[^1]
- 목록을 읽은 뒤 구독하면 그 사이의 작업을 놓친다. 구독이 준비된 다음 목록을 다시 읽고 작업 ID로 합친다.[^1]
- SSE가 붙지 않으면 폴링으로 돌아간다.[^1]
- Stream에서 잘려 나간 위치부터 읽어도 Redis는 에러를 내지 않으므로 빈 구간을 따로 검사해야 한다.[^1]
- redis-py 8.2.1에서는 `XREAD`의 대기 시간보다 소켓 타임아웃을 길게 잡아야 했다.[^1]

## Redis 방식 고르기

| 방식 | 놓친 알림 | 맞는 경우 |
|---|---|---|
| Pub/Sub | 되찾을 수 없음 | 끊긴 뒤 목록만 다시 읽어도 될 때[^1] |
| Pub/Sub과 List | List에 남은 만큼 재전송 | 이런 브로커가 이미 있을 때[^1] |
| Streams | 남아 있는 ID 다음부터 이어 읽음 | 지난 알림도 필요할 때[^1] |

이벤트로 다음 작업을 시작해야 한다면 화면 알림만으로는 부족하고 transactional outbox가 필요하다.[^1]

## Footnotes

[^1]: content/Dev/2026-12-26-4초-폴링을-SSE와-Redis로-바꾸기.md
