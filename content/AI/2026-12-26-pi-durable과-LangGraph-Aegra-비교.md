---
title: "pi-durable과 LangGraph + Aegra 비교: 에이전트가 일하다 죽으면"
date: 2026-12-26
tags:
  - AI
  - AI-Agent
  - langgraph
  - aegra
  - pi
  - durability
  - architecture
draft: false
enableToc: true
description: 도구가 실행되는 도중에 프로세스를 죽여 pi-durable, LangGraph, Aegra가 어떻게 이어 가는지 비교했다. 저장 방식, 승인 대기, 실행 중 입력, 여러 서버 운영, 커뮤니티 반응과 pi-durable의 운영 준비도까지 다룬다.
summary: "모의 결제 도구가 실행되는 도중에 프로세스를 강제로 죽여 봤다. LangGraph와 Aegra는 도구를 다시 불렀고, pi-durable은 부르지 않고 중단됐다고 모델에 알렸다. 이 차이에서 출발해 저장, 승인, 끼어들기, 서버 확장, 배포를 비교하고 pi-durable을 지금 운영에 써도 될지 따져 봤다."
published: 2026-12-26
modified: 2026-12-26
---

에이전트에게 결제를 시켰다고 하자. 결제 API를 호출한 직후, 결과를 저장하기 전에 서버가 죽었다. 다시 켜면 결제를 한 번 더 해야 할까?

pi-durable과 LangGraph는 이 질문에 다르게 답한다. 둘 다 실행 상태를 저장해 두고 이어서 돌리는 도구인데 기본 동작이 반대다. 여기에 LangGraph를 서버로 띄워 주는 Aegra까지 넣어서, 직접 죽여 보고 코드를 읽으며 비교했다.

> [!note] 비교 기준
> - pi-durable 1.12.0, LangGraph 1.3.6(LangChain 1.7.1), Aegra 0.14.0. 2026년 12월 26일에 확인했다.
> - 강제 종료와 동시 실행은 직접 돌려 봤다. 나머지는 코드와 공식 문서를 읽었다. 성능은 재지 않았다.
> - 나는 Aegra를 업무에 쓰고 PR도 보낸다. 아직 머지되지 않은 기능은 넣지 않았다.

## 짧은 결론

- 저장소마다 쓰기를 한 프로세스에 맡길 수 있는 TypeScript 제품이고 API 변경을 따라갈 수 있다면 pi-durable이 잘 맞는다.
- 여러 사용자가 쓰는 Python 서비스를 서버 여러 대로 운영한다면 LangGraph와 Aegra 쪽이 맞는다.
- 어느 쪽이든 결제나 메일처럼 외부에 영향을 주는 도구에는 멱등 키가 필요하다. 같은 요청이 두 번 와도 한 번만 처리하게 해 주는 값이다.
- pi-durable은 복구 설계가 꼼꼼하지만 아직 실험 단계다. 중요한 업무의 중심에 두기에는 이르다고 본다.

## 맡는 일이 다르다

LangGraph는 노드와 엣지로 에이전트의 실행 순서를 짜는 라이브러리다. [Aegra](https://github.com/aegra/aegra)는 그 그래프를 HTTP API로 제공하는 서버로, 실행 큐와 스트리밍, 인증 연결, cron을 맡는다. LangChain의 상용 Agent Server와 비슷한 역할을 하는 오픈소스다.

[pi-durable](https://github.com/earendil-works/pi/tree/main/packages/durable)은 앱 안에 넣는 TypeScript 라이브러리다. 모델을 부르고 도구를 실행하는 루프가 들어 있어서 그래프를 따로 짤 필요가 없다. HTTP 서버와 인증은 직접 만든다.

```mermaid
flowchart TB
    subgraph PI[pi-durable을 쓸 때]
        direction TB
        H1[내 앱: HTTP, 인증, 화면]
        H1 --> H2[pi-durable: 에이전트 루프, 대화, 도구]
        H2 --> H3[(SQLite, JSONL 등)]
    end
    subgraph LG[LangGraph와 Aegra를 쓸 때]
        direction TB
        G0[내 앱: 화면]
        G0 --> G1[Aegra: HTTP, 큐, 스트리밍]
        G1 --> G2[내 그래프: 노드와 도구]
        G2 --> G3[(Postgres)]
        G1 --> G4[(Redis)]
    end
```

| | pi-durable | LangGraph + Aegra |
|---|---|---|
| 직접 작성하는 것 | 도구, 확장, HTTP 서버 | 그래프, 도구 |
| 언어 | TypeScript | Python (LangGraph는 JS판도 있음) |
| 저장소 | SQLite, JSONL, IndexedDB, Cloudflare Durable Object | Postgres, 서버를 늘리려면 Redis 추가 |
| 라이선스 | MIT | LangGraph MIT, Aegra Apache-2.0 |
| 스스로 밝힌 단계 | Experimental | LangGraph Stable, Aegra Beta |

npm에는 `pi-durable`이라는 이름의 다른 패키지가 있다. 설치할 때는 `@earendil-works/pi-durable`을 쓴다.

## 도구 실행 중에 죽여 보기

가짜 모델이 도구 두 개를 한꺼번에 부르게 했다. `lookup`은 바로 끝난다. `pay`는 파일에 호출 기록을 남기고 멈춘다. 실제 결제는 하지 않는다. `pay`가 멈춰 있을 때 프로세스를 `SIGKILL`로 죽이고 다른 프로세스에서 이어 갔다.

표에 나오는 `sync`는 저장이 끝나야 다음 단계로 넘어가는 LangGraph 설정이다. `replay: "safe"`는 다시 불러도 되는 도구라고 pi-durable에 알려 주는 선언이다.

| | `lookup` 호출 | `pay` 호출 | 재개한 뒤 모델이 받은 `pay` 결과 |
|---|---|---|---|
| LangGraph (`create_agent`, SQLite, `sync`) | 1번 | 2번 | `paid` |
| Aegra (서버 두 대, Postgres와 Redis) | 1번 | 2번 | `paid` |
| pi-durable 기본값 (SQLite) | 1번 | 1번 | 오류: 중단됐고 일부 실행됐을 수 있음 |
| pi-durable `replay: "safe"` | 1번 | 2번 | `paid` |

끝난 `lookup`은 어디서도 다시 부르지 않았다. 결과가 이미 저장돼 있었기 때문이다. 갈린 건 `pay`다.

Aegra에서는 서버 한 대를 죽인 지 42초 뒤에 다른 서버에서 `pay`가 다시 호출됐다. 내가 따로 한 일은 없었다. LangGraph만 쓸 때는 누군가 다시 실행해 줘야 하는데, 그 일을 Aegra가 한 셈이다. 이때 LangGraph가 끝나지 않은 `pay`를 다시 불렀다.

```mermaid
flowchart TB
    K[도구 실행 중 종료, 결과 없음] --> F{어느 라이브러리인가}
    F -->|LangGraph| L[끝나지 않은 작업을 다시 실행]
    F -->|pi-durable| S{safe이고 중단 한도가 남았나}
    S -->|예| L
    S -->|아니요| E[오류로 모델에 알림]
```

pi-durable은 도구를 부르기 전에 "이 도구를 이 인자로 부르겠다"는 기록부터 저장한다. 다시 켰을 때 기록만 있고 결과가 없으면 중간에 끊긴 것이다. 외부 요청이 실제로 나갔는지는 알 수 없다. 그래서 `replay: "safe"`로 선언한 도구만 다시 부른다. 선언은 죽기 전 코드와 다시 켠 코드에 모두 있어야 하고, 계속 중단되면 `safe`여도 오류로 끝낸다. 나머지 도구는 다시 부르지 않고 모델에 아래 같은 오류를 보낸다.

```text
sent request
[error] Tool pay was interrupted and may have partially run
```

첫 줄은 프로세스가 죽기 전에 실험용 도구가 남긴 출력이다. 모델은 이걸 보고 결제 내역을 조회하거나 사용자에게 물어볼 수 있다. 물론 `pay`를 다시 부를 수도 있다.

LangGraph는 결과가 없는 작업을 다시 실행한다. 검색이나 파일 읽기라면 이쪽이 편하다. 다시 실행해서 성공하면 모델은 중단된 줄도 모르고 정상 결과를 받는다. 결제나 메일이라면 [공식 문서](https://docs.langchain.com/oss/python/langgraph/fault-tolerance)도 부작용이 반복될 수 있으니 멱등하게 만들라고 한다.

### 어디까지 다시 실행되나

LangGraph에서는 그래프를 어떻게 짰느냐에 따라 범위가 달라진다. 노드 하나에서 함수 a, b, c를 차례로 부르다가 c에서 죽여 봤다.

| 작성 방법 | 재개할 때 다시 실행된 것 |
|---|---|
| 노드 안에서 그냥 호출 | a, b, c 전부 |
| 각각 `@task`로 감싸서 호출 | c만 |

`create_agent`는 도구 호출마다 작업을 나눈다. 앞 실험에서는 죽기 전에 `lookup` 결과가 저장돼서 재개할 때 건너뛰었다. 직접 노드를 쓴다면 다시 부르면 안 되는 호출을 `@task`나 별도 노드로 나눈다. 나눠도 실행 중이던 c는 다시 도니 멱등 키는 따로 필요하다.

### 멱등 키는 무엇으로 만드나

도구 호출 ID를 그대로 쓰면 부족하다. 중단됐다는 말을 들은 모델이 도구를 다시 부르면 새 ID가 생긴다. "주문 123의 첫 번째 결제 시도"처럼 업무에서 같은 일인지 구분하는 값으로 만들어야 한다. 결제 API도 그 키를 받아 중복을 막아 줘야 한다. 메일처럼 받는 쪽이 키를 지원하지 않으면 보낸 기록을 직접 조회하거나 사람에게 확인받아야 한다.

## 무엇을 저장하나

LangGraph는 그래프가 한 단계(super-step) 나아갈 때마다 상태를 체크포인트로 저장한다. 같은 단계에서 먼저 끝난 작업의 결과는 따로 적어 둔다. [저장 시점](https://docs.langchain.com/oss/python/langgraph/checkpointers)은 셋 중에 고른다.

- `sync`: 저장이 끝나야 다음 단계로 간다.
- `async`: 다음 단계를 돌리면서 저장한다. 기본값이다. 죽는 순간에 따라 마지막 체크포인트가 없을 수 있다.
- `exit`: 실행이 끝날 때만 저장한다. 중간에 죽으면 그 실행의 중간 상태가 남지 않는다.

pi-durable은 메시지, 작업 단계, 앱 상태를 한 커밋에 묶어 저장하고 나서 화면에 보여 준다. 생성 중인 답변과 도구의 진행 출력은 예외다. 먼저 보여 주고 조금 늦게 저장한다.

모델이 답을 쓰다가 죽으면 어느 쪽도 끊긴 글자부터 이어 쓰지 못한다. pi-durable은 저장된 앞부분이 있으면 중단된 답변으로 남기고, 남은 재시도 횟수 안에서 모델을 다시 부른다. LangGraph는 노드가 따로 저장하지 않은 토큰을 남기지 않고 노드를 다시 실행한다.

## 사람의 승인을 기다릴 때

양쪽 다 대기 상태를 저장하고 실행을 멈출 수 있다. 승인이 사흘 뒤에 와도 그때까지 프로세스를 띄워 둘 필요는 없다.

```mermaid
flowchart TB
    A[대기 상태를 저장하고 멈춤] --> C[응답 도착]
    A --> T[기한 도달, LangGraph는 직접 구현]
    C --> E{승인됐나}
    E -->|예| F[배포]
    E -->|아니요| G[차단]
    T --> G
```

LangGraph는 `interrupt()`로 멈춘다. 재개하면 멈춘 줄에서 이어지지 않고 그 노드를 처음부터 다시 실행한다. `interrupt()` 앞에 메일을 보냈다고 기록하는 코드를 넣었더니 같은 기록이 두 번 남았다. 부작용은 승인 뒤로 옮겨야 한다.

pi-durable은 도구를 실행하기 전에 도는 hook에서 승인을 기다릴 수 있다. 깨어날 때마다 이 검사를 다시 하고, 통과한 다음에야 도구를 처음 실행한다. 승인 검사와 배포 코드가 자연스럽게 나뉜다. LangGraph에서도 승인 노드와 배포 노드를 따로 두면 된다.

기다릴 기한도 다르다. pi-durable은 대기할 때 `until`로 깨어날 시각을 지정할 수 있다. LangGraph의 `interrupt()`에는 기한 인자가 없다. 늦게 온 승인은 재개할 때 앱이 검사해 막을 수 있지만, 응답이 없어도 알아서 만료시키려면 cron 같은 외부 작업이 필요하다.

## 일하는 중에 메시지가 또 오면

에이전트가 도구를 돌리는 동안 사용자가 "npm 말고 pnpm으로 해줘"라고 보냈다고 하자.

pi-durable은 입력을 보낼 때 `whenBusy`로 처리 방법을 고른다.

- `followUp`: 지금 일이 끝난 다음 처리한다. 기본값이다.
- `steer`: 지금 도는 도구 묶음이 끝나면 다음 모델 호출에 끼워 넣는다.
- `reject`: 바쁘면 받지 않는다.

이미 생성 중인 답변을 끊고 끼어드는 옵션은 없고, [이슈](https://github.com/earendil-works/pi/issues/11831)로 올라와 있다.

LangGraph 라이브러리에는 이런 대기열이 없다. LangChain은 이 문제를 double texting이라고 부르고 [상용 Agent Server](https://docs.langchain.com/langsmith/double-texting)에서 네 가지 방식으로 처리한다. Aegra도 동시 실행을 어떻게 처리할지 정하는 `multitask_strategy` 인자를 받는다. 그런데 0.14.0에서 같은 대화(LangGraph에서는 스레드라고 부른다)에 `reject`로 두 번째 실행을 보내 보니 거절되지 않았다. 첫 번째 실행이 `pay`에서 멈춰 있는 동안 두 번째가 함께 돌았다. 코드에도 이 값을 확인해 막는 부분이 없다. [기능 요청](https://github.com/aegra/aegra/issues/253)과 [구현 PR](https://github.com/aegra/aegra/pull/462)은 열려 있다.

Aegra로 만든 채팅 앱에서 동시 실행을 막으려면 지금은 앱 서버가 대화마다 요청을 하나씩만 받아야 한다. 전송 버튼을 잠그는 것만으로는 탭을 두 개 연 사용자를 막지 못한다.

## 연결이 끊겼다 다시 붙을 때

pi-durable의 `watch()`는 연결하면 최근 50개 항목이 담긴 대화 상태를 주고, 그 뒤로는 대화가 바뀔 때마다 변경을 알려 준다. 지나간 이벤트를 하나씩 다시 보내는 방식은 아니다. 브라우저까지 보내는 통로는 직접 만든다.

Aegra는 이벤트를 다시 보낸다. Redis를 켜면 실행마다 최근 이벤트를 1만 개까지 두고 SSE의 `Last-Event-ID` 다음부터 이어 준다. 마지막 이벤트가 나온 뒤 10분이 지나면 지워진다.

실행을 만들면서 바로 스트리밍을 받는 API는 기본 설정에서 연결이 끊기면 실행도 [취소한다](https://docs.aegra.dev/guides/streaming). 새로고침해도 계속 돌게 하려면 `on_disconnect="continue"`를 넘기거나 실행을 먼저 만들고 스트림에 따로 붙는다.

이벤트 재전송과 목록 다시 읽기를 함께 쓰는 방법은 [폴링을 SSE와 Redis로 바꾼 글](/Dev/2026-12-26-4초-폴링을-SSE와-Redis로-바꾸기)에 적었다.

## 서버를 여러 대로 늘릴 때

```mermaid
flowchart TB
    subgraph A[Aegra: 워커가 나눠 처리]
        direction LR
        Q[(Redis 큐)] --> W1[워커 1]
        Q --> W2[워커 2]
        W1 --> DB[(Postgres)]
        W2 --> DB
    end
    subgraph P[pi-durable: 저장소마다 담당 하나]
        direction LR
        U1[사용자 A] --> P1[프로세스 1] --> S1[(저장소 A)]
        U2[사용자 B] --> P2[프로세스 2] --> S2[(저장소 B)]
    end
```

pi-durable에서는 저장소 하나에 동시에 기록할 수 있는 프로세스는 하나다. 다른 프로세스는 읽기 전용으로 열 수 있다. 한 프로세스가 대화를 여러 개 맡는 것은 괜찮다. 규모를 키우려면 사용자나 팀마다 저장소를 나누고 담당을 정한다. 객체마다 전용 저장소가 있는 Cloudflare Durable Object와 잘 맞고, 공식 가이드도 있다.

Aegra는 서버 여러 대가 Postgres 하나를 같이 쓴다. 큐에서 실행을 꺼낸 워커는 앞으로 30초 동안 자기가 맡는다고 Postgres에 기록한다. 이 기록을 lease라고 하고 10초마다 연장한다. 워커가 죽으면 연장이 멈추고, 다른 프로세스가 15초마다 검사하다가 만료된 실행을 큐에 다시 넣는다. 앞 실험의 42초에는 이렇게 기다린 시간이 들어 있다. 이 복구는 Redis 브로커를 켜야 동작하는데 기본값은 꺼짐이다.

워커가 죽지 않고 잠깐 멈췄다가 깨어나는 경우도 있다. Aegra는 lease를 빼앗긴 걸 알면 옛 작업을 취소한다. 그래도 알아채기 전까지는 두 워커가 같은 실행을 처리할 수 있고, 옛 워커의 늦은 쓰기를 모두 거절하는 장치는 [이슈](https://github.com/aegra/aegra/issues/502)로 남아 있다.

## 배포해서 코드가 바뀌면

사흘째 승인을 기다리는 대화가 있는데 그 사이에 새 버전을 배포했다고 하자.

pi-durable은 저장하는 문서와 작업에 버전을 붙인다. 앱은 `migrate()`로 옛 데이터를 새 형식으로 바꾼다. 변환에 실패한 작업은 버리지 않고 막힌 상태로 남긴다. 코드를 고쳐 다시 배포하면 이어 갈 수 있다.

LangGraph는 저장된 상태에 지금 배포된 그래프를 적용한다. 멈춰 있는 대화가 있을 때는 다음을 [조심해야 한다](https://docs.langchain.com/oss/python/langgraph/backward-compatibility).

- 멈춰 있는 노드와 곧 실행할 노드의 이름을 바꾸거나 지우지 않는다.
- 새 필수 키에는 기본값을 준다. 옛 코드가 읽는 키를 바로 지우지 않는다.
- 키 이름을 바꿔도 값은 옮겨지지 않는다. 옮기는 코드를 직접 넣는다.

## 나머지 기능

대화가 길어지면 pi-durable은 내장된 압축으로 앞부분을 요약하고 원본은 남겨 둔다. LangChain에서는 `SummarizationMiddleware`를 붙인다.

과거로 돌아가는 방법은 LangGraph가 더 세밀하다. 체크포인트마다 돌아가서 상태를 고치고 다시 실행할 수 있다. 되돌린 지점 뒤에서 불렀던 도구가 다시 실행될 수 있으니 운영 데이터로 할 때는 조심하자. pi-durable은 이전 메시지에서 대화를 갈라 낸다.

일을 나눠 맡길 때 LangGraph는 그래프 안에 하위 그래프를 넣는다. pi-durable에는 완성된 서브에이전트가 없고, 하위 대화를 만드는 도구를 짧게 짜면 된다. 부모를 중단하면 하위 작업도 멈추지만 백그라운드로 띄운 작업은 따로 지정해야 멈춘다.

앱이 같은 입력을 다시 보내는 경우, pi-durable은 `requestId`가 같으면 한 번만 받는다. Aegra의 실행 생성에는 이런 키가 [아직 없다](https://github.com/aegra/aegra/issues/501).

계속 죽는 작업도 끝없이 되살리지 않는다. 기본 설정에서 pi-durable은 작업이 새 상태를 저장하지 못한 채 다섯 번 연속 중단되면 그 작업을 오류로 끝낸다. 모델 요청은 재시도 규칙이 따로 있다. Aegra는 한 실행의 lease가 네 번째 만료되면 오류로 끝낸다. 세는 대상이 달라서 숫자를 그대로 비교할 수는 없다.

실행 기록은 Aegra에서 OpenTelemetry 설정을 켜면 내보낼 수 있다. pi-durable은 span을 만들어 주고, 내보내는 어댑터는 직접 붙인다. 다만 pi-durable은 실패한 작업의 오류 문장을 500자까지 함께 기록하니, 비밀 값이 섞이지 않는지 봐야 한다.

Aegra에는 인증 기능이 있지만, 설정하지 않으면 모든 요청을 익명 사용자로 처리한다. 외부에 열기 전에 꼭 켜야 한다.

## 장단점

pi-durable

- 장점: 실행 중 끊긴 도구를 기본으로는 다시 부르지 않는다. 끼어들기, 압축, 기한 있는 승인, 데이터 버전 관리가 한 라이브러리에 들어 있다. 별도 서버 없이 SQLite 파일 하나로 시작할 수 있다.
- 단점: API가 자주 바뀐다. 서버와 인증을 직접 만들어야 하고, 저장소마다 담당 프로세스를 정하는 일도 앱의 몫이다. Python 앱에 직접 넣을 수 없다.

LangGraph + Aegra

- 장점: 정해진 업무 순서를 그래프로 고정할 수 있다. 워커를 늘리기 쉽고, 죽은 실행을 다른 서버가 넘겨받는다. 생태계와 자료가 많다.
- 단점: 도구가 다시 호출돼도 결제나 메일이 중복되지 않게 개발자가 막아야 한다. 같은 스레드의 동시 실행도 직접 막아야 한다. Postgres와 Redis를 함께 운영한다.

서버까지 필요 없다면 LangGraph와 체크포인터만 앱에 넣는 방법도 있다. 이때는 죽은 실행을 누가 다시 시작할지 직접 정해야 한다.

## 커뮤니티 반응

pi-durable이 공개됐을 때 [Hacker News 글](https://news.ycombinator.com/item?id=49925969)은 500점을 넘겼다. Slack 봇을 Kubernetes에서 운영하는 한 사용자는 [세션 파일과 별도 워크플로 엔진을 함께 관리하는 부담](https://news.ycombinator.com/item?id=49927795)을 덜 수 있겠다고 기대했다. 자기 시스템에서도 [성공했는지 모르면 에이전트에 알린다](https://news.ycombinator.com/item?id=49934058)는 개발자도 있었다.

걱정도 있었다. [늘어난 복잡도만큼 가치가 있느냐](https://news.ycombinator.com/item?id=49928462)는 의견이 있었고, 대화는 복구돼도 [VM이나 브라우저의 상태는 어떻게 맞추느냐](https://news.ycombinator.com/item?id=49932039)는 질문도 나왔다. 내가 보기에 이 질문은 LangGraph에도 똑같이 해당한다.

LangGraph 쪽에는 자체 구현을 버리고 LangGraph와 Deep Agents로 옮긴 뒤 [아주 튼튼하다](https://news.ycombinator.com/item?id=49727066)고 평가한 개발자가 있다. 겪은 버그는 대부분 화면 쪽 스트리밍에서 나왔다고 한다. GitHub에는 한 사용자가 [복구와 재개 관련 버그 14건](https://github.com/langchain-ai/langgraph/issues/9655)을 모아 검토를 요청한 글도 있다. 사용자가 실행을 취소하면 [화면에 보였던 내용이 저장되지 않는 문제](https://github.com/langchain-ai/langgraph/issues/5672)도 아직 열려 있다.

경쟁 제품을 만드는 Diagrid는 체크포인트만으로는 운영에 필요한 복구가 되지 않는다고 [비판했다](https://www.diagrid.io/blog/checkpoints-are-not-durable-execution-why-langgraph-crewai-google-adk-and-others-fall-short-for-production-agent-workflows). 죽은 실행을 찾아 다시 시작할 주체가 없다는 지적은 LangGraph만 쓸 때는 맞다. Redis를 켠 Aegra는 그 일을 한다. 다만 옛 워커가 늦게 깨어나는 문제는 앞에서 본 대로 남아 있다.

## pi-durable을 지금 운영에 써도 될까

설계와 테스트는 기대 이상이다. 저장소 구현을 검사하는 공용 테스트가 있고, 프로세스를 실제로 `SIGKILL`로 죽이는 테스트도 있다. 테스트 코드가 본 코드의 두 배 가까이 된다.

걸리는 건 변화 속도다. 9월 19일에 처음 npm에 올라왔고 10월 1일에 1.0.0이 나왔다. 그 뒤 석 달이 안 되는 동안 변경 기록에 호환되지 않는 변경이 70건 올라왔다.

| 버전 | 호환되지 않는 변경 |
|---|---|
| 1.0.x | 6건 |
| 1.1 ~ 1.2 | 8건 |
| 1.4.0 | 6건. 이 버전으로 연 SQLite 파일은 1.3 이하에서 읽지 못함 |
| 1.5.0 | 34건 |
| 1.6.0, 1.6.1 | 13건. 1.6.1은 패치 버전인데도 7건 |
| 1.7 ~ 1.12 | 7개 릴리스에서 3건 |

최근 속도는 많이 느려졌다. 그래도 README는 여전히 릴리스 사이에 API가 예고 없이 바뀔 수 있다고 경고한다. 운영에 필요한 기능도 몇 가지 비어 있다.

- [대화 영구 삭제](https://github.com/earendil-works/pi/issues/11026)
- [오래된 기록 정리](https://github.com/earendil-works/pi/issues/12460)
- [공식 Postgres 저장소](https://github.com/earendil-works/pi/issues/12507)
- [종료할 때 새 작업을 멈추고 하던 단계만 마치는 기능](https://github.com/earendil-works/pi/issues/12512)

답변을 만들던 중 재시작하면 그 대화의 진행 상태를 [계속 읽지 못한다는 보고](https://github.com/earendil-works/pi/issues/12181)도 열려 있다. 1.5.2에서 나온 보고이고, 1.12.0에서도 생기는지는 확인하지 못했다.

| 쓰려는 곳 | 내 판단 |
|---|---|
| 개인 도구, 사내 실험 | 써 볼 만하다 |
| 데스크톱 앱, 사용자마다 저장소가 나뉜 서비스 | 버전을 고정하고, 업데이트 전에 백업과 복구를 시험한다면 가능하다 |
| 대화 하나만 완전히 지워야 하는 서비스 | 삭제 기능을 기다린다. 그 사용자의 대화를 전부 지워도 된다면 저장소를 사용자별로 나눠 통째로 지울 수 있다 |
| 결제처럼 중단되면 안 되는 핵심 업무 | 아직 이르다 |

## 비슷한 도구

중단된 도구를 다시 부르지 않고 모델에 알리는 방식은 이제 pi-durable만의 특징이 아니다. Vercel eve와 Cloudflare Think도 비슷한 선택을 했다. Temporal, DBOS, Restate, Hatchet 같은 워크플로 엔진은 끝나지 않은 단계를 다시 실행한다. 아래 표에 있는 도구는 문서와 저장소만 읽었고 직접 죽여 보지는 않았다.

```mermaid
flowchart TB
    subgraph E[워크플로 엔진]
        direction LR
        E1[Temporal]
        E2[DBOS]
        E3[Restate]
        E4[Hatchet]
    end
    subgraph H[저장 기능이 있는 에이전트 도구]
        direction LR
        H1[pi-durable]
        H2[Vercel eve]
        H3[Cloudflare Think]
        H4[Deep Agents]
        H5[AgentRun]
        H6[Restate Harness]
    end
    subgraph M[맡겨서 쓰는 서비스]
        direction LR
        M1[Claude Managed Agents]
        M2[OpenAI Agents API]
    end
```

| 도구 | 언어 | 저장하는 곳 | 도구 실행 중에 죽으면 | 확인한 버전 또는 공개 시점 |
|---|---|---|---|---|
| [Vercel eve](https://github.com/vercel/eve/blob/main/docs/concepts/execution-model-and-durability.mdx) | TypeScript | 직접 띄우면 기본은 로컬 파일, Postgres나 Vercel도 가능 | 시작 기록이 남았으면 다시 부르지 않고 모델에 알림 | 1.28 |
| [Cloudflare Think](https://github.com/cloudflare/agents/blob/main/docs/think/index.md) | TypeScript | Durable Object 안의 SQLite | 다시 부르지 않고 모델에 알림. 안전한 도구만 재실행 지정 | 0.26, 실험 단계 |
| [Restate Harness](https://github.com/restatedev/docs-restate/blob/main/docs/harness/tools.mdx) | TypeScript | Restate 서버 | 다시 실행 | 0.4 |
| [DBOS](https://github.com/dbos-inc/dbos-docs/blob/main/docs/python/tutorials/workflow-tutorial.md) | Python, TypeScript 등 | Postgres 권장, SQLite 가능 | 끝나지 않은 단계를 다시 실행 | Python SDK 3.9 |
| [Temporal](https://github.com/temporalio/documentation/blob/main/docs/encyclopedia/retry-policies.mdx) | 여러 언어 | 별도 서버와 DB | 다시 실행. 기본 횟수 제한 없음 | 서버 1.33 |
| [Hatchet](https://github.com/hatchet-dev/hatchet) | Python, TypeScript, Go 등 | Postgres | 다른 워커에 다시 맡김 | Python SDK 2.3 |
| [Deep Agents](https://github.com/langchain-ai/deepagents) | Python, TypeScript | LangGraph 체크포인터 | 확인하지 못함. LangGraph 위에서 돎 | Python 패키지 0.7 |
| [AgentRun](https://github.com/Parcha-ai/agentrun) | 별도 서버, TypeScript와 Python 클라이언트 | SQLite 또는 Postgres | 다른 실행기가 넘겨받되, 외부 상태를 바꾸다 끊긴 도구는 다시 부르지 않고 중단으로 표시 | 11월 공개 |

TypeScript로 만들고 pi-durable의 기본값이 마음에 들지만 API 변경이 부담스럽다면 eve를 먼저 보겠다. 다만 기록하는 시점이 다르다. pi-durable은 도구를 부르기 전에 기록부터 확정하지만, eve는 도구가 시작된 뒤 기록이 저장되기 전에 죽으면 다시 부를 수 있다. 다른 서버가 이어받게 하려면 기본인 로컬 파일 대신 Postgres처럼 함께 쓰는 저장소도 붙여야 한다. Cloudflare를 쓰고 있다면 Think가 가깝다. pi-durable을 Cloudflare에 올리는 [연결 기능](https://github.com/cloudflare/agents/blob/main/docs/agents/harnesses/pi.md)도 있는데, 공식 지원 범위는 아직 1.11.x다.

여러 서버가 일을 넘겨받으면서도 외부 상태를 바꾸다 끊긴 도구는 다시 부르지 않기를 원한다면 AgentRun도 볼 만하다. 다만 나온 지 얼마 안 됐다.

Python이고 서버를 따로 띄우고 싶지 않다면 DBOS가 눈에 띈다. 에이전트 루프는 없어서 [Pydantic AI](https://github.com/pydantic/pydantic-ai/blob/main/docs/durable_execution/overview.md) 같은 라이브러리와 함께 쓴다. 이때 결제 API처럼 외부를 호출하는 도구 함수는 `@DBOS.step`으로 감싼다. 작업을 큐에 넣거나 다른 DBOS 워크플로를 부르는 함수는 예외로, 감싸지 않는다. 감싸지 않으면 복구할 때 이미 끝난 도구까지 [다시 부를 수 있다](https://github.com/pydantic/pydantic-ai/blob/main/docs/harness/dbos.md). 감싸도 결과를 저장하기 전에 죽으면 다시 부르니 멱등 키는 여전히 필요하다.

에이전트 말고도 여러 서비스를 엮는 긴 업무가 있다면 Temporal이 맞는다. 외부를 호출하는 단계(Activity)는 기본으로 재시도 횟수에 제한이 없다. 전체 제한 시간이 지나거나 재시도할 수 없는 오류가 나거나 취소하면 멈춘다. 결제 같은 단계는 재시도 정책을 따로 정하고 멱등 키를 넣는다.

운영을 아예 맡기고 싶다면 [Claude Managed Agents](https://platform.claude.com/docs/en/managed-agents/overview)나 [OpenAI Agents API](https://developers.openai.com/api/docs/guides/agents-api/errors)가 있다. 도구가 중간에 끊겼을 때 어떻게 처리하는지는 문서에서 분명한 답을 찾지 못했다. OpenAI는 실행이 실패로 끝나도 에이전트가 이미 외부 도구를 불렀을 수 있으니 그 결과부터 확인하라고 안내한다.

## 무엇을 고를까

```mermaid
flowchart TB
    A[다른 서버가 작업을 넘겨받아야 하나] -->|예, Python| G[LangGraph와 Aegra]
    A -->|예, TypeScript| E[eve나 워크플로 엔진]
    A -->|아니요, Python| H[LangGraph와 체크포인터]
    A -->|아니요, TypeScript| C[API 변경을 따라갈 수 있나]
    C -->|예| D[pi-durable]
    C -->|아니요| E
```

LangGraph와 Aegra를 고른다면 운영 전에 네 가지를 확인하자.

1. 부작용이 있는 도구에 업무 단위의 멱등 키를 넣었는가
2. 같은 대화에서 실행이 겹치지 않게 막았는가
3. Redis 브로커를 켜고, 워커를 직접 죽여 복구되는지 봤는가
4. 연결이 끊겨도 실행이 이어지게 설정했는가

이미 Aegra를 쓰는 나로서는 이 차이만으로 pi-durable로 옮길 이유는 크지 않다. 대신 다시 불러도 되는 도구와 안 되는 도구를 나눠서 선언하는 방식을 가져오고 싶다. 위험한 도구는 부르기 전에 기록을 남기고, 재개했을 때 기록만 있고 결과가 없으면 부르지 않고 모델에 알린다. LangChain의 도구 미들웨어로 만들 수 있을 것 같은데, 아직 해 보지는 않았다. 기록을 어디에 저장하고 재개할 때 같은 작업인지 어떻게 알아볼지부터 정해야 한다.
