---
title: "misen: 재사용 가능한 AI 워크플로우 블록 라이브러리"
date: 2026-04-04
tags:
  - python
  - AI
  - Pipeline
  - workflow
  - open-source
draft: false
enableToc: true
description: AI 파이프라인의 반복 작업을 dict를 받아 dict를 돌려주는 블록으로 정의하고 조합하는 Python 라이브러리 misen의 설계와 Phase 1 구현을 정리한다.
summary: "misen(mise en place)은 AI 워크플로우의 반복되는 작업을 블록으로 정의하고 조합해 여러 프로젝트에서 재사용하는 Python 라이브러리다. 모든 작업은 `Block(dict → dict)` 인터페이스를 따르고, 블록을 조합한 결과도 블록이 된다. 특정 플랫폼에 의존하지 않아 LangGraph 노드나 FastAPI endpoint 안에서도 호출할 수 있다."
published: 2026-04-04
modified: 2026-12-25
---
misen은 AI 파이프라인에서 반복되는 작업을 블록으로 정의하고 조합하는 Python 라이브러리다. 모든 블록은 `dict`를 받아 `dict`를 돌려주고, 블록을 조합한 결과도 블록이다. 그래서 한 번 만든 파이프라인을 다른 파이프라인의 부품으로 쓰고, 플랫폼이 달라도 같은 코드를 호출할 수 있다. 이름은 요리 전에 재료를 준비해 두는 mise en place에서 따왔다.

이 글은 2026년 4월 4일 Phase 1 시점의 설계를 기록한다. 이틀 뒤 연산자가 늘고 계획도 일부 바뀌었는데, 달라진 내용은 [끝부분](#이후-바뀐-점)에 정리했다.

> [!warning] PyPI의 misen은 다른 패키지
> 2026년 12월 기준 [PyPI의 `misen`](https://pypi.org/project/misen/)은 연구 실험용 워크플로우 프레임워크로, 이 글의 프로젝트와 관계가 없다. `pip install misen`을 실행하면 그 패키지가 설치되므로 아래처럼 GitHub 저장소에서 설치해야 한다.

## 만든 이유

AI 에이전트 시스템을 여러 프로젝트에서 개발하다 보면 같은 작업이 반복된다.

```
프로젝트 A:  HWP 파싱 → 청킹(semantic) → 임베딩(KURE-v1) → Qdrant 저장
프로젝트 B:  PDF 파싱 → 청킹(semantic) → 임베딩(KURE-v1) → Qdrant 저장
프로젝트 C:  문서 파싱 → 요구사항 추출 → 분석
```

청킹, 임베딩, 벡터 저장은 거의 같은 로직인데 프로젝트마다 따로 구현한다. 한쪽에서 개선해도 다른 쪽에 반영되지 않는다. 기존 방식으로는 풀기 어려운 문제도 세 가지 있었다.

1. 플랫폼에 묶인다. LangGraph의 노드로 만든 파이프라인을 n8n, MCP, FastAPI에서 쓰려면 다시 짜야 한다.
2. 고정된 순서와 LLM의 선택을 섞기 어렵다. 파싱, 청킹, 임베딩처럼 반드시 순서대로 할 일과, 문서 유형에 따라 LLM이 분석 방법을 고르는 일을 한 파이프라인에 자연스럽게 담고 싶었다.
3. 재사용 단위가 불명확하다. Tool(원자적 함수)과 Skill(프롬프트 확장)을 조합해 더 큰 단위를 만들고, 그것을 다시 다른 곳의 재료로 쓰는 체계가 없었다.

## 블록: dict를 받아 dict를 돌려준다

Unix pipe가 `text → text`라는 단일 인터페이스로 프로그램을 잇는 것처럼, misen은 `dict → dict`로 통일한다. `@tool` 데코레이터를 붙이면 함수가 블록이 된다.

```python
from misen import tool

# 함수를 블록으로
@tool
def parse_document(input: dict) -> dict:
    text = read_file(input["file_path"])
    return {"text": text, "metadata": extract_metadata(text)}

# async도 가능
@tool
async def embed(input: dict) -> dict:
    vectors = await embedding_api(input["chunks"])
    return {"vectors": vectors}
```

Tool, Skill, Pipeline이 모두 같은 인터페이스를 가지므로 어떤 블록이든 조합할 수 있고, 조합 결과도 다시 다른 조합의 재료가 된다.

## 조합: 순차와 병렬

`sequential`과 `parallel`로 블록을 조합한다. 순차 실행은 `|`, 병렬 실행은 `&`로도 쓸 수 있다.

```python
from misen import sequential, parallel

# 순차 실행. parse_document | chunk | embed | save_to_db 와 같다
ingest = sequential(parse_document, chunk, embed, save_to_db)

# 병렬 실행
analysis = parallel(extract_keywords, generate_summary)

# 파이프라인도 블록이므로 다른 파이프라인에 넣을 수 있다
pipeline = sequential(ingest, analysis)
```

```mermaid
flowchart TB
    subgraph I[ingest]
        A[parse_document] --> B[chunk] --> C[embed] --> D[save_to_db]
    end
    D --> K[extract_keywords]
    D --> S[generate_summary]
    K --> M[결과 dict 병합]
    S --> M
```

### Sequential은 결과를 누적한다

Sequential은 각 블록의 output을 input에 merge하면서 다음 블록으로 넘긴다. 뒤에 오는 블록은 앞선 모든 블록의 결과에 접근할 수 있다.

```python
# parse가 {"text": "..."} 출력
# chunk가 input["text"]를 읽어 {"chunks": [...]} 출력
# embed가 input["chunks"]를 읽어 {"vectors": [...]} 출력
pipeline = sequential(parse, chunk, embed)
```

LangGraph처럼 공유 State 스키마를 두는 대신 블록마다 독립된 입출력을 갖게 했다. 블록이 특정 State의 키에 종속되면 다른 곳에서 재사용하기 어렵기 때문이다.

다만 블록 사이의 연결은 여전히 키 이름에 의존한다. `chunk`는 앞 블록이 `text` 키를 내놓아야 동작하고, 키가 다르면 이름을 바꿔 주는 블록이 필요하다. 누적된 dict에서 같은 키를 다시 쓰면 앞의 값은 덮어쓴다.

### Parallel의 충돌 전략

두 블록이 같은 키를 출력하면 `conflict` 값에 따라 처리한다.

```python
# "last" (기본) - 나중 블록이 이김
parallel(block_a, block_b)

# "first" - 먼저 블록이 이김
parallel(block_a, block_b, conflict="first")

# "error" - 에러 발생
parallel(block_a, block_b, conflict="error")
```

기본값인 `"last"`는 조용히 덮어쓰므로, 키가 겹치면 안 되는 조합에는 `"error"`를 쓰는 편이 안전하다.

### 설정과 입력의 구분

정적 설정은 `TextSplitter(chunk_size=1000)`처럼 생성자에 넘기고, 런타임 데이터는 `{"text": "..."}`처럼 `run()`에 넘긴다.

## 설치와 실행

```bash
pip install git+https://github.com/syshin0116/misen.git
```

```python
# async
result = await pipeline.run({"file_path": "document.hwp"})

# sync (편의 메서드)
result = pipeline.run_sync({"file_path": "document.hwp"})

# runner 모듈
from misen import run, run_sync
result = await run(pipeline, {"file_path": "document.hwp"})
```

텍스트 청킹과 변환기는 기본으로 제공한다.

```python
from misen.tools import TextSplitter, Transformer

# 텍스트 청킹
splitter = TextSplitter(chunk_size=1000, overlap=200)

# 변환기
upper = Transformer(str.upper, input_key="text")
counter = Transformer(len, input_key="chunks", output_key="chunk_count")

# 조합
pipeline = splitter | counter
result = pipeline.run_sync({"text": long_text})
# → {"chunks": [...], "chunk_count": 5}
```

## 플랫폼에 의존하지 않는 코어

코어는 Pure Python이고 외부 의존성이 없다. 플랫폼 연동은 LangGraph 노드, MCP tool, FastAPI endpoint, n8n의 HTTP 호출로 변환하는 어댑터가 맡도록 계획했다.

```
misen/
├── core/                    ← Pure Python, 외부 의존성 없음
│   ├── block.py             # Block ABC, @tool 데코레이터
│   ├── operators.py         # sequential, parallel
│   └── runner.py            # 실행 엔진 (async)
├── tools/                   ← 기본 제공 블록
│   ├── text_splitter.py
│   └── transformer.py
└── adapters/                ← 플랫폼 연동 (Phase 4)
```

### Python과 Rust를 나누는 기준

코어는 오케스트레이션 로직이라 CPU-bound가 아니므로 계속 Python으로 두고, Rust는 CPU-bound 데이터 처리에만 쓰기로 했다. 아래 표는 계획이다. Rust 버전을 만들기 전이므로 10x도 실측값은 아니다.

| 영역 | 언어 | 이유 |
|---|---|---|
| core (block, operators, runner) | Python | 오케스트레이션 로직, CPU-bound 아님 |
| adapters | Python | 플랫폼 연동, I/O 위주 |
| text_splitter, token_counter | Python → Rust | 대용량 배치 시 10x 성능. PyO3+maturin으로 배포 |
| parsehwp | Rust | 바이너리 포맷 파싱, 메모리 안전성 |

Rust 버전이 없으면 Python fallback으로 동작하게 한다.

```python
# Rust 연동 패턴
try:
    from parsehwp import parse      # Rust 버전
except ImportError:
    from ._fallback import parse    # Python fallback
```

## 테스트

```bash
# 프로젝트 클론 후
git clone https://github.com/syshin0116/misen.git
cd misen

# 가상환경 + 설치
uv venv .venv && source .venv/bin/activate
uv pip install -e ".[dev]"

# 테스트 실행
pytest tests/ -v
```

Phase 1 시점에 테스트 46개가 모두 통과했다. 다음 항목을 확인한다.

- Block ABC, FunctionBlock, @tool 데코레이터
- Sequential 체이닝 + 누적 dict
- Parallel 동시 실행 + 충돌 전략 3가지
- 연산자 문법 (`|`, `&`) + 자동 flatten
- 연산자 중첩 (Sequential 안에 Parallel 등)
- TextSplitter, Transformer 통합 파이프라인

## 로드맵과 이후 바뀐 점

### 2026년 4월 4일의 계획

| Phase | 내용 | 상태 |
|---|---|---|
| 1 | Block 프로토콜 + sequential/parallel + 기본 Tool | 완료 |
| 2 | guided/free 연산자, branch/loop/map, Registry | 예정 |
| 3 | YAML 파이프라인 정의, 입출력 매핑 | 예정 |
| 4 | LangGraph/MCP/FastAPI 어댑터 | 예정 |
| 5 | Rust Tool 통합, CLI, 로깅/추적 | 미래 |

### 이후 바뀐 점

2026년 12월 기준 [저장소](https://github.com/syshin0116/misen)의 마지막 변경은 4월 7일이다. Phase 2의 연산자는 4월 6일에 구현했고, LLM을 쓰는 연산자는 이름을 바꿨다.

| 연산자 | 동작 | 계획 당시 이름 |
|---|---|---|
| `branch(cond, A, B)` | 조건 분기 | `branch` |
| `loop(A, until=cond)` | 조건을 만족할 때까지 반복 | `loop` |
| `map_each(A, over_key=...)` | 리스트의 각 원소에 동시 적용 | `map` |
| `select(llm, prompt, [A, B])` | LLM이 선택지 중 하나를 고름 | `guided` |
| `agent(llm, prompt, tools)` | LLM이 도구를 골라 반복 실행 | `free` |

- Registry는 구현했다가 뺐다. 블록 관리는 사용하는 쪽의 책임으로 두었다.
- 플랫폼별 어댑터는 만들지 않았다. 블록은 일반 Python 호출로 실행되므로 LangGraph 노드나 FastAPI endpoint 안에서 직접 부른다. LangGraph 연동 예제는 [examples](https://github.com/syshin0116/misen/tree/main/examples)에 있다.
- Rust 관련 계획은 README에서 뺐다.
- 테스트는 README 기준 169개로 늘었다.

## 참고한 설계

| 출처 | 영향 |
|---|---|
| Unix pipe | `dict → dict` 단일 인터페이스, 작은 단위의 조합 |
| mise en place | 재료를 미리 준비하고 배치하는 원칙 |
| LangGraph subgraph | 그래프를 노드로 중첩하는 패턴 |
| DSPy | 모듈의 선언적 정의와 조합 |
| Claude Agent Skill | progressive disclosure, lazy 로딩 |
