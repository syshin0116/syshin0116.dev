---
title: "Durable 에이전트 런타임"
tags:
  - AI
  - agent
  - LangGraph
  - durability
  - Backend
  - comparison
summary: "Durable 에이전트 런타임은 진행 상태를 저장해 프로세스가 죽어도 이어 가게 한다. 도구 실행 중에 죽었을 때 LangGraph와 Aegra는 도구를 다시 부르고, pi-durable은 기본으로 다시 부르지 않고 모델에 알린다. 어느 쪽이든 외부에 영향을 주는 도구에는 중복 방지가 필요하다."
sources:
  - content/AI/2026-12-26-pi-durable과-LangGraph-Aegra-비교.md
status: seedling
confidence: medium
reviewed: null
created: 2026-12-26
updated: 2026-12-26
draft: false
---

Durable 에이전트 런타임은 에이전트의 실행 상태를 저장해 두고 중단된 곳부터 이어서 돌리는 도구다. 이 페이지는 pi-durable 1.12.0, LangGraph 1.3.6, Aegra 0.14.0을 비교한 글을 정리한다.[^1]

## Key Claims

- 모의 결제 도구가 실행되는 도중에 프로세스를 죽인 실험에서 LangGraph와 Aegra는 도구를 두 번 불렀고, pi-durable 기본값은 한 번만 불렀다.[^1]
- pi-durable에서 `replay: "safe"`로 선언한 도구는 다시 부른다.[^1]
- 이미 끝난 도구는 세 구성 모두 다시 부르지 않았다. 결과가 저장돼 있었기 때문이다.[^1]
- LangGraph의 `interrupt()`는 재개할 때 노드를 처음부터 다시 실행하므로 부작용은 승인 뒤로 옮긴다.[^1]
- Aegra는 Redis 브로커를 켜면 다른 서버가 만료된 실행을 넘겨받는다. pi-durable은 저장소마다 쓰는 프로세스가 하나다.[^1]
- pi-durable은 스스로 실험 단계라고 밝히고, 1.0.0 이후 석 달이 안 되는 동안 호환되지 않는 변경이 70건이었다.[^1]

## 고르는 기준

| 조건 | 후보 |
|---|---|
| Python, 여러 서버가 작업을 넘겨받아야 함 | LangGraph와 Aegra[^1] |
| TypeScript, 저장소마다 담당 프로세스 하나, API 변경 감당 가능 | pi-durable[^1] |
| TypeScript, 여러 서버가 작업을 넘겨받아야 함 | Vercel eve나 워크플로 엔진[^1] |

브라우저가 끊겼다 다시 붙을 때 이벤트를 이어 받는 방법은 [[sse-실시간-갱신]]에 정리했다.

## Footnotes

[^1]: content/AI/2026-12-26-pi-durable과-LangGraph-Aegra-비교.md
