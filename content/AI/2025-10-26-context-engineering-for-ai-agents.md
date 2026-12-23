---
title: "Context Engineering for AI Agents: With LangChain and Manus"
date: 2025-10-26
tags:
  - AI
  - agent
  - llm
  - context-engineering
  - Manus
  - langchain
draft: false
enableToc: true
description: LangChain과 Manus 웨비나를 바탕으로 AI 에이전트의 컨텍스트를 관리하는 방법을 정리한다. 오프로딩, 압축과 요약, 검색, 격리, 캐싱의 선택 기준과 Manus의 3계층 도구 구조를 다룬다.
summary: "도구 호출이 이어질수록 에이전트의 컨텍스트가 쌓여 비용이 늘고 성능이 떨어진다. LangChain과 Manus의 웨비나에서 소개한 오프로딩, 축소, 검색, 격리, 캐싱을 적용 순서와 비용 관점에서 정리했다. MCP 도구를 함수 목록에 모두 넣지 않고 샌드박스 CLI로 옮기는 Manus의 계층형 액션 공간도 함께 살펴본다."
published: 2025-10-26
modified: 2026-12-23
---
AI 에이전트는 도구를 호출할 때마다 결과를 컨텍스트에 쌓는다. 작업이 길어질수록 비용이 늘고 모델 성능이 떨어지므로, 다음 추론에 필요한 정보만 남기는 컨텍스트 엔지니어링이 필요하다. LangChain과 Manus의 웨비나에서 소개한 방법은 큰 결과를 파일로 옮기고, 되돌릴 수 있는 압축을 먼저 적용하고, 도구 목록을 고정해 KV 캐시를 유지하는 것이다.

## 도구 호출과 함께 늘어나는 컨텍스트

```
사용자 질의 → LLM 추론 → 도구 호출 → 결과 반환 → 컨텍스트 추가 → 다음 추론
```

질문 하나에 문서를 검색해 한 번 답하는 [[LLM Chain Chatbot + RAG|일반적인 챗봇]]과 달리 에이전트는 이 과정을 반복한다. [Manus의 일반적인 작업은 평균 약 50회의 도구 호출](https://manus.im/blog/Context-Engineering-for-AI-Agents-Lessons-from-Building-Manus)이 필요하고, Anthropic은 프로덕션 에이전트가 수백 턴에 걸친 대화를 처리한다고 밝혔다.

컨텍스트가 길어질수록 출력이 불안정해지는 현상을 context rot이라고 부른다. [Chroma의 연구](https://www.trychroma.com/research/context-rot)는 18개 모델에서 입력이 길어질수록 성능을 신뢰하기 어려워지는 경향을 확인했다. Manus는 100만 토큰을 지원하는 모델에서도 128K~200K 토큰을 성능 저하가 시작되기 전의 기준(pre-rot threshold)으로 삼는다. 이 값은 Manus의 운영 기준이며 모든 모델에 적용되는 임계값은 아니다.

> 다음 단계를 위해 필요한 정확한 정보로 컨텍스트 윈도우를 채우는 섬세한 기술이자 과학

### 프롬프트 엔지니어링과의 차이

프롬프트 엔지니어링은 한 번의 호출에서 지시와 예시를 어떻게 쓸지 다룬다. 컨텍스트 엔지니어링은 여러 턴에 걸쳐 남길 정보와 버릴 정보를 정한다. 프롬프트도 컨텍스트의 일부이므로 두 작업은 함께 필요하다.

"프로젝트의 모든 테스트 케이스를 실행하고 실패한 것을 고쳐라"라는 같은 프롬프트도 전략에 따라 컨텍스트가 달라진다. 아래 토큰 수는 차이를 보이기 위한 예시이며 측정값이 아니다.

| 전략 | 50번째 도구 호출 시점의 컨텍스트 | 결과 |
|------|---------------------------|------|
| 전략 없음 | 모든 도구 호출과 결과 (200K+) | context rot 위험 |
| 오프로드 | 테스트 결과의 파일 경로 (80K) | 필요할 때 다시 읽음 |
| 압축과 요약 | 최근 호출 20개와 요약 (50K) | 일부 정보 손실 |
| 격리 | 하위 에이전트가 보낸 요약 (30K) | 병렬 처리 가능 |

Anthropic은 자체 에이전트 검색 평가에서 오래된 도구 결과를 지우는 context editing만으로 29%, 메모리 도구까지 함께 써서 39% 성능이 올랐다고 [보고했다](https://claude.com/blog/context-management). 100턴 웹 검색 평가에서는 토큰 사용량이 84% 줄었다.

## 파인튜닝보다 컨텍스트 엔지니어링을 택한 이유

Manus의 Peak는 10년 이상 NLP 분야에서 일하며 언어 모델을 직접 훈련했지만 Manus에서는 컨텍스트 엔지니어링을 선택했다. 이 부분에 특히 공감했다.

![파인튜닝의 유혹과 모델 반복이 제품 반복을 제한하는 문제를 설명한 슬라이드](https://i.imgur.com/2Iubp55.png)

첫째 이유는 제품 개선 속도다. 과거 스타트업에서는 훈련과 평가를 한 번 도는 데 1-2주가 걸렸고, PMF를 찾기도 전에 벤치마크 개선에 매달렸다. 컨텍스트를 바꾸면 결과를 바로 확인할 수 있다.

둘째 이유는 빠르게 바뀌는 생태계다. MCP(Model Context Protocol)가 나오면서 Manus의 액션 공간은 작고 고정된 형태에서 계속 확장되는 형태로 바뀌었다. 이렇게 범위가 열린 문제를 파인튜닝으로 최적화하기는 매우 어렵다.

> [!quote] Peak의 조언
>
> "일반화를 보장하는 후처리 훈련에 막대한 노력을 쏟는다면, 결국 스스로 LM 기업이 되려는 것과 마찬가지다. 이는 LLM 기업이 이미 구축한 계층을 다시 구축하는 중복된 노력이다."

## 컨텍스트를 관리하는 기법

LangChain의 Lance는 여러 프로덕션 에이전트에서 쓰는 방법을 오프로딩, 축소, 검색, 격리, 캐싱으로 정리했다.

![에이전트별로 오프로딩, 축소, 검색, 격리, 캐싱의 사용 여부를 비교한 슬라이드. Manus는 정보 손실을 이유로 축소를, Cognition은 조정 문제를 이유로 격리를 권하지 않는다](https://i.imgur.com/neKAIu1.png)

표에서 보듯 모든 팀이 같은 방법을 권하지는 않는다. 기법마다 잃는 것이 다르다.

| 기법 | 먼저 쓸 상황 | 비용과 위험 |
|---|---|---|
| 오프로딩 | 검색 결과나 로그처럼 큰 도구 출력 | 필요할 때 다시 읽는 호출 |
| 축소 | 컨텍스트가 기준 길이에 가까워질 때 | 요약하면 정보 손실 |
| 검색 | 저장한 정보나 코드베이스에서 일부만 필요할 때 | 검색 누락, 인덱스 관리 |
| 격리 | 중간 과정 없이 결과만 필요한 하위 작업 | 에이전트 사이의 정보 불일치 |
| 캐싱 | 같은 앞부분을 반복해서 보낼 때 | 앞부분이 바뀌면 다시 계산 |

### 오프로딩: 큰 결과를 파일로 이동

큰 결과는 메시지 히스토리 밖에 저장하고 경로만 남긴다. 파일 외에 [[2025-10-13-pgvector-PostgreSQL-Vector-Database-Extension|벡터 데이터베이스]]도 저장소로 쓸 수 있다.

```python
# 도구 출력을 파일 시스템에 저장
def search_web(query: str) -> str:
    result = web_search_api(query)  # 토큰이 많은 결과

    # 파일로 저장
    file_path = f"/tmp/search_results/{query_hash}.txt"
    save_to_file(file_path, result)

    # 에이전트에는 최소 정보만 반환
    return f"검색 결과가 {file_path}에 저장되었습니다. 필요시 파일을 읽어주세요."
```

Manus, LangChain Deep Agents, Open Deep Research, Claude Code가 이 방법을 쓴다.

### 축소: 압축을 먼저, 요약은 나중에

Manus는 되돌릴 수 있는 압축(compaction)과 되돌릴 수 없는 요약(summarization)을 구분한다.

압축은 외부에서 다시 얻을 수 있는 정보만 지운다. 파일에 쓴 본문은 지우고 경로를 남기면, 나중에 필요할 때 파일을 다시 읽을 수 있다. 과거의 어떤 행동이 다시 필요할지 미리 알기 어렵기 때문에 이 성질이 중요하다.

![긴 도구 호출과 결과에서 파일 경로와 URL만 남기는 압축 예시](https://i.imgur.com/P8J6mUy.png)

```python
# 전체 형식
tool_call = {
    "function": "file_write",
    "arguments": {
        "path": "/home/ubuntu/foo.txt",
        "content": "Lorem ipsum dolor sit amet..."  # 매우 긴 내용
    }
}

# 압축 형식 (파일 시스템에서 재구성 가능)
compact_tool_call = {
    "function": "file_write",
    "arguments": {
        "path": "/home/ubuntu/foo.txt"
        # content 제거 - 필요시 파일을 다시 읽으면 됨
    }
}
```

압축으로 줄일 수 있는 양에는 한계가 있어 결국 요약이 필요하다. 자유 형식으로 요약하면 중요한 정보가 빠질 수 있으므로, 채워야 할 필드를 정한 스키마를 쓴다.

![도구 호출 기록을 파일로 저장하고 짧은 요약으로 바꾸는 예시](https://i.imgur.com/HFmwP0V.png)

```python
# ❌ 자유 형식 요약 (정보 손실 위험)
summary = "위 작업들을 요약하면..."

# ✅ 구조화된 스키마 (안정적)
summary = {
    "modified_files": ["foo.txt", "bar.py"],
    "user_goal": "사용자 인증 기능 구현",
    "current_status": "로그인 API 완료, 회원가입 진행 중",
    "next_steps": ["비밀번호 암호화", "JWT 토큰 발급"]
}
```

적용 순서는 다음과 같다.

1. 128K-200K 토큰 범위에서 pre-rot threshold를 정한다.
2. 기준에 도달하면 오래된 도구 호출 50%를 압축하고 최신 호출은 그대로 둔다.
3. 압축을 반복해도 확보되는 공간이 작아지면 요약한다.
4. 요약할 때도 마지막 도구 호출 몇 개는 전체를 남겨 모델이 작업 방식을 이어 가게 한다.

![100만 토큰 한도보다 앞선 128K에서 200K 사이에 pre-rot threshold를 둔 그림](https://i.imgur.com/FMtMGtN.png)

![압축을 반복할수록 줄어드는 폭이 작아지고, 이후 요약으로 컨텍스트 길이를 크게 줄이는 그래프](https://i.imgur.com/lSZfq4O.png)

### 검색: 인덱스 또는 grep

Cursor는 벡터 인덱스로 의미가 비슷한 내용을 찾고, Claude Code는 `glob`과 `grep`으로 파일을 직접 찾는다. Manus는 세션마다 새 샌드박스를 시작해 인덱스를 만들 시간이 없으므로 `grep`/`glob`을 쓴다. 같은 자료를 오래 반복해서 검색한다면 인덱스를 만드는 비용을 회수할 수 있다.

파일은 줄 단위로 읽기 쉬운 형식으로 저장하는 편이 좋다. `grep`으로 찾은 뒤 필요한 줄만 읽을 수 있기 때문이다. Peak는 일부 모델이 마크다운을 자주 접하면 글머리 기호를 지나치게 많이 쓴다는 점도 언급했다.

### 격리: 결과만 받거나 컨텍스트 전체를 공유

다중 에이전트에서는 에이전트 사이의 정보 동기화가 가장 어렵다. Peak는 Go의 동시성 원칙을 빌려 두 방식을 설명했다.

> "Do not communicate by sharing memory; instead, share memory by communicating."
>
> [Share Memory By Communicating](https://go.dev/blog/codelab-share)

| | 지시와 결과만 전달 | 컨텍스트 전체 공유 |
|---|---|---|
| 하위 에이전트의 입력 | 지시문과 독립된 컨텍스트 | 메인의 전체 기록과 다른 시스템 프롬프트 |
| 맞는 작업 | 코드 위치 찾기처럼 짧고 명확한 작업 | 심층 연구처럼 앞선 맥락이 필요한 작업 |
| 비용 | 필요한 정보를 지시문에 빠뜨릴 위험 | 입력 토큰 증가, KV 캐시 재사용 불가 |
| 예 | Claude Code의 `task` 도구 | 기록을 복제한 하위 에이전트 |

![메인 에이전트가 지시만 전달하고 하위 에이전트의 결과를 받는 구조](https://i.imgur.com/3rDhbRN.png)

![메인 에이전트의 컨텍스트를 하위 에이전트에 복제하는 구조](https://i.imgur.com/sG4y0T3.png)

Manus는 Designer, Programmer, Manager처럼 사람의 직무를 따라 에이전트를 나누지 않는다. 직무 분리는 사람이 다룰 수 있는 컨텍스트의 한계에서 생겼다고 보기 때문이다. 대신 범용 실행기와 계획, 지식 관리, 데이터 API 등록을 맡는 소수의 에이전트를 둔다.

여러 하위 에이전트를 병렬로 돌리는 Wide Research(내부명 Agentic Map-Reduce)에서는 파일 시스템을 공유하고 경로를 전달한다. 메인 에이전트가 출력 스키마를 먼저 정하고, 하위 에이전트는 제약 디코딩이 적용된 `submit_result` 도구로 결과를 제출한다. 그래서 여러 결과를 스프레드시트처럼 일정한 구조로 모을 수 있다.

### 캐싱: 앞부분을 바꾸지 않는 구성

에이전트는 매번 긴 기록을 다시 보내고 짧은 도구 호출을 출력한다. [Manus 블로그](https://manus.im/blog/Context-Engineering-for-AI-Agents-Lessons-from-Building-Manus)에 따르면 입력과 출력의 토큰 비율이 평균 약 100:1이다. 글이 쓰인 시점에 Claude Sonnet의 입력 가격은 100만 토큰당 캐시 적용 시 0.30달러, 미적용 시 3달러로 10배 차이가 났다. 프롬프트 앞부분을 고정하고 기록은 뒤에 추가하기만 해야 캐시를 재사용할 수 있다.

Manus가 오픈소스 모델 대신 frontier 모델을 쓰는 이유 중 하나도 캐시다.

> 분산 KV 캐시는 오픈소스 솔루션으로 구현하기 매우 어렵다. 선두 LM 제공업체는 이에 대한 견고한 인프라를 가지고 있어, Manus 규모에서는 오히려 더 저렴할 때도 있다.

### 기법 사이의 관계

![오프로딩, 검색, 격리, 축소, 캐시의 관계를 정리한 슬라이드](https://i.imgur.com/ZNtAvtO.png)

오프로딩한 정보를 다시 검색할 수 있어야 안심하고 축소할 수 있다. 검색을 믿을 수 있으면 하위 에이전트에 전체 기록을 넘기지 않아도 되고, 격리를 잘하면 메인 컨텍스트를 축소하는 횟수도 줄어든다. 반면 축소와 격리를 늘리면 캐시 재사용률과 출력 품질이 떨어질 수 있다.

## 도구 정의를 줄이는 계층형 액션 공간

웨비나에서 가장 인상 깊었던 부분은 도구 정의도 컨텍스트를 차지한다는 점이었다. MCP 서버를 여러 개 연결하면 도구가 수십 개로 늘고, 모델은 비슷한 도구를 혼동하거나 없는 도구를 호출한다.

![도구가 너무 많으면 혼란과 잘못된 호출이 생긴다고 설명한 슬라이드](https://i.imgur.com/cqE9Cvf.jpeg)

나도 도구를 모두 LangChain 도구로 만들었다가 20개를 넘어가자 모델이 혼란스러워하는 문제를 겪었다.

### 도구 설명 RAG의 문제

질의와 관련된 도구만 골라 넣는 방법이 흔히 쓰이지만, 실행 중에 도구 목록이 바뀌면 두 문제가 생긴다.

```mermaid
sequenceDiagram
    participant R as 도구 검색
    participant C as 컨텍스트
    participant M as 모델
    R->>C: GitHub 도구 추가
    M->>C: github_create_issue 호출 기록
    R->>C: GitHub 도구 제거
    Note over C: 앞부분 변경으로 KV 캐시 무효화
    C->>M: 과거 호출 기록은 그대로 전달
    M->>C: 제거된 도구 재호출, 오류
```

도구 정의는 컨텍스트 앞쪽에 있어 바뀔 때마다 뒤의 KV 캐시를 다시 계산해야 한다. 또 제거된 도구의 호출 기록이 남아 있으면 모델이 그 도구를 다시 쓰려고 한다. Manus 블로그는 도구를 빼는 대신 정의를 그대로 두고, 지금 쓸 수 없는 도구의 토큰을 logit masking으로 막는 방법을 소개한다.

### Manus의 도구 3계층

Manus는 함수로 노출하는 도구를 적게 유지하고, 나머지는 셸과 파일로 실행한다.

![함수 호출, 샌드박스 유틸리티, 패키지와 API로 나눈 계층형 액션 공간 슬라이드](https://i.imgur.com/93DQZ44.png)

| 계층 | 담당 | 장점 | 한계 |
|---|---|---|---|
| Level 1: 함수 호출 | 파일 읽기/쓰기, 셸, 브라우저, 검색 등 고정된 함수 10-20개 | 스키마 보장, 명확한 경계 | 목록이 바뀌면 캐시 무효화 |
| Level 2: 샌드박스 유틸리티 | MCP CLI, 다이어그램 렌더링, 음성 인식 | 함수 목록을 바꾸지 않고 확장, 큰 출력은 파일로 저장 | CLI 사용법을 조회하는 호출 추가 |
| Level 3: 패키지와 API | Python 스크립트로 데이터 처리, API 연쇄 호출 | 많은 데이터를 런타임 메모리에서 처리 | 코드에는 스키마 보장 적용이 어려움 |

모델은 어느 계층이든 Level 1의 함수를 거쳐 호출한다.

![shell과 file 함수로 CLI와 Python 스크립트를 실행하는 구조](https://i.imgur.com/fp2onh1.png)

```python
# 모델이 보는 인터페이스는 동일
shell(command="manus-mcp-cli list")  # Level 2
file_write(path="script.py", content="...")  # Level 1
shell(command="python script.py")  # Level 3 실행
```

Level 1의 함수 목록은 바뀌지 않는다.

![Level 1 함수 호출의 장점과 한계를 설명한 슬라이드](https://i.imgur.com/X3aeOSS.png)

Level 2는 VM 샌드박스에 설치된 CLI다. MCP 도구를 여기에 두면 도구가 늘어도 모델이 보는 함수 목록은 그대로다. 모델은 `--help`로 필요한 사용법만 조회하고, 출력은 파일로 저장해 `grep`이나 `cat`으로 읽는다.

![VM 샌드박스에서 CLI를 호출하는 Level 2 설명 슬라이드](https://i.imgur.com/ACpkjmJ.png)

```bash
# MCP를 CLI로 호출
$ manus-mcp-cli list-tools

# 다이어그램 렌더링
$ manus-render-diagram --input workflow.mmd --output diagram.png

# 음성 인식
$ manus-speech-to-text --audio recording.mp3
```

Level 3은 데이터가 많거나 여러 API를 이어 호출할 때 쓴다. 1년치 주가를 분석한다면 원본은 Python 메모리에서 처리하고 요약값만 컨텍스트에 돌려준다.

![Python 스크립트로 API를 호출하는 Level 3 설명 슬라이드](https://i.imgur.com/KK2pWe9.png)

```python
# 주식 분석 예시
def analyze_stock(symbol: str, period: str = "1y"):
    # 1년치 데이터 가져오기 (수천 개 데이터 포인트)
    data = finance_api.get_historical(symbol, period)

    # Python 런타임 메모리에서 계산
    analysis = {
        'mean': data.mean(),
        'volatility': data.std(),
        'trend': calculate_trend(data)
    }

    # 요약만 반환 (전체 데이터 X)
    return analysis
```

이 구조에는 셸과 파일 시스템을 갖춘 격리된 샌드박스가 필요하다. 셸 실행 권한이 넓어지는 만큼 네트워크와 자격증명도 제한해야 한다. 도구가 몇 개뿐이고 자주 바뀌지 않는다면 함수 호출만 쓰는 편이 단순하다.

## 구조를 단순하게 유지하는 방법

![컨텍스트 과잉 엔지니어링을 피하라는 마지막 슬라이드](https://i.imgur.com/RfghUNU.png)

Peak의 마지막 조언이 가장 인상 깊었다.

> [!quote] Build less, understand more
>
> "Manus 출시 이후 지난 6-7개월 동안 가장 큰 발전은 더 정교한 컨텍스트 관리 계층이나 영리한 검색 해킹에서 온 것이 아니다. 아키텍처를 단순화하고 불필요한 트릭을 제거하며 모델을 조금 더 신뢰하는 것에서 비롯되었다."

Manus는 3월 출시 이후 10월까지 아키텍처를 다섯 번 리팩토링했다. 모델은 성능뿐 아니라 행동도 바뀌기 때문이다. 1-2개월마다 구조를 다시 검토하고, 아키텍처를 고정한 채 약한 모델과 강한 모델을 바꿔 시험한다. 강한 모델로 바꿨을 때 성능이 크게 오르면 앞으로 나올 모델의 개선도 활용할 수 있는 구조로 본다.

평가는 세 방법을 함께 쓴다.

1. 사용자 피드백: 세션마다 1-5점 별점을 받고 평균 점수를 가장 중요하게 본다.
2. 내부 자동화 테스트: 정답이 명확한 자체 데이터셋을 쓴다. 추론보다 실행 능력을 재고, 샌드박스로 환경을 초기화한다.
3. 사람 평가: 웹사이트 디자인과 데이터 시각화처럼 주관적인 결과는 인턴이 평가한다.

GAIA 같은 공개 벤치마크에서 점수가 높은 모델을 사용자가 좋아하지 않은 경험이 있어, 정적 벤치마크보다 실제 사용자 평가를 우선한다.

## 내가 적용할 것들

- [ ] 도구 결과는 파일 경로만 남기는 압축을 먼저 구현하고, 요약에는 정해진 스키마를 쓴다.
- [ ] 직접 노출하는 도구를 30개 이하로 유지하고 나머지는 셸 명령이나 스크립트로 옮긴다.
- [ ] 다중 에이전트는 직무 대신 기능을 기준으로 나누고, 에이전트를 도구처럼 호출하는 패턴을 쓴다.
- [ ] 1-2개월마다 모델을 바꿔 시험하고 필요 없는 계층을 제거한다.
- [ ] 벤치마크 점수보다 실제 사용자 만족도를 우선한다.

현재 진행 중인 프로젝트와 앞으로의 에이전트 설계에 이 항목을 적용하려고 한다.

## 참고자료

- [Manus 블로그: Context Engineering for AI Agents](https://manus.im/blog/Context-Engineering-for-AI-Agents-Lessons-from-Building-Manus)
- [LangChain × Manus Webinar (YouTube)](https://youtu.be/6_BcCthVvb8?si=XYBVPnXM9IZH8dRd)
- [Go Concurrency Patterns](https://go.dev/blog/codelab-share)
- [Context Rot (Chroma)](https://www.trychroma.com/research/context-rot)
- [Managing context on the Claude Developer Platform](https://claude.com/blog/context-management)
