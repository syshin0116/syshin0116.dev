---
title: 'LLM 에이전트 플랫폼 아키텍처 - 챗 스트리밍과 long-running 작업의 durability를 어떻게 reconcile할 것인가'
date: 2026-04-29
tags:
  - llm
  - agent
  - architecture
  - streaming
  - sse
  - redis
  - redis-streams
  - langgraph
  - aegra
  - arq
  - durability
  - fastapi
  - kubernetes
  - keda
draft: false
enableToc: true
description: 짧은 챗의 빠른 첫 토큰과 긴 작업의 재접속을 한 시스템에서 만족시키는 방법을 정리한다. LangGraph Platform, OpenAI Responses, Cloudflare Agents, Vercel AI SDK, OpenAI Realtime의 구조를 비교하고 FastAPI, LangGraph, Redis 스택에서 쓸 구조와 Kubernetes 운영 기준을 제안한다.
summary: "LLM 에이전트 플랫폼에서 짧은 챗은 200ms 안에 첫 토큰이 나와야 하고, 분 단위 작업은 사용자가 탭을 닫았다 돌아와도 이어 볼 수 있어야 한다. 재접속이 필요한 run은 worker에서 실행하고 이벤트를 cursor로 읽는 로그에 남기는 구조를 권한다. 끊기면 다시 물어도 되는 챗은 inline SSE로 두어도 된다."
published: 2026-04-29
modified: 2026-12-23
---

LLM 에이전트 플랫폼은 성격이 다른 두 작업을 함께 다룬다. 짧은 챗은 200ms 안에 첫 토큰이 나와야 하고, RFP 문서 파싱이나 multi-step agent처럼 수 분이 걸리는 작업은 사용자가 탭을 닫았다 돌아와도 진행 상황이 이어져야 한다.

재접속이 필요한 run은 모두 백그라운드 worker에서 실행하고, 발생한 이벤트를 run마다 하나씩 둔 로그에 순서대로 남기는 구조를 권한다. 클라이언트는 마지막으로 받은 위치(cursor)를 보내 그다음 이벤트부터 받는다. 챗이 끊겼을 때 다시 물어도 되는 서비스라면 챗은 웹 프로세스에서 바로 스트리밍해도 된다.

## 워크로드별 선택 기준

| 워크로드 | 권하는 구조 | 감수할 점 |
|---|---|---|
| 끊기면 다시 묻는 단발성 Q&A | 챗은 웹 프로세스에서 inline SSE, 긴 작업만 worker | 실행 경로 두 개를 유지 |
| 여러 탭과 기기에서 이어 보는 챗 + 분 단위 agent | 모든 run을 worker로 보내고 이벤트 로그에서 재전송 | 첫 토큰이 약 10–30ms 늦어짐(추정), 챗과 긴 작업의 큐 분리 필수 |
| voice, 지연에 민감한 tool loop | 장기 WebSocket 연결 | 연결 상태를 서버 메모리에 보관 |
| edge runtime, 세션 단위 강한 일관성 | 세션별 actor와 actor 내부 저장소 | Cloudflare Durable Objects 같은 실행 환경 필요 |

아래 내용은 두 번째 행, 즉 챗과 분 단위 agent를 함께 운영하고 챗도 이어 볼 수 있어야 하는 경우를 기준으로 한다.

## 실행 경로를 둘로 나눈 구조의 문제

FastAPI, LangGraph, ARQ, Redis, PostgreSQL을 쓰는 스택은 대개 챗과 긴 작업의 실행 경로를 나누는 데서 시작한다. 이벤트를 Redis에 남기는 쪽은 worker 경로뿐이라, 챗은 탭을 닫으면 run을 잃는다.

```mermaid
flowchart TB
  U[클라이언트] -->|챗| A[웹 프로세스에서<br/>graph 실행]
  A -->|SSE| X[연결이 끊기면<br/>run 중단]
  U -->|긴 작업| Q[ARQ 큐]
  Q --> W[Worker에서<br/>graph 실행]
  W -->|이벤트 저장| R[(Redis)]
  R -->|join_stream| Y[다시 접속해<br/>이어 보기]
```

### 챗: 웹 프로세스에서 바로 스트리밍

`graph.astream()`을 웹 프로세스에서 직접 돌리고, 청크가 나올 때마다 SSE로 보낸다.

```python
async for chunk in graph.astream(graph_input, config=lg_config, ...):
    if cancelled.is_set():
        raise asyncio.CancelledError()
    yield format_stream_event(modes[0], chunk)
```

큐를 거치지 않아 빠르지만 이벤트가 어디에도 저장되지 않는다. SSE 연결이 끊기면 `GeneratorExit`가 발생하고 run은 `interrupted` 상태로 끝난다.

### 긴 작업: ARQ worker와 Redis 버퍼

웹 프로세스는 run을 `pending`으로 기록하고 ARQ에 넣은 뒤 바로 응답한다. worker는 청크마다 Redis pub/sub으로 발행하고 List 버퍼에도 넣는다.

```python
# (worker 측 가상 코드)
await redis.publish(f"run:{run_id}:events", json.dumps(event))
await redis.rpush(f"run:{run_id}:buffer", json.dumps(event))
```

클라이언트는 `join_stream()`으로 합류한다.

```python
async def join_stream(self, thread_id, run_id):
    pubsub = self.redis.pubsub()
    await pubsub.subscribe(f"run:{run_id}:events")

    # buffer replay
    buffered = await self.redis.lrange(f"run:{run_id}:buffer", 0, -1)
    for raw in buffered:
        yield json.loads(raw)

    # live events
    async for msg in pubsub.listen():
        if msg["type"] == "message":
            yield json.loads(msg["data"])
```

이벤트가 Redis에 남아 있는 동안(TTL 300s)은 어떤 클라이언트든 다시 합류할 수 있다.

### 챗에도 같은 버퍼를 붙일 때 생기는 문제

이 구조를 두고 작업하다 보면 "그냥 다 백그라운드 경로로 보내면 안 되나?"라는 의문이 든다. 그 변경이 부담스러워 inline 챗도 같은 Redis 버퍼에 발행하도록 고치면 재접속은 되지만 다음 문제가 남는다.

| 문제 | 원인 |
|---|---|
| 중복 구현 | `stream_run`(web)과 `execute_run`(worker)에 같은 발행 로직이 있어, 한쪽 포맷만 바뀌면 어긋난다 |
| 중복 수신 | `join_stream`은 `subscribe → lrange → listen` 순서다. subscribe와 lrange 사이에 발행된 이벤트는 버퍼와 pub/sub 양쪽에서 온다 |
| cursor 없음 | `lrange 0 -1`은 버퍼 전체를 돌려준다. "50번 이후만" 요청할 수 없어 재접속할 때마다 처음부터 받는다 |
| 메모리 증가 | List에 trim 정책이 없다. `_BUFFER_TTL = 300` 상수가 있어도 `EXPIRE`를 호출하지 않으면 적용되지 않는다 |
| 발행과 저장의 불일치 | `publish`와 `rpush`가 별개 명령이라 사이에서 실패하면 한쪽에만 남는다 |

## Redis Streams로 이벤트 로그 만들기

중복 구현을 제외한 네 문제는 pub/sub과 List를 조합해 이벤트 로그를 흉내 내면서 생긴다. [Redis Streams](https://redis.io/docs/latest/develop/data-types/streams/)는 저장, 실시간 전달, cursor를 한 자료구조에서 제공하므로, producer 하나가 쓰고 짧게 붙는 여러 consumer가 중간부터 읽는 이 용도에 맞는다.

| | Pub/Sub + List | Streams |
|---|---|---|
| 영속성 | List에는 남지만 pub/sub 메시지는 사라짐 | trim하거나 만료될 때까지 유지 |
| 늦은 합류 | `lrange`로 직접 구현 | 원하는 ID부터 `XREAD` |
| Cursor | 없음 | entry ID |
| 길이 제한 | `LTRIM` 직접 호출 | `XADD MAXLEN ~ N` |
| 발행과 저장 | 명령 2개 | 명령 1개 |
| Worker crash 후 미배달 이벤트 | List에는 남지만 ack 없음 | consumer group(`XREADGROUP`+`XACK`)을 쓸 때만 `XPENDING`/`XCLAIM`으로 복구. 아래처럼 `XREAD`만 쓰면 저장과 재전송만 제공 |

```python
# Worker (publish)
await redis.xadd(
    f"run:{run_id}",
    {"type": event_type, "payload": json.dumps(payload)},
    maxlen=5000,
    approximate=True,
)
await redis.expire(f"run:{run_id}", 600)

# SSE 엔드포인트 (consume)
last_id = request.headers.get("Last-Event-ID", "0")
while True:
    entries = await redis.xread(
        {f"run:{run_id}": last_id},
        block=0,
        count=100,
    )
    for stream, items in entries:
        for entry_id, data in items:
            yield {"id": entry_id, "data": data["payload"]}
            last_id = entry_id
```

`Last-Event-ID` 헤더는 브라우저의 `EventSource`가 [자동으로 재연결할 때](https://html.spec.whatwg.org/multipage/server-sent-events.html) 보낸다. 탭을 닫았다 새로 연 경우에는 이 값이 없으므로, 클라이언트가 마지막 ID를 저장해 두었다가 쿼리 파라미터로 넘기거나 처음부터 다시 받아야 한다.

`MAXLEN`이나 TTL로 이미 지워진 구간은 `XREAD`로 복구할 수 없다. 보관 범위를 넘겨 돌아온 사용자에게는 DB에 저장한 최종 결과를 보여준다.

Streams로 바꿔도 실행 경로가 둘이면 발행 로직의 중복 구현은 남는다. 이 문제는 모든 run을 worker로 보내야 없어진다.

## 모든 run을 worker로 보낼 때의 비용

### 첫 토큰 지연

worker 경로에는 큐와 이벤트 로그를 거치는 단계가 더해진다. 아래 값은 모두 추정치다.

| 단계 | 추정 시간 |
|---|---:|
| DB에 run 기록 | 5–10ms |
| 큐에 넣기 | 2–5ms |
| worker가 꺼내기(`BLPOP` 기준) | 1–5ms |
| worker에서 graph 준비 | 5–20ms |
| LLM 첫 토큰 | 200–800ms |
| `XADD` | 1–2ms |
| SSE 서버의 `XREAD` | 1–5ms |

LLM을 뺀 단계를 모두 더하면 15–47ms지만, run 기록과 graph 준비는 inline 경로에도 있다. 순수하게 늘어나는 시간은 약 10–30ms로 추정한다. LLM 첫 토큰이 200–800ms라면 대체로 3–5%이고, 첫 토큰이 200ms로 빠르면서 추가 시간이 30ms인 불리한 조합에서는 15%다.

이 추정은 worker가 놀고 있고, DB와 Redis가 같은 AZ에 있고, 큐가 새 작업을 바로 알려 준다는 가정에서만 성립한다. 직접 잰 값이 아니므로 도입 전에 자기 스택에서 실측해야 한다.

ARQ는 세 번째 가정에 맞지 않는다. ARQ는 `BLPOP`으로 기다리지 않고 [sorted set을 `poll_delay` 간격으로 조회하며, 기본값이 0.5초](https://github.com/python-arq/arq/blob/main/arq/worker.py)다. 기본 설정에서는 큐에서 꺼내는 데만 최대 약 500ms가 더 걸릴 수 있으므로 챗 큐의 `poll_delay`를 줄여야 한다.

### 긴 작업이 worker를 점유하는 문제

지연보다 위험한 상황은 분 단위 작업이 worker를 모두 차지하는 경우다. 이때 챗의 첫 토큰은 앞 작업이 끝날 때까지 나오지 않는다. inline 경로에는 없던 문제다. 큐를 나누지 않은 채 worker로 통합하면 inline보다 나빠진다.

```
chat_fast queue  → max_jobs 50–100 (LLM은 I/O bound, 워커당 동시성 충분)
heavy queue      → max_jobs 낮음, dedicated worker
```

### 챗까지 worker로 보낼 조건

3초면 끝나는 Q&A까지 큐를 거치게 할지는 제품 요구사항에 달려 있다.

| 챗의 재접속 요구 | 적절한 구조 |
|---|---|
| ChatGPT/Claude.ai처럼 여러 탭과 기기에서 동기화 | 모든 run을 worker로 통합 |
| 단발성 Q&A, 끊기면 다시 묻는 UX | inline 챗과 worker를 함께 유지. worker 경로의 이벤트 로그만 Streams로 교체 |

두 번째 경우 두 경로의 중복은 공유 helper와 코드 리뷰로 관리할 만한 비용이다. 챗 재접속이 PRD에 있다면 PoC 단계에서 통합을 결정하는 편이 낫다. 실행 경로가 코드에 굳어진 뒤에 합치면 훨씬 비싸다.

## Production 시스템의 네 가지 패턴

공개된 시스템들은 워크로드에 따라 서로 다른 구조를 쓴다. 한 패턴이 다른 패턴을 대체하지는 않는다.

| 패턴 | 대표 시스템 | 적합한 워크로드 |
|---|---|---|
| 1. Worker pool + 중앙 이벤트 로그 | LangGraph Platform, OpenAI Responses background, Inngest+Mastra | 분 단위 multi-step agent |
| 2. Actor가 실행과 저장을 함께 담당 | Cloudflare Agents (DO + SQLite) | edge runtime, 세션 단위 강한 일관성 |
| 3. 상태 없는 inline, 저장은 호출자 책임 | Anthropic Messages, Modal, Replicate, Baseten, Vercel AI SDK 기본 | 단발 inference, 짧은 응답 |
| 4. 상태를 유지하는 장기 WebSocket | OpenAI Realtime, OpenAI Responses WebSocket 모드, voice agent | sub-200ms turn-taking, 지연에 민감한 tool loop |

### 패턴 1: LangGraph Platform

챗과 백그라운드의 실행 경로를 나눴다가 통합한 직접적인 사례다. LangChain은 [changelog](https://changelog.langchain.com/announcements/reliable-streaming-and-efficient-state-management-in-langgraph)에 이렇게 적었다.

> Streaming runs are now powered by the job queue used for background runs.

LangGraph Platform은 Redis Streams를 쓰지 않는다. [neuralware의 분석](https://neuralware.github.io/posts/langgraph-redis/index.html)에 따르면 List를 큐로, Pub/Sub을 출력 전달과 취소 신호로 쓴다.

> Redis Lists act as FIFO queues for agent task scheduling, while Redis String and Pub/Sub are used for bi-directional signaling (output streaming/cancellations).

체크포인트는 Postgres(`langgraph-checkpoint-postgres`)에 저장하고, 비동기 Python task로 도는 worker가 기본 10개 작업을 동시에 처리한다(`N_JOBS_PER_WORKER`). 큐는 자체 구현인 `langgraph_storage.queue`이고, 이를 포함한 `langgraph-api` 패키지는 Elastic License 2.0이라 소스는 볼 수 있어도 OSS로 분류되지 않는다.

재접속은 어느 엔드포인트를 쓰느냐에 따라 보장이 다르다. [streaming 문서](https://docs.langchain.com/langgraph-platform/streaming)에 따르면 run 단위 `join_stream`은 합류 전 출력을 돌려주지 않는다.

> When you use `.join_stream`, output is not buffered, so any output produced before joining will not be received.

놓친 이벤트까지 받으려면 thread 단위 스트림에 `Last-Event-ID`를 보낸다.

> If the connection drops, pass the ID of the last event you received to resume without missing events. Pass `"-"` to replay from the beginning.

### 패턴 1: OpenAI Responses background

기존 Assistants API에는 진행 중인 스트림에 다시 합류하는 엔드포인트가 없어 [커뮤니티의 요청](https://community.openai.com/t/how-to-resume-streaming-in-python-after-submitting-function-call-outputs-in-openai-assistants-api/1119902)이 이어졌다. Responses API의 [background mode](https://platform.openai.com/docs/guides/background)는 이를 다음과 같이 지원한다.

- 처음 요청할 때 `background: true`와 `stream: true`를 함께 지정해야 나중에 스트림을 이어받을 수 있다.
- 이벤트마다 증가하는 정수 `sequence_number`가 붙는다.
- 끊기면 같은 `response_id`에 `starting_after=<last_sequence_number>`를 보내 그 뒤부터 받는다.
- 임시 보관 기간은 약 10분이다. 자체 구현에서는 Postgres event table 등으로 더 길게 잡을 수 있다.

글을 처음 쓴 시점에는 `store=true`가 필수였다. 2026년 12월 기준 문서는 `store=false`에서도 background mode가 응답을 [약 10분간 임시 저장](https://developers.openai.com/api/docs/guides/your-data)한다고 설명한다.

### 패턴 1: Inngest와 Temporal의 역할 구분

[Inngest Realtime](https://www.inngest.com/docs/features/realtime)은 발행 방식을 둘로 나눈다. `step.realtime.publish()`는 결과를 저장해 재시도 때 다시 쓰므로 상태와 결정에 맞고, 저장하지 않는 `publish()`는 비용이 낮아 토큰과 진행률에 맞는다. Mastra는 Replit Agent가 Mastra의 durable execution과 Inngest를 도입해 [성공률을 80%에서 96%로 높였다](https://mastra.ai/blog/replitagent3)고 소개한다. 공급사가 발표한 수치이며 독립 벤치마크는 아니다.

Temporal도 workflow 이력과 토큰 스트림을 구분해 써야 한다. ["Durable by Design"](https://medium.com/@dorangao/durable-by-design-temporal-outside-langgraph-inside-0931478bc033)은 Temporal Event History에 토큰을 모두 기록하는 방식을 안티패턴으로 꼽는다. 이 글의 구조에서는 ARQ가 작업 실행을, Streams가 이벤트 전달을 맡는다.

### 패턴 2: Cloudflare Agents

Cloudflare는 세션마다 배정된 actor(Durable Object)가 LLM을 호출하고 자기 SQLite에 청크를 저장한다. 중앙 이벤트 버스가 없다. [RFC #1257](https://github.com/cloudflare/agents/issues/1257)은 저장 방식을 이렇게 설명하며, 재접속한 클라이언트에 청크를 다시 보내는 기능은 [`AIChatAgent`](https://developers.cloudflare.com/agents/api-reference/chat-agents/)에 들어갔다.

> Every chunk streamed to the client is also written to SQLite (`cf_ai_chat_stream_chunks`).

Durable Object가 재시작되면 저장된 청크는 복구되지만 끊긴 inference는 다시 호출해야 한다. RFC는 AI Gateway가 응답을 버퍼링해 이 재호출을 없애는 방안을 다룬다. [장애별 보장 범위](#장애별-보장-범위)에서 다시 다룬다.

### 패턴 3: Anthropic Messages와 Vercel AI SDK

[Anthropic의 Messages 스트리밍](https://platform.claude.com/docs/en/api/messages-streaming)에는 진행 중인 스트림에 다시 붙는 기능이 없다. Modal, Replicate, Baseten, Vercel AI SDK의 기본 `streamText`도 마찬가지로, 버퍼링은 호출자가 맡는다.

Vercel의 [resumable-stream](https://github.com/vercel/resumable-stream)은 여기에 재접속을 더한다. Redis Pub/Sub과 producer 메모리 버퍼를 쓰며 Redis 비용이 작다.

> The producer will always complete the stream, even if the reader of the original stream goes away.

> a single `INCR` and `SUBSCRIBE` per stream.

producer가 살아 있어야 하므로 탭 이동에는 충분하지만 프로세스가 죽으면 복구할 수 없다. Upstash는 [Streams 기반 구현](https://upstash.com/blog/realtime-ai-sdk)으로 이 제약을 풀었다.

### 패턴 4: OpenAI Realtime과 Responses WebSocket

OpenAI의 [WebSocket 모드](https://openai.com/index/speeding-up-agentic-workflows-with-websockets/)는 큐를 두지 않는다. 연결을 유지한 채 상태를 서버 메모리에 캐싱하고, sampling loop 안에서 tool 결과를 직접 기다린다(*"asynchronously block in the sampling loop"*). voice에서 시작한 이 방식은 Codex처럼 tool 호출이 잦은 agent loop의 왕복 시간을 줄이는 데도 쓰인다. ElevenLabs, Cartesia 같은 voice agent도 같은 계열이다.

### 패턴 1에서 공통으로 확인되는 설계

분 단위 agent를 다루는 시스템들은 다음 네 가지가 같다.

- 모든 run이 worker를 거친다.
- run이나 thread마다 cursor로 읽는 이벤트 로그가 있다. 보관 시간은 보통 5–15분이다.
- 재접속은 run 또는 thread ID와 cursor로 한다. cursor는 SSE `Last-Event-ID`, OpenAI의 정수 `sequence_number`, LangGraph의 opaque ID처럼 형식만 다르다.
- workflow 상태와 토큰 스트림을 다른 저장 방식으로 다룬다. 상태와 결정은 오래 보관하고 토큰은 짧게 보관한다.

## 권장 구조와 구현 선택

모든 run을 worker에서 실행하고, 실행 요청과 스트림 구독을 별도 엔드포인트로 나눈다. 챗과 긴 작업은 큐와 worker를 따로 쓰되 같은 형식의 이벤트 로그에 쓴다. SSE 서버는 로그를 읽어 전달하기만 하므로 연결이 끊겨도 run은 계속된다.

```mermaid
flowchart TB
  C[클라이언트] -->|POST /runs| A[FastAPI]
  A -->|챗| Q1[chat_fast 큐]
  A -->|긴 작업| Q2[heavy 큐]
  Q1 --> W1[챗 worker]
  Q2 --> W2[긴 작업 worker]
  W1 -->|XADD| S[(run별<br/>Redis Stream)]
  W2 -->|XADD| S
  S -->|XREAD| E[SSE 엔드포인트]
  E -->|cursor 이후 이벤트| D[클라이언트 화면]
```

```
POST /threads/{thread_id}/runs
  → ARQ enqueue, 즉시 run_id 반환
  → 스트림 attach 안 함

GET /threads/{thread_id}/runs/{run_id}/stream?last_event_id=...
  → SSE. 내부:
     XREAD BLOCK 0 STREAMS run:{run_id} <last_id>
     - last_id="0"  → 처음부터 replay
     - last_id=cursor → 그 이후만
     - last_id="$"  → 새 이벤트만

Worker:
  XADD run:{run_id} MAXLEN ~ 5000 * type ... payload ...
  EXPIRE run:{run_id} 600
```

graph 실행, 이벤트 발행, 취소, 종료 상태 처리와 multitask strategy, langfuse scope 같은 분기가 한 곳에만 남는다. 웹 프로세스와 worker는 따로 확장할 수 있고, 문제가 생긴 run은 만료 전이면 `XRANGE run:{id} - +`로 이벤트 이력을 조회할 수 있다.

### 이벤트 로그 저장소

| 저장소 | 선택 조건 |
|---|---|
| Redis Pub/Sub + List | LangGraph Platform과 Aegra가 쓰는 조합. cursor와 중복 처리는 직접 구현 |
| Redis Streams | 새로 구현하면서 cursor와 길이 제한을 기본 기능으로 쓰려는 경우 |
| Postgres outbox + LISTEN/NOTIFY | 이미 Postgres를 운영하고 Redis 의존을 줄이려는 경우 |
| NATS JetStream | multi-AZ와 강한 영속성이 필요한 경우 |
| Kafka | 고볼륨 event sourcing이 필요한 경우 |

### Aegra와 직접 구현

[Aegra](https://github.com/ibbybuilds/aegra)는 LangGraph SDK와 호환되는 API를 Apache-2.0으로 구현한 서버다. 2026-04 이전에는 LangGraph Platform을 대신할 OSS가 없어([langchain-ai/langgraph#6709](https://github.com/langchain-ai/langgraph/issues/6709)) ARQ로 직접 구현하는 방법이 사실상 유일했다.

| | LangGraph Platform | Aegra | ARQ + Redis Streams 직접 구현 |
|---|---|---|---|
| 라이선스 | Elastic License 2.0 | Apache-2.0 | 직접 소유 |
| 큐 | Redis List + `BLPOP` | 개발용 in-memory, 운영용 Redis List + `BLPOP` | Redis sorted set을 주기적으로 조회 |
| 이벤트 전달 | Pub/Sub | [Pub/Sub + run별 List](https://docs.aegra.dev/guides/worker-architecture) | Streams |
| 배포 | LangSmith managed | self-hosted (PyPI / Docker) | self-hosted |
| Studio 호환 | 지원 | 지원 | 별도 구현 |
| 직접 유지할 부분 | 적음 | 설정과 업그레이드 | lease, reaper, SSE 전달, 버퍼 약 1500줄(추정) |

일반 챗과 분 단위 agent라면 Aegra를 먼저 검토하는 편이 낫다. in-memory 큐를 쓰는 LocalExecutor는 추가 지연이 약 1–3ms로 추정되지만 단일 인스턴스용이고 crash 복구가 없다. 운영용 WorkerExecutor의 추가 지연은 약 10–30ms로 추정한다. NATS나 Kafka를 써야 하거나 Aegra가 지원하지 않는 도메인 정책이 꼭 필요하면 직접 구현한다.

글을 처음 쓴 2026-05-10에 Aegra는 v0.9.14, 약 880 stars였고 cron은 [#316](https://github.com/ibbybuilds/aegra/issues/316)에서 개발 중이었다. 2026년 12월 기준 v0.14.0이며 cron과 MCP를 기본 지원하고, A2A와 MCP adapter 이슈([#261](https://github.com/ibbybuilds/aegra/issues/261))는 열려 있다. 반면 ARQ는 [유지보수 전용 상태](https://github.com/python-arq/arq/issues/510)라 심각한 보안 문제 외의 수정은 기대하기 어렵다. 새로 직접 구현한다면 이 점을 큐 라이브러리 선택에 반영해야 한다.

## 장애별 보장 범위

이벤트 로그가 있어도 모든 장애를 견디지는 못한다. 이미 발행한 이벤트를 다시 받는 일과, 중간에 끊긴 inference를 토큰 재과금 없이 이어 가는 일은 다른 문제다. 필요한 보장을 아래 표에서 먼저 고르고 저장소를 정하는 편이 낫다.

| 장애 | Pub/Sub + 메모리 버퍼 | Redis Streams (`XREAD`) | Postgres event table | Cloudflare DO + SQLite | OpenAI Responses background |
|---|---|---|---|---|---|
| 클라이언트 재접속 | 일부(producer가 살아 있을 때) | 가능 | 가능 | 가능 | 가능(`starting_after`) |
| 웹/API pod 재시작 | 불가 | 가능 | 가능 | 가능(SQLite에서 복원) | 가능 |
| 실행 중 worker crash | 불가 | 일부(발행된 이벤트만 보존) | 일부(발행된 이벤트만 보존) | 일부(inference 재호출 필요) | 일부(OpenAI가 재시도 결정) |
| provider 스트림 끊김 | 불가 | 불가(재호출 필요) | 불가 | 불가 | 일부(내부 재시도) |
| 재과금 없는 inference 재개 | 불가 | 불가 | 불가 | 불가(RFC #1257의 대상) | 일부(OpenAI 내부에서 처리) |
| Redis 전체 손실 | 불가 | 불가 | 가능 | 해당 없음 | 가능 |
| Postgres 손실 | 해당 없음 | 가능 | 불가 | 해당 없음 | 해당 없음 |
| 보관 기간 | 즉시 소멸 | `MAXLEN`/TTL로 지정 | 정책에 따라 수일–수개월 | actor 생애주기 | 약 10분 |

### 재과금 없는 inference 재개

provider가 이미 생성하고 과금한 토큰을 잃지 않으려면 실행 프로세스와 provider 사이에 응답을 저장하는 계층이 있어야 한다.

| 접근 | 사용처 | 한계 |
|---|---|---|
| 발행된 이벤트 재전송 | LangGraph, OpenAI background, Cloudflare AIChatAgent, Vercel resumable-stream | provider 스트림이 끊긴 뒤의 토큰은 복구하지 못함 |
| provider 내부 재시도 | OpenAI background mode | 해당 provider에 종속, self-host 불가 |
| inference 앞단의 응답 버퍼 | Cloudflare AI Gateway, 자체 proxy | 토큰 단위 저장과 cursor 구현 비용이 큼 |
| 체크포인트에서 다시 호출 | Temporal, ARQ retry | 토큰이 다시 과금됨 |

Cloudflare는 응답 버퍼를 별도 Worker로 구현한 [실험적 프로토타입](https://github.com/cloudflare/agents/pull/1262)을 공개했다. 2026년 12월 기준 AI Gateway의 재개 기능은 [문서에 API가 있지만 정식 출시 전](https://github.com/cloudflare/ai/blob/main/docs/concepts/resume.md)이다. 일반 애플리케이션은 이벤트 재전송까지만 직접 구현하고, 재과금 없는 재개는 OpenAI background나 게이트웨이에 맡기는 편이 현실적이다.

## Kubernetes 운영에서 정할 것

### 대기 작업 수로 worker 늘리기

LLM 호출은 대부분 I/O 대기라 CPU나 메모리 사용률로는 worker 부족을 알기 어렵다. 대기 중인 run 수를 기준으로 삼는다. [KEDA](https://keda.sh/)의 [Redis Lists scaler](https://keda.sh/docs/2.19/scalers/redis-lists/)를 쓰면 다음과 같다.

```yaml
apiVersion: keda.sh/v1alpha1
kind: ScaledObject
spec:
  scaleTargetRef:
    name: langgraph-worker
  pollingInterval: 10          # 10초마다 backlog 측정
  minReplicaCount: 2
  maxReplicaCount: 50
  advanced:
    horizontalPodAutoscalerConfig:
      behavior:
        scaleDown:
          stabilizationWindowSeconds: 600   # scale-in 보수적 (in-flight run 보호)
  triggers:
    - type: redis
      metadata:
        listName: langgraph:run-queue
        listLength: "20"        # avg 20 jobs/worker 초과 시 추가
```

- 늘릴 때는 빠르게, 줄일 때는 천천히 한다. `cooldownPeriod`는 [replica를 0으로 줄일 때만](https://keda.sh/docs/2.19/reference/scaledobject-spec/) 적용되므로, `minReplicaCount`가 2인 이 예시에서는 HPA의 `stabilizationWindowSeconds`로 축소를 늦춘다. 600초는 예시값이며 run 길이에 맞춰 정한다.
- `maxReplicaCount`는 Postgres connection pool과 LLM provider, 검색, 내부 시스템의 rate limit을 기준으로 정한다. worker만 늘리면 이쪽이 먼저 막힌다.
- `preStop` hook에서 실행 중인 run을 체크포인트까지 진행한 뒤 종료한다.
- `chat_fast`와 `heavy`에 ScaledObject를 하나씩 두고, `heavy`의 `maxReplicaCount`는 낮게 잡는다.
- `listName`은 큐의 실제 키로 바꾼다. ARQ의 기본 키는 `arq:queue`다. ARQ 큐는 sorted set이지만 KEDA scaler가 [자료형을 확인해 `ZCARD`로 센다](https://github.com/kedacore/keda/blob/main/pkg/scalers/redis_scaler.go). ARQ는 작업이 끝날 때 큐에서 지우므로 이 값에는 실행 중인 작업도 포함된다.

### 장애가 번지지 않게 영역 나누기

[LangSmith의 배포 구조](https://docs.langchain.com/langsmith/data-plane)([Kubernetes 구성](https://docs.langchain.com/langsmith/kubernetes))는 LangChain이 호스팅하는 control plane과 고객 클러스터의 data plane을 나눈다. 여기에 외부 연동을 따로 떼면 세 영역이 된다.

| 영역 | 포함 | 장애 영향 |
|---|---|---|
| Control Plane | GitOps(ArgoCD), Helm, Vault, Policy/RBAC, Tool Registry | 신규 배포 지연. 기존 run은 계속 실행되어야 함 |
| Data Plane | UI, BFF, Agent API, Worker, Redis, Postgres | run 생성, 실행, 스트리밍에 직접 영향 |
| Integration Plane | MCP Proxy, Egress Gateway, 외부 API/내부 시스템 어댑터, LLM Gateway | 특정 tool 실패. circuit breaker로 격리 |

이벤트 로그와 체크포인트는 Data Plane에 두어 ArgoCD가 죽어도 실행 중인 run과 스트리밍이 이어지게 한다. Vault 장애 때는 이미 mount된 secret의 TTL 동안 버틴다.

### Run 상태와 종료 규칙

재접속한 클라이언트가 같은 결과를 보려면 run 상태의 전이가 정해져 있어야 한다. 종료 상태로 들어가는 전이는 한 번만 일어난다.

```mermaid
flowchart TB
  Q[queued] --> R[running]
  R -->|승인 필요| A[waiting_approval]
  A -->|승인| R
  R -->|일시 오류| T[retrying]
  T -->|재시도| R
  R -->|취소 요청| C[cancelling]
  R -->|succeeded| E[종료]
  A -->|rejected| E
  T -->|failed| E
  C -->|cancelled| E
```

| 상태 | 의미 | 필요한 처리 |
|---|---|---|
| `queued` | DB에 run 저장 + Redis 신호 발송 | Redis 장애 뒤 DB를 조회해 신호 재발송 |
| `running` | worker가 graph 실행 중 | `preStop` 종료 처리, 체크포인트 주기 |
| `waiting_approval` | 사람의 승인 대기 | 오래 걸릴 수 있으므로 DB 체크포인트 필수 |
| `retrying` | 일시 오류 재시도 | 재시도 한도, exponential backoff, idempotency key |
| `cancelling` | 중단 처리 중 | Redis 취소 신호와 graph의 협조적 취소 |
| `succeeded`/`failed`/`rejected`/`cancelled` | 종료 | 다른 상태로 전이 금지 |

한 번 `succeeded`가 된 run은 `failed`로 바뀔 수 없다. DB row constraint로 막고, 종료된 run을 다시 실행할 때는 새 run을 만든다.

### 데이터별 원본 저장소

Redis에는 신호와 캐시, 짧게 보관할 이벤트만 둔다. 사용자 대화 원문, tool과 외부 API 결과, 최종 산출물의 원본을 Redis에 두지 않는다. Redis를 모두 잃어도 Postgres만으로 실행 중이던 run을 복구할 수 있어야 한다.

| 데이터 | 원본 저장소 | 캐시/전달 | 원칙 |
|---|---|---|---|
| Thread metadata | Postgres | API memory cache | DB 단일 소유 |
| Run lifecycle | Postgres | Redis 신호 | DB 상태가 기준 |
| Checkpoint | Postgres | 없음 | DB에만 저장 |
| 실시간 이벤트 | Redis Stream | 없음 | 긴 재전송이 필요하면 DB event table 추가 |
| 장기 보관 이벤트 | Postgres event table 또는 Object Storage | Redis 일부 | 보관 정책 결정 |
| 승인 결정 | Postgres | UI cache | 감사 대상 |
| Tool call 감사 기록 | Postgres 또는 감사 저장소 | 없음 | 보존 정책 |
| 산출물, 첨부 파일 | Object Storage(S3/MinIO) | CDN | DB에는 URI + checksum |
| Trace, metric, log | LangSmith / OTEL / Loki | 없음 | PII 마스킹 |

### 이벤트 형식

UI와 다른 시스템이 같은 로그를 읽으려면 이벤트 종류를 미리 정해야 한다. LangGraph, OpenAI Responses, Inngest, Cloudflare의 이벤트를 묶으면 다음과 같다. 예를 들어 OpenAI의 `response.output_text.delta`와 LangGraph의 `messages/partial`은 `token.delta`에 가깝다.

| 이벤트 | 발생 주체 | UI 의미 | 저장 |
|---|---|---|---|
| `run.started` | API | run 시작 | DB |
| `node.started` / `node.completed` | Worker | graph 진행 단계 | trace + optional DB |
| `token.delta` | Worker | 답변 스트리밍 | Redis |
| `tool.requested` / `tool.completed` | Worker / MCP | tool 호출 | 감사 DB |
| `approval.required` / `approval.decided` | Worker / API | 사람의 승인 | DB |
| `run.completed` / `run.failed` | Worker / API | 종료 | DB |

## 참고

- [LangGraph Platform Streaming](https://docs.langchain.com/langgraph-platform/streaming)
- [LangGraph reliable streaming changelog](https://changelog.langchain.com/announcements/reliable-streaming-and-efficient-state-management-in-langgraph)
- [How LangGraph Uses Redis for Fault-Tolerant Task Execution](https://neuralware.github.io/posts/langgraph-redis/index.html)
- [Aegra (LangGraph Platform OSS port, Apache-2.0)](https://github.com/ibbybuilds/aegra)
- [LangGraph #6709: OSS Postgres runtime issue](https://github.com/langchain-ai/langgraph/issues/6709)
- [OpenAI Background mode guide](https://platform.openai.com/docs/guides/background)
- [OpenAI: Speeding up agentic workflows with WebSockets](https://openai.com/index/speeding-up-agentic-workflows-with-websockets/)
- [Anthropic Messages streaming](https://platform.claude.com/docs/en/api/messages-streaming)
- [Vercel resumable-stream](https://github.com/vercel/resumable-stream)
- [AI SDK UI: Chatbot Resume Streams](https://ai-sdk.dev/docs/ai-sdk-ui/chatbot-resume-streams)
- [Resumable AI SDK v5 Streams with Upstash Realtime](https://upstash.com/blog/realtime-ai-sdk)
- [Cloudflare Agents docs](https://developers.cloudflare.com/agents/)
- [Cloudflare AIChatAgent (chunk SQLite + reconnect replay)](https://developers.cloudflare.com/agents/api-reference/chat-agents/)
- [Cloudflare Agents RFC #1257: AI Gateway durable response buffer](https://github.com/cloudflare/agents/issues/1257)
- [Inngest Realtime docs](https://www.inngest.com/docs/features/realtime)
- [Replit Agent 3 + Mastra/Inngest](https://mastra.ai/blog/replitagent3)
- [Temporal: Orchestrating ambient agents](https://temporal.io/blog/orchestrating-ambient-agents-with-temporal)
- [Durable by Design: Temporal Outside, LangGraph Inside](https://medium.com/@dorangao/durable-by-design-temporal-outside-langgraph-inside-0931478bc033)
- [KEDA Redis Lists Scaler](https://keda.sh/docs/2.19/scalers/redis-lists/)
- [Kubernetes NetworkPolicy](https://kubernetes.io/docs/concepts/services-networking/network-policies/)
- [LangSmith self-hosted deployment](https://docs.langchain.com/langsmith/deploy-standalone-server)
- [Redis Streams 공식 docs](https://redis.io/docs/latest/develop/data-types/streams/)
- [Redis XADD command (MAXLEN ~ N)](https://redis.io/docs/latest/commands/xadd/)
- [Redis Streams vs Pub/Sub](https://oneuptime.com/blog/post/2026-01-21-redis-streams-vs-pubsub/view)
- [HTML Standard: Server-Sent Events](https://html.spec.whatwg.org/multipage/server-sent-events.html)
- [arq worker.py (sorted set 큐와 `poll_delay`)](https://github.com/python-arq/arq/blob/main/arq/worker.py)
- [arq #510: Maintenance only mode](https://github.com/python-arq/arq/issues/510)
- [Aegra Worker Architecture](https://docs.aegra.dev/guides/worker-architecture)
- [Cloudflare AI: Resumable streaming](https://github.com/cloudflare/ai/blob/main/docs/concepts/resume.md)
