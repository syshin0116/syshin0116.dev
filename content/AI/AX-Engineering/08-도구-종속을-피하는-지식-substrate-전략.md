---
title: "도구 종속을 피하는 지식 substrate 전략"
date: 2026-05-30
tags:
  - AI
  - AX
  - AX-Engineering
  - vendor-lock-in
  - MCP
  - agents-md
  - markdown
  - durable-substrate
  - knowledge-management
draft: false
enableToc: true
description: "AI 도구를 바꿔도 요구사항과 결정 기록을 계속 쓰려면 파일 형식, 접근 프로토콜, 데이터 모델을 도구와 분리해야 한다. 종속을 점검하는 질문과 옮겨도 남는 비용을 정리한다."
summary: "AX Engineering 시리즈의 마지막 글. 교체하는 도구와 남기는 지식을 구분하고, 파일 형식, 접근 방법, 데이터 모델에 관한 세 질문으로 도구 종속을 점검한다. API 의존성, 프레임워크 종속, data gravity에 대응하는 방법과 AAIF, MCP, AGENTS.md의 현황, 열린 형식으로 옮겨도 남는 비용, 기존 산출물을 옮기는 순서를 다룬다."
published: 2026-05-30
modified: 2026-12-23
---

## 도구를 바꿔도 남겨야 할 산출물

AI 프로젝트는 요구사항, 현행 업무 맵, 인테이크 양식, 위임 결정, 데이터 계약, ADR 같은 산출물을 남긴다. 이 산출물을 만드는 도구는 계속 바뀐다. Cursor, 클로드 코드, Codex, Gemini CLI, Junie가 짧은 간격으로 새 버전을 내고, 모델도 서로 바꿔 쓸 수 있게 되고 있다.[^churn]

도구를 바꿀 때 산출물까지 다시 만들지 않으려면 지식을 도구와 분리해 저장해야 한다. 이 글에서 말하는 지식 substrate는 이렇게 분리한 저장 기반을 뜻하며, 열린 파일 형식, 열린 접근 프로토콜, 특정 벤더에 묶이지 않는 데이터 모델로 이뤄진다. 셋 중 어디에 종속이 있는지 점검하는 질문과, 이 구조로 옮겨도 남는 비용을 정리한다.

> [!note] 시리즈 안내
> AX Engineering 시리즈의 마지막 8편이다. 앞 글은 [[07-개인-팀-조직-지식-통합-중앙집중-대신-federation|개인·팀·조직 지식 통합]]이다.

---

## 교체할 것과 남길 것의 구분

도구와 산출물 사이에 선을 하나 긋고 어느 쪽인지 구분한다. 이 글에서는 이 선을 tool line이라고 부른다.

```mermaid
flowchart TB
  subgraph ABOVE["교체하는 도구"]
    T1["코딩 에이전트<br/>클로드 코드, Codex"]
    T2["오케스트레이터<br/>Multica"]
    T3[모델]
  end
  P["접근 방법<br/>MCP, AGENTS.md"]
  subgraph BELOW["남기는 지식"]
    F["파일 형식<br/>마크다운, git"]
    M["데이터 모델<br/>Project, Decision,<br/>Requirement"]
  end
  ABOVE -->|읽고 쓴다| P
  P --> BELOW
```

도구는 공개된 방법으로 지식을 읽고 쓴다. 도구를 바꾸면 위쪽만 교체하고 아래쪽은 그대로 쓴다. 데이터 모델에서는 `Project`, `Decision`, `Requirement` 같은 업무 개념이 중심이고, Linear나 GitHub의 이슈 번호는 그 개념에 붙는 속성(provider)이다.[^entity] 이 모델의 구체적인 설계는 [[agentic-decision-workflow|agentic decision workflow]]에서 다뤘다.

BCG는 AI에서 나오는 가치의 10%가 알고리즘, 20%가 기술과 데이터, 70%가 사람과 프로세스에 달려 있다고 본다.[^bcg] 업무 방식과 결정을 기록한 산출물은 도구보다 오래 관리할 이유가 있다.

---

## 도구 종속을 점검하는 질문

산출물마다 다음 질문에 답해 본다.

| 점검 대상 | 질문 | 통과 예 | 실패 예 |
|--------|------|----------------|------|
| 파일 형식 | 10년 뒤에도 일반 편집기로 열리나? | git에 저장한 마크다운 ([[llm-wiki]], ADR) | 특정 노트 앱의 전용 DB |
| 접근 방법 | 다른 에이전트가 그 도구의 전용 플러그인 없이 읽을 수 있나? | MCP로 공개한 데이터 | 전용 플러그인 API로만 읽는 데이터 |
| 데이터 모델 | 업무 개념을 기준으로 정의했나? | Project, Decision, Requirement | 벤더의 이슈 스키마를 그대로 복사 |

2004년에 쓴 `.md` 파일은 2026년에도 열리고, git은 변경 이력과 blame, 롤백을 제공한다.[^markdown] 이 시리즈가 인테이크 양식, 현행 업무 맵, ADR, 데이터 계약을 마크다운과 frontmatter로 쓴 것도 이 질문을 통과하게 하려는 선택이었다.

한 프로젝트에서는 설계 산출물을 arc42 본문, Mermaid로 그린 C4 다이어그램, 결정 하나당 파일 하나(MADR)로 정하고 git 저장소에 뒀다. 결정한 이유가 git에 남고, 업계 표준이라 외부에 공개해도 낯설지 않다는 점을 근거로 들었다.

파일 형식이 열려 있어도 관리 비용은 든다. 같은 프로젝트는 frontmatter에 안정 식별자로 `id` 필드를 넣었다가, 파일 이름을 바꾸면서 `id`가 실제 파일명과 어긋나는 문제를 겪었다. 그래서 필드를 없애고 참조를 상대 경로로 통일했으며, 깨진 참조는 CI가 검사하게 했다. 손으로 맞춰야 하는 파생 필드는 두지 않거나 자동으로 검증하는 편이 낫다.

---

## 도구 종속이 생기는 지점

Kai Waehner는 에이전트 플랫폼의 종속이 생기는 경로로 API 의존성, 프레임워크 종속, data gravity 등을 든다.[^waehner] data gravity는 한 플랫폼에 컨텍스트와 조직 지식을 많이 쌓을수록 떠나기 어려워지는 현상이다.

| 경로 | 증상 | 대응 |
|------|------|------|
| API 의존성 | 한 벤더의 API에 맞춰 구조가 바뀜 | 여러 모델을 쓸 수 있는 추상화 레이어 |
| 프레임워크 종속 | 워크플로가 전용 오케스트레이션에 묶임 | MCP 호환 인프라, 아키텍처 원칙을 먼저 정하고 프레임워크 선택 |
| data gravity | 조직 지식이 플랫폼 안에만 쌓임 | 산출물을 외부의 열린 형식으로 저장 |

조직 메모리를 한 벤더 안에만 쌓으면 data gravity가 가장 커진다. Multica 같은 오케스트레이터를 써도 마찬가지다. 도구 안에서 만든 결정은 저장소에도 남겨야 한다.

도구의 전용 기능이 오래 차별점으로 남지 않는다는 점도 고려한다. n8n은 RAG, eval, 웹 검색이 이제 LLM 서비스의 기본 기능이 됐고, 지속되는 가치는 오케스트레이션, 검증, 지식 레이어에 있다고 본다.[^n8n] 도구의 변화를 추적하는 방법은 [[tech-intelligence-radar|기술 변화 추적]]에서 다뤘다. Microsoft도 Azure Well-Architected에서 "오늘 만든 것이 금방 쓸모없어질 수 있다"며 이를 고려해 설계하라고 권한다.[^azure]

---

## 열린 표준의 현황

Linux Foundation은 2025년 12월 9일 Agentic AI Foundation(AAIF)을 출범시켰다. Anthropic의 MCP, Block의 goose, OpenAI의 AGENTS.md를 기부받아 벤더 중립적으로 운영하는 재단이다. 플래티넘 멤버는 AWS, Anthropic, Block, Bloomberg, Cloudflare, Google, Microsoft, OpenAI다.[^aaif] 경쟁하는 도구를 만드는 회사들이 접근 방법은 함께 관리하기로 한 셈이다. 2026년 10월 기준 회원은 [305개 조직](https://www.linuxfoundation.org/press/agentic-ai-foundation-surpasses-300-members-in-less-than-one-year)이다. MCP SDK의 월간 다운로드는 2024년 11월 200만에서 2026년 3월 9,700만 이상으로 늘었다.[^mcp]

AGENTS.md는 규칙 파일을 도구와 분리하는 예다. 이 글을 쓸 때 참고한 2026년 4월 자료에서는 클로드 코드가 `AGENTS.md`를 직접 읽지 않아, `CLAUDE.md`를 `AGENTS.md`에 심링크하는 방법을 썼다.[^symlink] 2026년 12월 기준으로는 v2.1.277부터 작업 디렉터리와 상위 디렉터리에 `CLAUDE.md`나 `CLAUDE.local.md`가 없으면 [`AGENTS.md`를 직접 읽는다](https://code.claude.com/docs/en/memory). 기존 심링크를 그대로 둬도 된다. 규칙을 표준 파일에 써 둔 저장소는 도구의 지원 방식이 바뀌어도 내용을 고칠 필요가 없다.

---

## 열린 형식으로 옮겨도 남는 비용

열린 형식과 프로토콜을 써도 다음 문제는 남는다.

- AAIF는 아직 신생 재단이다. 후원 벤더의 전략이 바뀐 뒤에도 유지될지는 알 수 없다.
- 데이터를 MCP로 공개하면 종속이 MCP 게이트웨이 운영자에게 옮겨갈 수 있다.
- `.claude/skills` 같은 도구별 경로는 심링크만으로 통일되지 않을 수 있다.
- 에이전트 런타임에 비용과 부채가 쌓일 수 있다. Han Lee는 에이전트 모델 호출은 시스템의 작은 부분이고 비용이 가장 큰 부분은 런타임이라고 본다.[^hanlee]

한 프로젝트에서는 이 가운데 일부를 직접 겪었다. 표준 라이브러리에 메모리와 복구를 맡겼지만, AI를 거치지 않은 사람의 행동은 자동으로 기록되지 않았다. 그 맥락은 도메인 코드가 원장 테이블에 직접 저장해야 했고, 결정 노트에 필수 조건으로 적었다.

표준을 따르려고 고른 self-host 런타임은 아직 1.0 전이었고 사실상 메인테이너가 한 명이었다. 그래서 자체 부하 테스트를 통과해야 채택한다는 조건을 달았다. 열린 표준을 쓰면 벤더 종속은 줄지만 운영과 유지보수 위험은 직접 져야 한다.

---

## 기존 산출물을 옮기는 순서

1. 산출물 목록을 만들고 위 표의 세 질문으로 점검한다.
2. 다시 만들기 어려운 것부터 옮긴다. 결정 이유와 업무 규칙이 여기에 해당한다. 마크다운으로 내보내 git에 저장한다.
3. 벤더의 ID는 속성으로 남기고, 업무 개념을 기준으로 파일과 필드를 다시 정리한다.
4. 깨진 링크와 필수 필드를 CI로 검사한다.
5. 다른 에이전트로 같은 문서를 읽고 작업해 본다. 읽지 못하는 부분이 남은 종속이다.

이미 git에서 마크다운으로 [[llm-wiki|LLM Wiki]]와 ADR을 관리하고 있다면 2단계까지는 끝난 셈이다. Karpathy의 LLM Wiki도 벤더의 RAG 스택 대신 LLM이 유지하는 마크다운 파일을 쓴다.[^karpathy]

이렇게 남긴 기록은 틀린 결정에도 쓸모가 있다. 한 프로젝트는 기존 코드를 재사용하지 않고 처음부터 새로 짓기로 했다가, 며칠 만에 범위가 작다는 이유로 기존 자산을 리팩토링하는 쪽으로 바꿨다. 옛 결정은 지우지 않고 상단에 "더 이상 유효하지 않음"을 표시한 뒤 새 결정으로 대체했다. 다음 사람은 어떤 도구를 쓰든 방향이 바뀐 이유를 읽을 수 있다.

시리즈는 여기서 마친다. 처음부터 읽으려면 [[01-고객이-원하는-걸-모를-때의-요구사항-발굴|고객이 원하는 걸 모를 때의 요구사항 발굴]]에서 시작하면 된다.

---

## 참고 자료

### 열린 표준

- [Linux Foundation announces the Agentic AI Foundation](https://www.linuxfoundation.org/press/linux-foundation-announces-the-formation-of-the-agentic-ai-foundation)
- [Agentic AI Foundation (OpenAI)](https://openai.com/index/agentic-ai-foundation/)
- [Agentic AI Foundation Surpasses 300 Members (Linux Foundation, 2026-10-22)](https://www.linuxfoundation.org/press/agentic-ai-foundation-surpasses-300-members-in-less-than-one-year)
- [AGENTS.md](https://agents.md/)
- [How Claude remembers your project: AGENTS.md (Claude Code Docs)](https://code.claude.com/docs/en/memory)
- [Model Context Protocol 2026 roadmap](https://blog.modelcontextprotocol.io/posts/2026-mcp-roadmap/)
- [Symlink AGENTS.md to CLAUDE.md (SSW)](https://www.ssw.com.au/rules/symlink-agents-to-claude)

### 파일 형식과 도구 종속

- [Why Markdown is the best format for note-taking (OneUptime)](https://oneuptime.com/blog/post/2026-01-19-why-markdown-is-the-best-format-for-notetaking/view)
- [Enterprise agentic AI: trust, flexibility, and vendor lock-in (Kai Waehner)](https://www.kai-waehner.de/blog/2026/04/06/enterprise-agentic-ai-landscape-2026-trust-flexibility-and-vendor-lock-in/)
- [We need to re-learn what AI agent development tools are in 2026 (n8n)](https://blog.n8n.io/we-need-re-learn-what-ai-agent-development-tools-are-in-2026/)
- [Karpathy, LLM Wiki gist](https://gist.github.com/karpathy/442a6bf555914893e9891c11519de94f)
- [Azure Well-Architected: AI design methodology (design for adaptability)](https://learn.microsoft.com/en-us/azure/well-architected/ai/design-methodology)
- [Hidden Technical Debt of AI Systems: Agent Runtime (Han Lee)](https://leehanchung.github.io/blogs/2026/04/24/hidden-technical-debt-agent-runtime/)

[^churn]: 2025~2026년 AI 코딩 도구 시장은 Cursor·클로드 코드·Codex·Gemini CLI·Junie 등 "격주마다 새 출시"라고 할 만큼 빠르게 바뀌고, 오픈/저가 모델의 확산으로 프런티어 모델조차 상호 교체 가능해지고 있다.
[^bcg]: BCG "Where's the Value in AI?"(2024). AI 가치는 알고리즘 10%, 기술·데이터 20%, 사람·프로세스 70%. [PR](https://www.prnewswire.com/news-releases/ai-adoption-in-2024-74-of-companies-struggle-to-achieve-and-scale-value-302285294.html).
[^aaif]: Linux Foundation, Agentic AI Foundation(AAIF) 출범(2025-12-09). MCP(Anthropic)·goose(Block)·AGENTS.md(OpenAI) 기부, 플래티넘 멤버 AWS·Anthropic·Block·Bloomberg·Cloudflare·Google·Microsoft·OpenAI. Cloudflare CTO: "개방 표준과 프로토콜은 누구나 벤더 종속 없이 플랫폼을 넘나드는 에이전트를 만들 수 있게 한다." Anthropic CPO: MCP 기부는 "개방적·중립적·커뮤니티 주도로 남게 한다." [Linux Foundation](https://www.linuxfoundation.org/press/linux-foundation-announces-the-formation-of-the-agentic-ai-foundation).
[^mcp]: MCP SDK 다운로드는 2024년 11월 월 약 200만에서 2026년 3월 9,700만 이상으로 증가(여러 2차 보도로 확인되는 수치이며, Linux Foundation 보도자료 자체에는 이 다운로드 통계가 아니라 "1만 개 이상의 공개 MCP 서버"가 적혀 있다). 2026 로드맵은 [modelcontextprotocol.io](https://blog.modelcontextprotocol.io/posts/2026-mcp-roadmap/).
[^entity]: 엔터프라이즈 지식 그래프는 장기 상호운용성과 lock-in 방지를 위해 개방 표준 위에 도메인 엔티티를 모델링하고, 어댑터/추상화 패턴으로 데이터·방법을 벤더 구현과 분리한다. 조직 메모리도 도메인 엔티티(Project/Decision/Requirement)를 중심으로 모델링하면 수집과 편집 도구를 바꿀 수 있다.
[^markdown]: 2004년에 작성한 `.md`가 2026년에도 완벽히 열린다. git이 원자적 히스토리·blame·브랜치·롤백을 더한다. [OneUptime](https://oneuptime.com/blog/post/2026-01-19-why-markdown-is-the-best-format-for-notetaking/view).
[^waehner]: Kai Waehner(2026-04-06)는 에이전트 AI 종속을 여러 층(모델·오케스트레이션·데이터·거버넌스·조직 지식)으로 분석하며 API 의존성·프레임워크 종속(framework capture)·data gravity 등을 주요 경로로 다룬다. 대응은 아키텍처 분리(MCP 호환 인프라, 멀티모델 자유, 추상화 레이어 투자). [Kai Waehner](https://www.kai-waehner.de/blog/2026/04/06/enterprise-agentic-ai-landscape-2026-trust-flexibility-and-vendor-lock-in/).
[^n8n]: Andrew Green(n8n, 2026): RAG·eval·웹 검색은 바닐라 LLM 서비스에 딸려 오는 기본 기능(table stakes)이 됐고, 지속되는 가치는 오케스트레이션·결정론적 프로세스 강제·지식 레이어에 있다. [n8n](https://blog.n8n.io/we-need-re-learn-what-ai-agent-development-tools-are-in-2026/).
[^karpathy]: Karpathy의 LLM Wiki(2026-04 gist)는 raw(불변 원천)·LLM이 유지하는 마크다운 위키·스키마/설정의 3층으로 구성된다. [gist](https://gist.github.com/karpathy/442a6bf555914893e9891c11519de94f).
[^symlink]: 클로드 코드가 `AGENTS.md`를 직접 읽지 않던 2026년 4월 기준 자료다. 커뮤니티에서 쓰던 방법은 `CLAUDE.md`를 `AGENTS.md`로 옮기고 심링크하는 것("디스크에 파일 하나, 이름 둘, drift 제로"). AGENTS.md는 OpenAI가 2025-08 공개, 2025-12 AAIF에 기부, 6만 개 이상 프로젝트가 채택. [SSW](https://www.ssw.com.au/rules/symlink-agents-to-claude).
[^azure]: Microsoft Azure Well-Architected의 AI 설계 방법론은 "적응성을 위한 설계"에서 "오늘 만든 것이 금방 쓸모없어질 수 있고 일부 구성요소는 수명이 짧을 수 있음을 인지하라"고 권한다. [Microsoft](https://learn.microsoft.com/en-us/azure/well-architected/ai/design-methodology).
[^hanlee]: Han Lee(2026-04-24)는 Sculley의 기술 부채 그림을 LLM 에이전트로 확장해 "에이전트 모델 호출은 작은 박스이고, 비용을 가장 많이 쓰며 향후 아키텍처를 좌우할 큰 박스는 에이전트 런타임"이라 본다. 실무자 개인 블로그의 견해다. [leehanchung.github.io](https://leehanchung.github.io/blogs/2026/04/24/hidden-technical-debt-agent-runtime/).
