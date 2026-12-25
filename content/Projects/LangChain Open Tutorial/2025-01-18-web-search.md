---
title: LangChain Open Tutorial - Web Search 연구
date: 2025-01-18
tags:
- langchain
- web-search
- research
- agents
- planning
- reasoning
draft: false
enableToc: true
description: "웹 검색 에이전트를 만들기 전에 조사한 Plan-and-Execute, ReWOO, LLMCompiler의 구조와 병렬 처리, 의존 관계 표현을 비교한다."
summary: "웹 검색 에이전트 튜토리얼을 만들기 전에 조사한 계획-실행 분리 에이전트 세 구조를 비교한다. Plan-and-Execute는 구현이 단순하지만 순차 실행하고, ReWOO는 변수로 이전 단계의 결과를 참조하며, LLMCompiler는 작업을 DAG로 나눠 의존성이 없는 작업을 병렬 실행한다. 여러 API를 동시에 불러야 하면 LLMCompiler가 유리하지만 구현이 복잡해 초기에는 Plan-and-Execute로 시작하는 편이 낫다고 정리했다."
published: 2025-01-18
modified: 2026-12-26
---
웹 검색 에이전트 튜토리얼을 만들기 전에 계획과 실행을 분리하는 에이전트 구조를 조사했다. ReAct는 도구를 부를 때마다 LLM을 호출해 단계가 길어질수록 비용과 시간이 늘어난다. 여러 API를 동시에 불러야 하면 LLMCompiler가 유리하지만 구현이 복잡하므로, 초기에는 Plan-and-Execute로 시작하는 편이 낫다고 판단했다. 이 조사를 바탕으로 만든 튜토리얼은 [[2025-02-12-cot-web-search|CoT 기반 스마트 웹 검색]]에 있다.

세 구조의 설명은 LangChain 블로그의 [Plan-and-Execute Agents](https://blog.langchain.dev/planning-agents/)를 바탕으로 정리했다.

## 구조 비교

| 에이전트 구조 | 실행 방식 | 병렬 처리 | 변수 활용 | 주요 장점 |
|---|---|---|---|---|
| Plan-and-Execute | 순차적 | 거의 불가 | 제한적 | 단순 구현, 비용 절감 |
| ReWOO | 순차적 | 불가 | 가능 | 작업 간 의존 관계를 명시적으로 표현 |
| LLMCompiler | 의존성에 따라 병렬 | 가능 | 가능 | 빠른 실행 |

## ReAct의 비용 문제

도구를 쓰는 에이전트는 보통 다음 과정을 반복한다.

1. 액션 제안: LLM이 사용자에게 직접 답변할지, 도구를 호출할지 결정한다.
2. 액션 실행: 코드로 도구를 호출한다.
3. 결과 관찰: 응답을 바탕으로 추가 액션이나 최종 응답을 결정한다.

ReAct 에이전트는 매 단계 LLM이 “Thought → Act → Observation”을 반복한다. 이해하기 쉽고 단순하지만, 도구 호출이 10번 필요하면 10번 모두 대형 모델을 호출한다.

## Plan-and-Execute

Wang 등의 Plan-and-Solve Prompting과 BabyAGI에서 영감을 받은 구조이다. Planner가 전체 단계를 미리 계획하고 Executor가 단계별로 도구를 호출한다. 실행 결과를 보고 필요하면 계획을 다시 세운다.

```mermaid
flowchart TB
    U[사용자 요청] --> P[Planner: 단계 목록 작성]
    P --> E[Executor: 한 단계씩 실행]
    E -->|남은 단계 있음| E
    E -->|결과 전달| R[재계획 판단]
    R -->|계획 수정| P
    R -->|완료| A[최종 답변]
```

- 장점: 도구를 쓸 때마다 Planner(LLM)를 부르지 않아도 된다. 작업 단계를 명시적으로 계획하므로 복잡한 문제에도 유리하다.
- 단점: 단계를 순차로 실행하므로 서로 독립적인 작업도 병렬로 처리하기 어렵다.

예를 들어 “맛집 리스트를 뽑고, 해당 맛집들의 위치를 지도 API로 조회한 뒤, 가장 가까운 지하철역까지의 거리를 계산”하는 작업은 전체 계획을 한 번 세워 두면 대형 모델을 반복 호출하지 않고 순서대로 처리할 수 있다.

## ReWOO (Reasoning Without Observations)

Xu 등이 제안한 방식이다. Planner가 계획(Plan)과 실행할 작업(E#)을 한 번에 모두 제시하고, 뒤 작업이 앞 작업의 결과를 변수로 참조한다.

- Plan: \#E1 작업에서 얻은 결과를 \#E2가 참조하도록 계획
- E1: “Search(‘현재 슈퍼볼에 출전하는 팀 정보’)”
- E2: “LLM(‘\#E1의 결과 중 첫 번째 팀의 쿼터백은 누구인가?’)”

아래 그림처럼 Worker는 결과를 변수에 넣고, Solver는 모인 결과로 마지막에 한 번 답을 만든다.

```mermaid
flowchart TB
    U[사용자 요청] --> P[Planner: 전체 단계와 변수 정의]
    P --> W1[Worker: E1 실행]
    W1 -->|E1 결과 대입| W2[Worker: E2 실행]
    W2 --> S[Solver: 결과 종합]
    S --> A[최종 답변]
```

- 장점: 복잡한 의존 관계를 Planner가 명확히 표현할 수 있고, 각 단계는 필요한 정보만 참조한다.
- 단점: 순차 실행이므로 작업이 많으면 지연 시간이 길어질 수 있다.

프로그래밍에서 함수의 반환값을 다음 함수에 넘기는 방식과 비슷하다.

## LLMCompiler

Kim 등이 제안한 구조로 실행 속도에 초점을 둔다. Planner가 작업을 DAG(Directed Acyclic Graph)로 만들고, 의존성이 풀린 작업부터 동시에 실행한다. DAG는 방향이 있고 순환이 없는 그래프이다. 노드는 작업, 간선은 선후 관계를 나타내므로 서로 이어지지 않은 작업을 찾아 병렬로 실행할 수 있다. Airflow 같은 작업 스케줄러와 빌드 시스템도 같은 구조를 쓴다.

```mermaid
flowchart TB
    U[사용자 요청] --> P[Planner: 작업 DAG를 스트리밍]
    P --> T[Task Fetching Unit: 의존성 확인]
    T --> A1[작업 1]
    T --> A2[작업 2]
    A1 --> J[Joiner: 결과 판단]
    A2 --> J
    J -->|재계획| P
    J -->|완료| R[최종 답변]
```

- Planner: DAG 형태의 작업을 스트리밍으로 생성한다.
- Task Fetching Unit: Planner가 내보내는 작업을 받아 의존성이 충족되는 즉시 실행한다. 병렬 실행을 지원하며, 계획이 끝나기 전에도 일부 작업을 시작할 수 있다.
- Joiner: 전체 결과를 모은 뒤 최종 답변을 만들지, 다시 계획할지 결정한다.

서로 의존하지 않는 API 호출을 한 번에 처리하면 대기 시간이 줄어든다. 논문에서 측정한 속도와 비용은 [[LLM Compiler for Parallel Function Calling|LLMCompiler 논문 리뷰]]에 정리했다.

## 선택 기준

- 여러 도구나 API를 잇달아 호출하는 작업이면 계획과 실행을 분리해 시간과 비용을 줄일 수 있다.
- 단계가 순서대로 이어지면 Plan-and-Execute나 ReWOO로 충분하다. 뒤 단계가 앞 단계의 특정 결과를 써야 하면 변수를 지원하는 ReWOO가 맞다.
- 동시에 여러 API를 불러야 하면 LLMCompiler가 가장 유리할 수 있다. 다만 구현 복잡도가 높으므로 초기에는 Plan-and-Execute로 시작하는 것도 좋은 방법이다.

운영 관점에서 ReAct, Supervisor와 비교한 내용은 [[2025-06-04-Agent Architecture Comparison|에이전트 아키텍처 비교]]에서 다룬다.

## 조사한 자료

- [Language Agent Tree Search Unifies Reasoning Acting and Planning in Language Models](https://arxiv.org/abs/2310.04406)
- [Building (and Breaking) WebLangChain](https://blog.langchain.dev/weblangchain/)
- [Plan-and-Execute Agents](https://blog.langchain.dev/planning-agents/)
- [An LLM Compiler for Parallel Function Calling](https://arxiv.org/abs/2312.04511)

LangGraph 예제 노트북은 `main` 브랜치에서 없어져 당시 버전(0.2.70)의 태그로 연결했다.

- [Reasoning without Observation](https://github.com/langchain-ai/langgraph/blob/0.2.70/docs/docs/tutorials/rewoo/rewoo.ipynb)
- [LLMCompiler](https://github.com/langchain-ai/langgraph/blob/0.2.70/docs/docs/tutorials/llm-compiler/LLMCompiler.ipynb)
- [Plan-and-Execute](https://github.com/langchain-ai/langgraph/blob/0.2.70/docs/docs/tutorials/plan-and-execute/plan-and-execute.ipynb)
