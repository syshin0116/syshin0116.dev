---
title: "LLM Wiki와 ADR로 블로그를 누적 지식베이스로 키우기"
date: 2026-05-17
tags:
  - AI
  - llm
  - knowledge-base
  - PKM
  - LLM-Wiki
  - ADR
  - architecture-decision-records
  - Karpathy
  - markdown
  - agent-memory
  - obsidian
  - rag
  - second-brain
draft: false
enableToc: true
description: Karpathy의 LLM Wiki 패턴에 ADR(Architecture Decision Records)을 결합해 개인 블로그를 누적 지식베이스로 운영하는 설계. 두 레이어의 역할, 링크와 컨텍스트 규칙, 실패 모드와 검사 항목을 정리한다.
summary: "LLM Wiki는 원문을 미리 정리해 현재 상태를 설명하고, ADR은 결정의 이유를 고치지 않는 기록으로 남긴다. 개인 블로그(syshin0116.dev)에 두 레이어를 함께 두는 설계를 다룬다. 새 ADR을 쓸 때 최근 3~5개만 컨텍스트로 주는 근거, ADR과 위키의 링크 방향, 실패 모드별 검사 항목, 설계 뒤 실제로 달라진 점을 정리한다."
published: 2026-05-17
modified: 2026-12-23
---

블로그를 4년쯤 쓰면 글이 280개를 넘고, 그중 절반은 본인도 어디에 뭘 썼는지 모른다. RAG를 붙여도 글이 chunk 단위로 잘려 나오고, 같은 주제가 여러 글에 흩어져 있으면 검색에서 빠지는 조각이 생겨 답이 일반론에 머문다.

Karpathy가 2026년 봄에 올린 ["LLM Wiki"](https://gist.github.com/karpathy/442a6bf555914893e9891c11519de94f) gist는 LLM이 원문을 읽고 위키를 만들어 계속 갱신하는 방식을 제안한다. 위키는 현재 상태를 설명하기에는 좋지만 계속 고쳐 쓰기 때문에 결정의 이유가 사라지기 쉽다. 이 글은 결정을 고치지 않는 기록으로 남기는 ADR(Architecture Decision Records)을 위키 옆에 두고, 이 구성을 이 블로그(syshin0116.dev)에 적용하는 설계를 정리한다.

> [!note] 관련 글
> 위키를 쓰는 에이전트를 실제로 만들며 잰 시간과 품질은 [[2026-10-05-RAG-대신-위키|RAG 대신 위키]]에서 다룬다. 검색 방식의 비교는 [[블로그-검색-실험]]에, 개인 노트를 검색 중심으로 활용하는 접근은 [[second-brain-rag|Second Brain + RAG]]에 있다.

## LLM Wiki의 구조

Karpathy는 위키를 코드베이스에 비유한다.

> *"Obsidian이 IDE, LLM이 프로그래머, 위키가 코드베이스다."*

코드베이스를 계속 리팩터링하듯 LLM이 지식을 계속 정리한다는 뜻이다. 구조는 세 층으로 나뉜다.[^karpathy][^starmorph]

| 폴더 | 작성자 | 변경 규칙 |
|------|-----------|------------|
| `raw/` | 사람 (또는 외부 수집) | 고치지 않는 원천 자료 |
| `wiki/` | LLM (사람은 가끔 교정) | 계속 갱신하는 정리 페이지 |
| `AGENTS.md` / `CLAUDE.md` | 사람 | 스키마와 운영 규칙 |

운영 작업은 세 종류다.

- ingest: 새 raw 자료를 읽고 관련 위키 페이지를 만들거나 갱신
- query: 위키를 보고 답하고, 답하면서 얻은 내용을 다시 위키에 기록
- lint: broken link, orphan, 오래된 주장, 서로 모순되는 페이지를 주기적으로 점검

### RAG와 다른 점

RAG는 질문할 때마다 원문을 찾아 종합하고, LLM Wiki는 자료가 들어올 때 종합해 페이지로 남긴다.

| 기준 | RAG | LLM Wiki |
|------|-----|----------|
| 저장 형태 | 원문 chunk + embedding + vector DB | Markdown 파일 + wikilink + index |
| 적합한 자료 | 대규모, 자주 바뀌는 자료, 다중 소스, 세밀한 권한 제어 | 사람이 관리할 수 있는 작은 코퍼스 |
| 검토 방법 | 검색 결과와 답변을 질문마다 확인 | 페이지를 읽고 git diff로 리뷰 |
| 실패 모드 | chunking 손실, 검색 누락 | 오래된 페이지, 잘못된 LLM 편집, index 부실 |

두 방식은 함께 쓸 수 있다. [Atlan](https://atlan.com/know/llm-wiki-vs-rag-knowledge-base/)과 [MindStudio](https://www.mindstudio.ai/blog/karpathy-llm-wiki-pattern-knowledge-base-without-rag)의 해석을 빌리면 LLM Wiki는 수만~수십만 토큰 규모의 한정된 코퍼스를 미리 종합하는 방식이다. 개인 노트, 회사 위키, 컨설팅 프로젝트에는 단순하고 투명하지만, 수백만 문서를 다루거나 변경이 잦고 권한을 세밀하게 나눠야 하는 엔터프라이즈 지식에는 RAG와 데이터 카탈로그가 필요하다.

### 규모에 따른 운영 방식

Karpathy의 gist는 원천 자료 약 100개, 페이지 수백 개까지 index 파일만으로 잘 동작했고 위키가 더 커지면 검색을 붙이라고 설명한다. 이 블로그에서는 다음 구간을 기준으로 삼는다.

| 페이지 수 | 운영 방식 |
|-----------|-----------|
| ~50 | LLM이 `index.md`만 보고 답 가능 |
| ~500 | index와 관련 페이지를 골라 읽기. index 요약의 품질이 중요 |
| 1000~ | RAG로 페이지를 검색하고, 위키는 RAG가 읽는 정제 인덱스로 사용 |

이 글을 쓰는 시점에 이 블로그의 위키는 24 페이지라 첫 구간에 있다. 검색을 붙이기보다 페이지 품질에 집중할 규모다.

## ADR로 결정의 이유 남기기

위키 페이지는 최신 내용으로 바뀌므로 "X는 지금 어떤 상태인지"에는 답하지만 "왜 X로 결정했는지"는 git diff를 뒤져야 알 수 있다. ADR은 이 부분을 맡는다. Michael Nygard가 2011년에 제안한 규약이다.[^nygard]

- 결정 하나에 파일 하나를 쓰고 번호를 매긴다(ADR-0001, ADR-0002, ...). [[zettelkasten]]의 ID 기반 노트와 비슷한 방식이다.
- 승인한 뒤에는 결정 내용을 고치지 않는다.
- 결정이 뒤집히면 새 ADR을 추가하고, 이전 ADR에는 `superseded-by`로 대체 사실만 표시한다.

세 레이어가 답하는 질문은 다음과 같이 나뉜다.

| 레이어 | 갱신 방식 | 답하는 질문 | 실패 모드 |
|--------|-----------|-------------|-----------|
| RAG / 원문 검색 | 검색 시점의 원문 | "X에 대한 원문 어디?" | 검색 누락, chunk 손실 |
| LLM Wiki | 최신 상태로 덮어씀 | "X는 지금 뭔가?" | 오래된 내용, 페이지 간 모순 |
| ADR | 추가만 하고 고치지 않음 | "왜 X로 결정했나?" | 결정 누락, 사후 합리화 |

LLM 에이전트 메모리의 분류로 보면 LLM Wiki는 사실과 개념을 정리한 semantic memory, ADR은 시간순 사건을 남기는 episodic memory에 가깝다. 지금 컨텍스트 윈도우에 있는 내용은 working memory다.[^memory] ["AI Agent Memory: When Markdown Files Are All You Need"](https://dev.to/imaginex/ai-agent-memory-management-when-markdown-files-are-all-you-need-5ekk)도 정리된 내용을 담는 `MEMORY.md`와 날짜별 로그인 `memory/YYYY-MM-DD.md`를 나눈다.[^markdown-memory]

자료와 결정은 서로 다른 경로로 들어오고, 위키가 ADR을 가리킨다.

```mermaid
flowchart TB
  S[원문<br/>블로그 글, 외부 자료] -->|LLM이 정리| W[위키<br/>현재 상태, 계속 갱신]
  H[사람의 결정] -->|승인| A[ADR<br/>결정 이유, 추가만]
  W -->|근거 결정 링크| A
  A -->|대체되면 새 ADR 추가| A2[다음 ADR]
```

## 위키와 ADR을 함께 쓰는 규칙

### 최근 ADR 3~5개만 컨텍스트로 제공

[arXiv 2604.03826](https://arxiv.org/html/2604.03826v1)은 ADR을 자동 생성할 때 LLM에 줄 컨텍스트를 비교했다. 750개 레포에서 모은 ADR 4,500여 건을 썼다.[^context-matters]

| 전략 | 컨텍스트 | 결과 |
|---|---|---|
| None | 없음 | 비교 기준 |
| First-K | 초기 K개 | None보다 낫지만 다른 전략보다 낮음 |
| Last-K | 최근 K개 | All-History와 거의 같은 품질 |
| All-History | 전체 | 품질 이득이 작고 레포가 커질수록 토큰 사용량 증가 |
| RAFG | 벡터 검색으로 고른 K개 | 전체 평균은 Last-K와 비슷. 여러 영역에 걸친 결정에서 이점 |

Qwen3-235B의 BERTScore F1은 All-History 0.8379, Last-K(3) 0.8375였다. 논문은 최근 3-5개를 기본값으로 권한다. ADR이 100개 쌓여도 새 ADR을 쓸 때는 직전 3-5개를 주는 것으로 시작하고, 오래전 결정과 연결되는 주제일 때만 검색을 더하면 된다. RAFG의 이점은 표본을 사람이 살펴본 결과라 통계로 검정된 것은 아니다.

컨텍스트를 제공하면 Gemma3-4B 같은 작은 모델도 훨씬 큰 모델과 비슷한 품질의 ADR을 썼다. 비교한 큰 모델은 Gemini-2.5-Pro와 Qwen3-235B다.

### 링크는 위키에서 ADR 방향으로

같은 논문에서 외부 wiki, 설계 문서, 이슈 트래커를 참조하는 ADR은 측정 성능이 떨어졌다. 논문은 결정의 근거를 ADR 안에 직접 쓰라고 권한다. 위키는 페이지끼리 링크로 연결할수록 재사용하기 쉬우므로 두 레이어의 링크 규칙을 다르게 둔다.

- 위키에서 ADR로 가는 링크는 허용한다. 위키 페이지가 어떤 결정을 따랐는지 표시한다.
- ADR에서 위키로 가는 링크는 최소화한다. 위키 페이지는 나중에 바뀌므로, 결정 당시의 맥락을 ADR 본문에 적는다.

### ADR 템플릿

템플릿은 [MADR 4.0.0](https://adr.github.io/madr/)(2024-09 릴리스)을 쓴다. 2026년 3월에는 YAML 변형인 YADR도 나왔다.

```markdown
---
status: accepted   # proposed | rejected | accepted | deprecated | superseded by ADR-XXXX
date: 2026-05-17
decision-makers: [syshin0116]
consulted: []
informed: []
---

# {결정 제목}

## Context and Problem Statement
{2~3문장으로 문제 진술}

## Decision Drivers
- {제약/관심사 1}
- {제약/관심사 2}

## Considered Options
- {옵션 A}
- {옵션 B}

## Decision Outcome
선택: **옵션 A**. 이유: ...

### Consequences
- 좋아지는 것: ...
- 나빠지는 것: ...
```

이 블로그 위키의 frontmatter(`title`, `type`, `tags`, `summary`, `sources`, `created`, `updated`)에 `status`, `supersedes`, `superseded-by`를 더하면 `type: decision` 페이지로 쓸 수 있다.

## 실패 모드와 검사 항목

아래 항목은 lint나 PR 리뷰에서 확인한다.

| 실패 모드 | 발생 상황 | 검사와 대응 |
|---|---|---|
| Hallucinated synthesis | LLM이 raw에 없는 내용을 위키에 추가 | 모든 주장에 source나 footnote를 요구하고 lint에서 원문과 대조 |
| Stale claim | 원문은 바뀌었는데 위키는 그대로 남음 | raw 파일의 mtime이나 hash를 기록해 갱신 대상을 표시 |
| Contradiction drift | 같은 주제가 여러 페이지에 흩어져 모순이 누적. 50 페이지를 넘기면 흔해짐 | 주기적인 `reflect` 작업으로 같은 주장을 다르게 적은 페이지를 찾아 통합하거나 연결 |
| Link rot / orphan | wikilink 대상이 사라지거나 아무도 참조하지 않는 페이지가 누적 | 모든 wikilink의 대상 확인, backlink 0인 페이지 보고 |
| Tag entropy | 비슷한 뜻의 태그가 증가 | 주기적인 `migrate` 작업으로 태그 목록 정리 |
| ADR 누락 | 중요한 결정이 코드나 위키에만 남음 | PR 체크리스트에 ADR 필요 여부 추가 |
| 사후 합리화 | 결정한 뒤에 ADR을 쓰면서 버린 대안을 충분히 적지 않음 | considered options에 실제로 기각한 대안이 있는지 확인 |
| Superseded chain 단절 | 새 ADR이 이전 ADR을 대체했는데 이전 ADR에 표시가 없음 | `supersedes`와 `superseded-by`의 양방향 일치 검사 |

Tag entropy는 이 블로그에서도 겪었다. `content/wiki/log.md`에는 26 페이지를 정리하면서 `ai-agent → agent`(4 페이지), `knowledge-management → pkm`(2 페이지)로 태그를 합친 기록이 있다.

## 개인 위키와 팀 위키의 차이

팀 위키의 절차를 개인 블로그에 그대로 옮기면 운영 부담이 지나치다.

| 항목 | 팀 위키 | 개인 위키 |
|---|---------|----------|
| path-guard CI / pre-commit hook | 필요 (여러 사람의 직접 수정이 충돌) | 생략 가능 |
| PR 기반 워크플로 | 필요 (리뷰가 목적) | 큰 변경만 |
| raw 작성자와 wiki 편집자의 권한 분리 | 필요 | 불필요 |
| ADR의 `decision-makers` | 여러 명 명시 | 거의 생략 가능 |
| ADR이 다루는 결정 | 팀 합의 사항 | 본인 가설 / 설계 선택 |
| 운영 비용 | 토큰 비용과 시간 모두 고려 | 토큰 비용 위주 |

팀에서는 사람이 원천 메모와 결정 승인을 맡고, agent가 위키 초안, 정리 PR, 검증 로그를 만든다. hash ledger, review queue, 내부 로그 같은 운영 상태는 `content/`처럼 배포되는 공개 콘텐츠와 분리한다.

개인 위키에서는 기록을 시작하는 부담을 줄이는 일이 더 중요하다. Obsidian 단축키나 블로그 PR로 ingest를 바로 시작하고, `draft: true` 페이지를 자유롭게 두고, 블로그 검색 챗봇이 위키를 우선 읽게 한다.

## 이 블로그에 적용하는 설계

`syshin0116.dev`에는 LLM Wiki의 기본 구조가 이미 있다. 원문은 `content/AI/`, `content/Tools/`, `content/Study/`, `content/Projects/` 등의 기존 글이고, 정리 레이어는 `content/wiki/` 24 페이지다. `AGENTS.md`와 `CLAUDE.md`는 원문을 고치지 않고 위키만 갱신한다는 규칙을 담고, Quartz/Nuartz가 frontmatter, wikilink, graph view, backlink를 렌더링한다. 여기에 다음 단계를 더하는 것이 2026년 5월의 계획이다.

1. 원문 경계 정하기: 기존 글은 그대로 두고, 새로 수집하는 외부 자료(다른 사람 글의 발췌, 논문 메모)는 `content/raw/`나 `.wiki-cache/raw/`로 분리한다. 공개할 raw만 `content/` 아래에 둔다.
2. wiki-curator 스킬 확장: 지금 있는 `ingest`, `lint`, `reflect`, `migrate`에 ADR을 작성, 갱신, 대체하는 `decide`를 추가한다. [AgenticAKM](https://arxiv.org/html/2602.04445v1) 등이 쓴 Extract → Retrieve → Generate → Validate 단계를 따른다.
3. `content/wiki/decisions/` 신설: MADR 호환 필드를 쓰고 raw/wiki 분리, wikilink의 한글 basename 허용, type을 4종(pattern/concept/reference/tool)으로 한정한 이유, ADR 도입 이유부터 기록한다.
4. 검증 스크립트: `verify-wiki`에서 wikilink 대상, 필수 frontmatter(`title`, `type`, `tags`, `sources`, `summary`, `created`, `updated`, `author`, `draft`), footnote와 source, ADR의 `status`와 `supersedes` 관계를 검사한다.
5. 자동 PR: 원문이 추가되면 GitHub Actions가 Anthropic Routine을 실행해 `content/wiki/` 변경만 담은 PR을 만든다. main에 직접 push하지 않고 diff를 검토해 잘못된 내용을 거른다.
6. 검색 챗봇 연결: 챗봇이 `content/wiki/index.md`와 관련 페이지를 먼저 읽고 부족할 때 원문을 검색하게 한다. "왜 X를 선택했나" 같은 질문에는 최근 ADR 3~5개를 함께 준다.

위키를 50 페이지까지 늘리는 동안 위키 운영을 먼저 안정시키고, ADR은 4~5개로 시작해 늘린다.

### 2026년 12월 기준 달라진 점

ADR은 위키 안의 `decisions/` 대신 코드와 함께 읽는 [`docs/adr/`](https://github.com/syshin0116/syshin0116.dev/tree/main/docs/adr)에 두었다. `decide` 액션은 만들지 않았고, `verify-wiki`는 CI에서 실행한다. 위키 갱신은 예약된 루틴 대신 글을 추가하는 PR에서 함께 처리한다. 검색 챗봇은 `index.md`를 먼저 읽는 대신 위키 페이지를 다른 글과 함께 검색한다. 검색된 위키 페이지로 출처 글을 찾고, 답변에는 출처 글을 인용한다. 위키는 index와 log를 빼고 30 페이지다.

앞에서 실패 모드로 적은 ADR 누락은 실제로 생겼다. 첫 ADR을 쓴 5월 22일부터 7주 동안 새 결정이 하나도 기록되지 않았다. 그래서 7월 11일부터는 [`DECISIONS.md`](https://github.com/syshin0116/syshin0116.dev/blob/main/DECISIONS.md)에 결정과 이유, 재검토 조건을 한 줄로 먼저 적고, 오래 유지되는 결정만 ADR로 옮겼다. 12월 20일부터는 결정의 초안, 논의, 승인을 작업과 연결하려고 태스크 관리 도구인 Kaneo에 ADR을 기록하고, 기존 두 기록은 보관용으로 남겼다.

## 운영 지표

아래 목표는 측정으로 검증한 값이 아니라 운영하면서 조정할 초기 기준이다. 먼저 orphan과 갱신되지 않은 원문처럼 스크립트로 셀 수 있는 항목부터 잰다.

| 지표 | 정의 | 목표 |
|--------|------|------|
| coverage | source post 중 wiki page로 정리된 비율 | 60% 이상 |
| link density | page당 평균 wikilink 수 | 3~5 |
| freshness | 90일 내 updated 비율 | 30% 이상 |
| orphan ratio | backlink 0인 page 비율 | 10% 이하 |
| tag entropy | 사용 1회뿐인 tag 비율 | 20% 이하 |
| stale source | source post hash 변경 후 wiki 갱신 안 된 비율 | 5% 이하 |
| ADR coverage | ADR이 필요한 PR 가운데 실제로 작성한 비율 | 가능한 한 높게 |
| supersede 일관성 | `supersedes`와 `superseded-by`가 맞는 비율 | 100% |
| 단일 대안 ADR | 검토한 대안이 1개뿐인 ADR 비율 | 0% |

LLM Wiki는 특정 도구에 묶이지 않는 운영 방식이다. Obsidian + Smart Connections는 vault 안에서 검색과 그래프를 함께 쓰고, Logseq AI는 block 단위로, Notion AI는 개별 페이지 단위로 정리를 돕는다. 코드베이스를 LLM이 유지하는 Cursor + `AGENTS.md` / `CLAUDE.md` 방식은 [[vibe-coding]]에서 다룬다. 이 블로그는 Obsidian으로 쓰고, Quartz로 배포하고, 자체 wiki-curator 스킬로 위키를 갱신한다.

## 참고 자료

### LLM Wiki

- [Karpathy, "LLM Wiki" gist](https://gist.github.com/karpathy/442a6bf555914893e9891c11519de94f)
- [Starmorph, "How to Build Karpathy's LLM Wiki"](https://blog.starmorph.com/blog/karpathy-llm-wiki-knowledge-base-guide)
- [MindStudio, "Where RAG Breaks Down: The Karpathy LLM Wiki Alternative"](https://www.mindstudio.ai/blog/karpathy-llm-wiki-pattern-knowledge-base-without-rag)
- [Atlan, "LLM Wiki vs RAG: The Karpathy Concept and Enterprise Reality"](https://atlan.com/know/llm-wiki-vs-rag-knowledge-base/)

### ADR

- [Michael Nygard, "Documenting Architecture Decisions" (2011)](https://cognitect.com/blog/2011/11/15/documenting-architecture-decisions)
- [MADR (Markdown Architectural Decision Records) 4.0.0](https://adr.github.io/madr/)
- [ADR Templates](https://adr.github.io/adr-templates/)

### 2026 연구

- [Context Matters: Evaluating Context Strategies for Automated ADR Generation Using LLMs (arXiv:2604.03826)](https://arxiv.org/html/2604.03826v1)
- [AgenticAKM: Enroute to Agentic Architecture Knowledge Management (arXiv:2602.04445)](https://arxiv.org/html/2602.04445v1)
- [Building an ADR Writer Agent - Piethein Strengholt](https://piethein.medium.com/building-an-architecture-decision-record-writer-agent-a74f8f739271)

### Agent memory

- [A Practical Guide to Memory for Autonomous LLM Agents - TDS](https://towardsdatascience.com/a-practical-guide-to-memory-for-autonomous-llm-agents/)
- [AI Agent Memory Management: When Markdown Files Are All You Need - dev.to](https://dev.to/imaginex/ai-agent-memory-management-when-markdown-files-are-all-you-need-5ekk)
- [Design Patterns for Long-Term Memory in LLM-Powered Architectures - Serokell](https://serokell.io/blog/design-patterns-for-long-term-memory-in-llm-powered-architectures)

[^karpathy]: Karpathy의 gist는 IDE/programmer/codebase 비유와 raw/wiki/schema 3층 구조를 함께 제시한다.
[^starmorph]: Starmorph 가이드는 ingest/query/lint 작업을 정리했다.
[^nygard]: Nygard의 글은 ADR을 한두 페이지의 짧은 문서로 레포에 저장하고, 뒤집힌 결정도 지우지 않고 superseded로 표시하라고 설명한다.
[^memory]: 2025~2026년 LLM 에이전트 메모리 서베이에서 쓰는 working/semantic/episodic 분류를 따랐다.
[^context-matters]: 비교 모델은 Gemini-2.5-Pro, Qwen3-235B, GLM-4.6, Gemma-3-4B다. K는 3과 5를 시험했다.
[^markdown-memory]: dev.to imaginex의 글은 정리된 내용을 고쳐 쓰는 MEMORY.md와 추가만 하는 memory/YYYY-MM-DD.md를 함께 쓴다.
