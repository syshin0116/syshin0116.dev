---
title: LLM Compiler for Parallel Function Calling
date: 2025-01-26
tags:
- AI
- PaperReview
- llm
- ToolCalling
- optimization
- ParallelProcessing
- Plan-and-Execute
draft: false
enableToc: true
description: "의존 관계가 없는 함수 호출을 병렬로 실행하는 LLMCompiler 논문을 정리한다. 세 구성 요소의 동작과 재계획, 벤치마크 결과와 비교 대상, 효과가 작은 경우를 다룬다."
summary: "LLMCompiler는 LLM이 함수 호출 계획을 의존 관계 그래프로 먼저 만들고, 의존하지 않는 호출을 동시에 실행하는 방법이다. ReAct와 비교해 지연 시간은 최대 3.7배, 비용은 최대 6.7배 줄었고 정확도는 최대 약 9% 올랐다. Planner, Task Fetching Unit, Executor의 역할과 재계획, 벤치마크별 비교 조건을 정리한다."
published: 2025-01-26
modified: 2026-12-26
---
LLMCompiler는 여러 함수 호출을 LLM이 하나씩 추론하며 실행하는 대신, 호출 계획을 의존 관계 그래프로 먼저 만들고 서로 의존하지 않는 호출을 동시에 실행한다. 논문은 ReAct와 비교해 지연 시간을 최대 3.7배, 비용을 최대 6.7배 줄이고 정확도를 최대 약 9% 높였다고 보고한다. 호출이 서로 독립적일수록 효과가 크고, 앞 결과를 봐야 다음 호출을 정할 수 있는 작업에서는 이점이 줄어든다.

이 글은 논문과 저자의 발표 영상을 함께 정리한 것이다.

- paper: [https://arxiv.org/abs/2312.04511](https://arxiv.org/abs/2312.04511)
- github: [https://github.com/SqueezeAILab/LLMCompiler](https://github.com/SqueezeAILab/LLMCompiler)
- youtube: [https://youtu.be/aoLtTIYAafY?si=9d4O99LWEWpX15Oc](https://youtu.be/aoLtTIYAafY?si=9d4O99LWEWpX15Oc) (LlamaIndex 웨비나)

저자는 Sehoon Kim, Suhong Moon, Ryan Tabrizi, Nicholas Lee, Michael W. Mahoney, Kurt Keutzer, Amir Gholami다.

## 순차 함수 호출의 문제

LLM은 복잡한 계산이나 개인 데이터베이스 접근을 혼자 처리하기 어렵다. 함수 호출(Function Calling, Tool Calling)은 LLM이 필요한 함수를 부르고 그 출력을 받아 작업을 마치게 하는 방식이다.

ReAct는 함수를 호출하고, 결과를 분석하고, 다음 행동을 추론하는 과정을 반복한다. 호출마다 LLM 추론이 끼어들어 지연 시간과 비용이 늘어난다. 이미 부른 함수를 다시 부르며 반복에 빠지거나, 중간 결과만 보고 일찍 끝내 답이 틀리기도 한다.

![같은 질문에서 ReAct는 검색을 차례로 두 번 하고, LLMCompiler는 두 검색을 동시에 실행하는 비교](https://i.imgur.com/MXtRn9V.png)

두 사람의 국적이 같은지 묻는 질문에서 두 검색은 서로의 결과가 필요 없다. ReAct는 이를 차례로 실행하지만 LLMCompiler는 한 번에 실행해 이 예시에서 1.8배 빨라진다.

## LLMCompiler의 구조

컴파일러가 의존성이 없는 명령을 찾아 병렬로 실행하는 최적화에서 착안했다.

- Function Calling Planner: 사용자 입력을 작업으로 나누고 의존 관계를 DAG(방향성 비순환 그래프)로 만든다. 사용자는 도구 정의와 예시를 제공한다.
- Task Fetching Unit: 의존하는 작업이 모두 끝난 작업을 골라 실행을 맡긴다.
- Executor: 넘겨받은 작업을 병렬로 실행한다.

![Microsoft와 Apple의 시가총액 질문을 네 작업으로 나누고 Task Fetching Unit이 Executor에 넘기는 과정](https://i.imgur.com/xOrVoXe.png)

그림의 질문은 "Microsoft의 시가총액이 Apple의 시가총액을 초과하려면 얼마나 증가해야 하는가?"이다. 두 회사의 시가총액 검색(작업 1, 2)은 독립적이므로 함께 실행한다. 계산(작업 3)은 두 결과가 나온 뒤 `$1`, `$2` 자리를 실제 값으로 바꿔 실행하고, 마지막으로 LLM이 답을 정리한다(작업 4).

### 재계획

중간 결과를 봐야 다음 작업을 정할 수 있는 문제는 처음에 만든 그래프 하나로 풀 수 없다. 이때는 실행 결과를 Planner로 돌려보내 새 계획을 만든다. 발표에서는 웹에서 물건을 고르다가 예상과 다른 결과가 나온 상황을 예로 들었다.

```mermaid
flowchart TB
    Q["사용자 질문"] --> P["Planner: 작업 그래프 생성"]
    P --> T["Task Fetching Unit"]
    T -->|실행 가능한 작업| E["Executor: 병렬 실행"]
    E -->|완료한 결과| T
    E --> J{"답하기에 충분한 결과"}
    J -->|아니요: 중간 결과 전달| P
    J -->|예| A["최종 답변"]
```

## 평가

| 평가 작업 | 데이터셋/벤치마크 | 관찰 결과 | 비교 대상 |
| --- | --- | --- | --- |
| 단순 병렬화 | HotpotQA (Yang et al., 2018) | 1.80배 속도 향상, 3.37배 비용 절감 | ReAct |
| 단순 병렬화 | Movie Recommendation (BIG-bench, Srivastava et al., 2022) | 3.74배 속도 향상, 6.73배 비용 절감 | ReAct |
| 복잡한 의존 관계 | ParallelQA | 최대 2.27배 속도 향상, 4.65배 비용 절감, 9% 정확도 향상 | ReAct |
| 동적 재계획 | Game of 24 (Yao et al., 2023b) | 2배 속도 향상 | Tree-of-Thoughts |
| 대화형 의사 결정 | WebShop | 최대 101.7배 속도 향상, 25.7% 성공률 향상 | 속도는 LATS |

값은 [논문](https://arxiv.org/abs/2312.04511)의 본문과 표 1~3에서 가져왔다. 수치를 읽을 때는 비교 조건을 함께 봐야 한다.

- WebShop의 101.7배는 순차 탐색을 하는 LATS와 비교한 값이다. ReAct보다는 오히려 느리다(gpt-3.5-turbo에서 10.48초와 5.98초). 논문은 Planner의 부담을 주된 이유로 들고, 대신 성공률은 ReAct보다 높다.
- 정확도 약 9% 향상은 LLaMA-2 70B로 ParallelQA를 푼 결과(59.59%에서 68.14%)다. GPT 모델에서는 89.09%와 89.38%로 거의 같다.
- HotpotQA의 정확도는 ReAct의 반복을 줄이는 프롬프트를 더하면 62.47%, LLMCompiler는 62.00%로 비슷하다.

속도와 비용은 줄지만, 정확도는 순차 실행에서 자주 실패하던 모델이나 작업에서 주로 올라간다.

## 기존 연구와의 차이

| 방법 | 접근 방식 | 한계 |
| --- | --- | --- |
| 모델, 시스템 수준 최적화 | 모델 설계와 시스템 효율 개선 | 모델을 고칠 수 없는 블랙박스 LLM에는 적용하기 어려움 |
| Skeleton-of-Thought (Ning et al., 2023) | 답의 뼈대를 먼저 만들고 각 부분을 병렬로 생성 | 작업이 독립적이라고 가정해 코딩, 수학 같은 문제에는 부적합 |
| OpenAI 병렬 함수 호출 | 한 응답에서 여러 함수 호출을 생성 | OpenAI 모델에서만 사용 가능 |
| ReWOO (Xu et al., 2023) | 추론, 실행, 관찰을 분리해 토큰과 비용 절감 | 병렬 함수 호출과 동적 재계획 미지원 |
| LLMCompiler | 의존 관계 그래프로 병렬 실행하고 필요하면 재계획 | Planner 호출이 추가됨 |

> [!note] 2026년 12월 기준
> 병렬 함수 호출은 OpenAI 밖에서도 쓸 수 있다. 예를 들어 Claude는 [기본 설정에서 한 응답에 여러 도구를 호출](https://platform.claude.com/docs/en/agents-and-tools/tool-use/parallel-tool-use)한다. 서로 독립된 호출 몇 개라면 이 기능으로 충분하고, LLMCompiler 방식은 뒤 호출이 앞 결과를 참조하는 여러 단계를 한 번에 계획할 때 의미가 있다.

## 적용 기준과 남은 방향

여러 문서나 회사, 상품을 같은 방식으로 조회한 뒤 합치는 작업처럼 호출이 많고 서로 독립적이면 효과가 크다. 호출이 한두 번이거나 매번 앞 결과에 따라 달라지면 Planner의 비용만 더해질 수 있으므로 ReAct가 단순하다.

발표에서는 앞으로 기존 컴파일러의 최적화 기법을 더 적용해 여러 모델을 효율적으로 나눠 쓰는 방향을 제시했다.

ReWOO와 LLMCompiler의 계획 방식은 [[2025-01-18-web-search|LangChain Open Tutorial의 Web Search 연구]]에서 비교했고, ReAct와 Plan-and-Execute의 선택 기준은 [[2025-06-04-Agent Architecture Comparison|LLM 에이전트 아키텍처 비교]]에 정리했다.
