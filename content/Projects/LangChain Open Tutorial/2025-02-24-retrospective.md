---
title: LangChain Open Tutorial 프로젝트 회고록
date: 2025-02-24
tags:
- langchain
- open-tutorial
- retrospective
- open-source
- collaboration
- rag
draft: false
enableToc: true
description: "LangChain Open Tutorial 오픈소스 프로젝트에 약 7주간 참여해 튜토리얼 3편을 작성하며 배운 점과 개선할 점을 돌아본다."
summary: "TeddyNote의 LangChain Open Tutorial에 약 7주간 기여한 회고이다. LlamaParse 튜토리얼을 검토하고 번역했고, 대화 메모리 관리 시스템과 CoT 기반 웹 검색 튜토리얼을 새로 만들었다. 문서 파싱, 메모리 정리, 비동기 검색과 LangGraph를 다루며 배운 점, 피어 리뷰와 규모 있는 오픈소스 협업에서 얻은 경험을 정리했다."
published: 2025-02-24
modified: 2026-12-26
---
유튜버 TeddyNote님이 LangChain 오픈소스 튜토리얼 기여자를 모집한다는 소식을 접했다. 최근 가장 관심 있던 RAG(Retrieval-Augmented Generation) 관련 프로젝트였고, 팬으로서뿐 아니라 관심 있는 주제에 직접 기여할 수 있는 기회라는 점이 매력적이었다. 규모 있는 오픈소스 프로젝트에 참여해 여러 사람과 협업하는 것이 처음이라 더욱 기대되었다.

기여 과정은 약 7주 동안 진행되었고, 전체 프로젝트에 2000개 이상의 커밋이 쌓였다. 첫 주에는 모든 기여자가 공통으로 기존 튜토리얼을 검토하고 번역했다. 이후에는 신규 튜토리얼 제작에 최대한 집중하며 내용 구성과 구현을 맡았다.

- GitBook: [The LangChain Open Tutorial for Everyone](https://langchain-opentutorial.gitbook.io/langchain-opentutorial)
- GitHub: [LangChain-OpenTutorial](https://github.com/LangChain-OpenTutorial/LangChain-OpenTutorial)

| 튜토리얼 | 작업 | 원문 |
|---|---|---|
| LlamaParse | 기존 튜토리얼 검토와 번역 | [GitBook](https://langchain-opentutorial.gitbook.io/langchain-opentutorial/06-documentloader/12-llamaparse), [GitHub](https://github.com/LangChain-OpenTutorial/LangChain-OpenTutorial/blob/main/06-DocumentLoader/12-LlamaParse.ipynb), [Colab](https://colab.research.google.com/github/LangChain-OpenTutorial/LangChain-OpenTutorial/blob/main/06-DocumentLoader/12-LlamaParse.ipynb) |
| Conversation Memory Management System | 신규 작성 | [GitBook](https://langchain-opentutorial.gitbook.io/langchain-opentutorial/19-cookbook/05-aimemorymanagementsystem/09-conversationmemorymanagementsystem), [GitHub](https://github.com/LangChain-OpenTutorial/LangChain-OpenTutorial/blob/main/19-Cookbook/05-AIMemoryManagementSystem/09-ConversationMemoryManagementSystem.ipynb), [Colab](https://colab.research.google.com/github/LangChain-OpenTutorial/LangChain-OpenTutorial/blob/main/19-Cookbook/05-AIMemoryManagementSystem/09-ConversationMemoryManagementSystem.ipynb) |
| CoT Based Smart Web Search | 신규 작성 | [GitHub](https://github.com/LangChain-OpenTutorial/LangChain-OpenTutorial/blob/main/19-Cookbook/07-Agent/15-CoT-basedSmartWebSearch.ipynb), [Colab](https://colab.research.google.com/github/LangChain-OpenTutorial/LangChain-OpenTutorial/blob/main/19-Cookbook/07-Agent/15-CoT-basedSmartWebSearch.ipynb) |

## LlamaParse 튜토리얼

가장 먼저 작성한 튜토리얼로, 새로운 내용을 만들기보다 기존 튜토리얼을 검토하고 번역하는 작업에 가까웠다. 나머지 신규 프로젝트에 비해 흥미는 떨어졌지만, 튜토리얼 작성법과 대규모 프로젝트의 워크플로우를 익히기에 좋은 실전 연습이었다고 생각한다.

LlamaIndex의 LlamaParse로 문서를 파싱하는 방법을 다뤘다. LlamaParse는 PDF, Word, PowerPoint, Excel 등을 지원하고, 자연어 명령으로 출력 형식을 바꾸거나 이미지와 표를 추출할 수 있다. 코드와 출력은 [[2025-01-12-llamaparse|LlamaParse 튜토리얼]]에 정리했다.

### 구현한 내용

- 기본 파싱: PDF를 LlamaParse로 불러와 LangChain 문서 객체로 변환했다. 문서 구조를 인식하므로 단순 텍스트 추출보다 정리된 결과가 나온다.
- 멀티모달 파싱: OpenAI GPT-4o 같은 모델로 이미지, 표, 그래프까지 해석했다. 텍스트 외에 시각적 요소까지 처리하는 점이 인상적이었다.
- 커스텀 지시: 자연어 명령으로 요약만 추출하거나 특정 섹션만 고르도록 출력 형식을 조정했다.
- 세부 설정: OCR 기반 이미지 텍스트 추출, JSON 출력 등 LlamaParse의 설정값을 바꿔 가며 실험했다.

### 배운 점과 개선할 점

기존 문서 처리는 텍스트만 추출하는 방식이 대부분이었다. LlamaParse는 문서 안의 위치, 컨텍스트, 의미까지 고려해 파싱하므로 LLM과 결합하면 문서 이해력이 훨씬 높아질 것이라고 실감했다.

PDF나 이미지 기반 문서에서 표, 다이어그램, 강조된 텍스트까지 분석할 수 있다는 점도 인상적이었다. 앞으로는 문서를 텍스트로 바꾸는 데 그치지 않고 시각적 요소까지 활용하는 방향으로 발전할 가능성이 크다고 본다.

복잡한 코드 없이 자연어 명령으로 원하는 데이터를 추출할 수 있어 편리했다. 다만 출력 형식이 복잡해지면 여전히 후처리가 필요하다.

## Conversation Memory Management System 튜토리얼

LangGraph로 AI 챗봇의 대화 메모리 관리 시스템을 만드는 과정을 다뤘다. 챗봇이 사용자의 맥락을 유지하며 더 자연스럽게 대화하는 것이 목표였고, 이를 위해 단기 메모리와 장기 메모리를 저장, 검색, 업데이트하는 시스템을 설계했다. 주어진 입력에 바로 응답만 하던 챗봇을 사용자 맞춤형 대화를 하도록 개선하는 실험이었다. 코드와 출력은 [[2025-02-01-conversation-memory|대화 메모리 관리 시스템]]에 정리했다.

### 구현한 내용

- `Configuration` 클래스: `user_id`와 모델 이름처럼 실행 시점에 필요한 값을 설정해 대화마다 다른 컨텍스트를 갖게 했다.
- `upsert_memory`: 사용자 데이터를 저장하거나 업데이트한다.
- `store_memory`: 모델이 요청한 도구 호출을 실행해 메모리를 갱신한다.
- `call_model`: 대화 맥락에 맞는 메모리를 찾아 LLM을 호출한다.
- StateGraph: `call_model`과 `store_memory`를 연결해 대화 중에 메모리가 자동으로 업데이트되게 했다.
- 체크포인터: 대화 상태를 저장해 필요하면 특정 상태로 되돌릴 수 있게 했다.

### 배운 점과 개선할 점

메모리 저장 방식이 정교해질수록 챗봇의 응답이 더 자연스럽고 사용자 친화적으로 바뀌었다. 사용자가 과거에 언급한 내용을 기억하고 대화를 이어가는 것이 사용자 경험에서 매우 중요한 요소라는 점을 다시 체감했다.

장기 메모리를 무작정 쌓으면 불필요한 데이터가 많아져 검색 성능이 떨어지고 비용이 늘어날 수 있다. 메모리를 정리하거나 우선순위를 두고 저장하는 방법을 더 고민해야 한다.

StateGraph로 대화 상태를 관리하는 방식은 기존 방식보다 훨씬 유연하고 직관적이어서 기대 이상이었다. 앞으로 챗봇 외의 워크플로우 자동화에도 적용할 수 있을 것 같다.

## CoT Based Smart Web Search 튜토리얼

Chain-of-Thought(CoT) 기반 웹 검색 시스템을 다뤘다. Plan-and-Execute 방식의 QA 시스템을 설계해 복잡한 질문을 여러 단계로 나누고, 검색 → 추출 → 추론 → 응답 생성 순서로 처리하게 했다. 코드와 출력은 [[2025-02-12-cot-web-search|CoT 기반 스마트 웹 검색]]에 정리했다.

### 구현한 내용

- 쿼리 확장: 복잡한 질의를 여러 개의 검색 쿼리로 바꿔 더 넓은 범위의 정보를 수집했다.
- 노드 분리: 검색, 추론, 응답 생성을 각각의 노드로 나누고 필요 없는 단계는 건너뛰게 했다.
- 비동기 실행: 웹 검색과 데이터 추출을 동시에 수행해 처리 속도를 높였다.
- 라우팅: 남은 단계에 따라 LangGraph가 다음 노드를 정하게 했다.
- 데이터 모델: `Pydantic`으로 검색 결과와 응답의 형식을 일정하게 유지했다.

### 배운 점과 개선할 점

기존에는 웹 검색을 단순한 정보 조회 정도로 생각했지만, CoT를 적용하면서 검색도 계획(Plan)과 실행(Execute)으로 나눠 처리할 수 있다는 점이 재미있었다. 질문을 분석하고 검색 전략을 구성하는 과정이 상당히 중요하다는 것을 다시 깨달았다. 최근 CoT 모델이 많은 이슈가 되었는데, 개인적으로는 CoT로 학습된 모델보다 기본 모델에 CoT 방식을 적용해 생각하는 방식을 직접 제어하는 편이 성능이 더 좋은 것 같다.

여러 검색 쿼리를 동시에 실행해 속도를 크게 높일 수 있었다. 다만 결과를 종합하고 요약할 때 노이즈를 걸러내는 로직이 추가로 필요했다. 검색 결과가 많아질수록 불필요한 정보를 제거하고 핵심을 추출하는 전략이 더 중요해진다고 느꼈다.

LangGraph로 검색부터 응답 생성까지의 흐름을 자동화한 것도 기대 이상으로 유용했다. 특정 단계를 건너뛰거나 필요하면 검색을 반복하도록 유연하게 구성할 수 있어, 더 복잡한 검색 시스템을 설계할 때도 적용해 볼 가치가 충분하다고 생각했다.

## 후기

이 프로젝트에서 LangChain과 RAG를 기술적으로 이해했을 뿐 아니라, 매주 진행된 피어 리뷰 세션에서 다른 기여자들의 코드를 검토하고 피드백을 주고받으며 여러 접근 방식과 새로운 아이디어를 접할 수 있었다. 덕분에 LangChain을 활용한 워크플로우 설계를 한층 깊이 이해했고, 실무에 적용할 수 있는 인사이트도 많이 얻었다.

무엇보다 규모 있는 오픈소스 프로젝트에서 협업하는 과정 자체가 큰 배움이었다. 코드 작성 외에 리뷰, 개선, 문서화, 협업 도구 활용까지 고려해야 했기 때문에 프로젝트 운영 방식도 경험할 수 있었다. 기대했던 것 이상으로 많은 것을 배웠고, 앞으로도 오픈소스 기여를 계속할 동기를 얻었다.
