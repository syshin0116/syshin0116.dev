---
title: "Hermes Agent로 조직 지식 Second Brain 만들기"
date: 2026-05-18
tags:
  - Hermes-Agent
  - AI-Agent
  - knowledge-base
  - LLM-Wiki
  - second-brain
  - PKM
  - ADR
  - organization-knowledge
  - Search
  - access-control
draft: false
enableToc: true
description: Slack, 회의록, 고객 문서, PR, Linear/Jira, AI 코딩 대화에서 생기는 의사결정을 Hermes Agent로 수집하고 프로젝트, 팀, 조직 단위 지식으로 승격하는 운영 모델을 제안한다.
summary: "조직의 의사결정은 Slack, 고객 문서, PR, Linear/Jira, 코드, AI 대화에 흩어진다. Hermes Agent에 후보 수집, 초안 작성, PR 생성을 맡기고 사람이 승격을 승인하는 운영 모델을 제안한다. 지식의 층과 승격 기준, Hermes 메모리 파일의 용도, 검색 메타데이터, 문서 권한 관리, 도입 순서를 다룬다."
published: 2026-05-18
modified: 2026-12-23
---

## 들어가며

Hermes Agent가 Slack에서 작업을 받고 PR을 만들기 시작하면, 그 과정에서 생긴 결정과 프로젝트 지식을 남길 곳이 필요하다. 의사결정의 맥락은 고객 문서, 회의록, Slack thread, Linear/Jira ticket, PR, AI와 코딩하며 나눈 대화에 흩어져 있어서 한 도구만 source of truth로 삼으면 나머지가 사라진다.

이 글은 Hermes를 조직 지식 운영에 쓰는 설계를 제안한다. Hermes는 여러 도구에서 지식 후보를 모아 초안을 만들고, 사람은 승격 여부를 결정한다. 결정의 이유는 ADR에, 현재 지식은 LLM Wiki에 남기며, 원본 문서의 권한은 검색 단계까지 유지한다. Hermes의 기능과 코딩 작업 분담은 [[2026-05-17-Hermes-Agent-사용-사례와-Claude-Codex-조합|Hermes Agent 사용 사례와 Claude Code + Codex 조합 전략]]에서 다뤘다.

전체 흐름에서 눈여겨볼 부분은 Hermes가 만든 초안과 저장소 사이에 있는 사람의 분류 단계다.

```mermaid
flowchart TB
  A["원본<br/>Slack, 회의록, 고객 문서, PR"] --> B["Hermes<br/>후보 추출과 초안 작성"]
  B --> C["사람<br/>분류와 승인"]
  C -->|결정의 이유| D["ADR"]
  C -->|현재 지식| E["LLM Wiki"]
  C -->|승격하지 않음| F["작업 기록 또는 폐기"]
  D --> G["조직 위키<br/>요약과 링크"]
  E --> G
```

---

## 지식이 생기는 곳과 저장 모델

회의록만으로는 충분하지 않다. 결정과 그 근거는 다음과 같은 곳에서 생긴다.

| 도구 | 발생하는 지식 |
|---|---|
| Slack / 메신저 | 빠른 합의, 질문, 암묵적 결정, 고객 응답 초안 |
| 회의록 | 공식 합의, 참석자, 논의 흐름 |
| 고객 문서 | 요구사항, 제약, 계약상 표현, 우선순위 |
| Linear / Jira / GitHub Issue | 작업 단위, acceptance criteria, 우선순위 변경 |
| GitHub PR | 구현 선택, 리뷰 근거, CI 결과, 코드 변경 |
| 코드 | 최종 실행 가능한 사실 |
| AI coding session | 탐색한 대안, 실패한 접근, 임시 판단, 자동화 로그 |
| Wiki / Docs | 정제된 현재 지식 |
| ADR | 되돌리기 어려운 결정의 이유 |

장기 지식 모델은 특정 도구보다 다음 엔티티를 중심으로 잡는 편이 낫다.

```text
Project
Team
Organization
Decision
Requirement
Task
Artifact
Source
Person / Role
Customer
Code Change
```

GitHub PR, Linear ticket, Slack thread는 이 엔티티에 연결되는 provider로 다룬다.

```yaml
task:
  provider: linear
  external_id: ENG-123
  url: https://linear.app/...

decision:
  id: DEC-2026-05-18-001
  project: syshin0116.dev
  sources:
    - slack:...
    - pr:...
    - customer_doc:...
```

이렇게 하면 GitHub에서 Linear로 옮기거나 Notion에서 Confluence로 바뀌어도 지식 모델을 유지할 수 있다.

---

## 원본에서 조직 요약까지의 다섯 층

모든 대화를 같은 곳에 저장하면 원본과 검증된 지식을 구분할 수 없다. 저장 대상을 다섯 층으로 나누고, 층마다 갱신 방식을 다르게 둔다.

| 층 | 내용 | 예시 | 갱신 방식 |
|---|---|---|---|
| Raw | 원본 그대로의 자료 | Slack thread, 회의록, 고객 문서, PR/issue/ticket, AI session transcript, 코드 diff | 보존과 추적 |
| Event | 원본에서 뽑아낸 의미 있는 사건 | 고객의 요구사항 변경, 아키텍처 방향 논의, 장애 원인 확인, 임시 workaround, AI가 구현 중 버린 대안 | 원본에서 추출 |
| Decision | 되돌리기 어렵거나 팀 합의가 필요한 선택 | ADR | append-only |
| Knowledge | 현재 기준으로 재사용할 수 있는 지식 | project context, runbook, architecture overview, customer context, glossary, playbook, AI workflow guide | 계속 갱신 |
| Synthesis | 여러 프로젝트를 가로지르는 요약과 링크 | 프로젝트별 상태, 고객별 주요 결정, 반복되는 workflow, 보안/권한 정책, 공통 실패 사례, 팀별 AI 사용 패턴 | 하위 층에서 요약 |

예를 들어 이 글에서 제안하는 저장 구조를 Decision 층에 기록하면 다음과 같다.

```markdown
# Decision: 프로젝트별 지식과 조직 위키를 하이브리드로 운영한다

## Context
각 프로젝트마다 코드와 고객 맥락이 다르고, 중앙 위키 하나에 모든 세부사항을 복붙하면 빠르게 stale해진다.

## Options
1. 중앙 위키 하나에 모두 모은다.
2. 프로젝트별로만 관리한다.
3. 프로젝트별 source of truth + 조직 단위 compiled view로 운영한다.

## Decision
3번을 선택한다.

## Consequences
프로젝트 문서는 코드와 가까이 유지하고, 조직 위키는 요약·링크·공통 패턴 중심으로 운영한다.
```

### ADR과 LLM Wiki의 분담

Knowledge 층에는 Karpathy의 LLM Wiki 패턴이 어울린다. RAG는 질문할 때마다 원문 chunk를 검색해 답을 합성하고, LLM Wiki는 원문을 읽어 Markdown wiki를 만들고 계속 갱신한다. Wiki는 최신 상태만 설명하므로 결정의 이유는 append-only ADR에 따로 남겨야 한다.

| 레이어 | 시간 모델 | 답하는 내용 |
|---|---|---|
| Raw / RAG | 원문 snapshot | 원문의 위치 |
| ADR | append-only | 결정의 이유 |
| LLM Wiki | mutable | 현재 알고 있는 내용 |
| Org Index | compiled view | 프로젝트, 팀, 조직 전체의 패턴 |

두 패턴의 원전과 실패 모드, 규모의 한계는 [[2026-05-17-LLM-Wiki와-ADR|LLM Wiki와 ADR로 블로그를 누적 지식베이스로 키우기]]에 정리했다.

---

## 프로젝트에서 팀, 조직으로 승격하는 기준

내가 추천하는 기본 구조에서는 원천 지식을 프로젝트별로 두고, 조직 단위에서는 이를 요약해 모아 본다.

| Scope | 남기는 내용 | 저장 위치 | 자동화 기본값 |
|---|---|---|---|
| 개인 | 작업 중 메모, AI 대화 요약, 임시 판단 | 개인 vault / Hermes memory / session log | 저장은 느슨하게, 공유 전 정제 |
| 프로젝트 | 요구사항, ADR, runbook, 코드 경로와 연결된 운영 맥락 | repo `docs/`, project wiki, Linear/Jira project | PR/티켓 종료 시 후보 추출 |
| 팀 | 여러 프로젝트에서 반복되는 workflow, 표준, reusable playbook | team wiki / shared vault | 주간 digest + human triage |
| 조직 | cross-project policy, 보안·권한 기준, 고객별 공통 맥락 | org knowledge hub | 승인된 요약과 링크만 통합 |

프로젝트 문서는 코드와 가까이 있어야 코드가 바뀔 때 함께 고치기 쉽다. 조직 위키에는 세부사항을 복사하지 않고 요약, 링크, 정책, 공통 패턴만 둔다.

```text
project repo
  docs/
    context.md
    decisions/
    requirements/
    runbooks/
    ai-worklogs/

org knowledge hub
  projects/
    project-a.md
    project-b.md
  patterns/
  policies/
  customers/
  decision-index.md
```

---

## 지식 후보를 수집하는 방법

완전 자동 저장은 위험하고, 완전 수동 기록은 지속하기 어렵다. 사람이 요청하는 방식에서 시작해 후보 제안과 주기적 수집을 더한다.

### 명시적 요청

초기에는 사람이 직접 호출하는 방식이 가장 정확하다. Hermes는 원본 링크와 함께 결정, 요구사항, ADR 후보, 작업 요약의 초안을 만든다.

```text
@Hermes 이거 decision으로 남겨줘
@Hermes 이 스레드 요구사항으로 정리해줘
@Hermes 고객 문서 기준으로 open question 뽑아줘
@Hermes 이 PR에서 reusable pattern만 wiki 후보로 뽑아줘
```

### 대화 중 후보 제안

대화에서 다음과 같은 표현이 나오면 agent가 바로 저장하지 않고 후보로 제안한다.

```text
이 방향으로 가자
결정하자
고객이 요청함
요구사항이 바뀜
다음부터는 이렇게 하자
원인은 이거였음
이건 기억해야 함
```

응답에는 후보와 저장 위치 선택지를 함께 보여준다.

```text
이 스레드에서 기록 후보가 있어 보여요.

1. 고객 요구사항 변경
2. 프로젝트별 지식 저장소 필요성
3. 중앙 위키는 요약/링크 허브로 둔다는 결정

저장 위치를 선택해주세요.
- project: syshin0116.dev
- team wiki
- org knowledge hub
- 저장하지 않음
```

### 주기적 수집

실시간으로 놓친 맥락은 Hermes cron이나 webhook으로 주기적으로 모은다.

- 매일: 오늘의 Slack/AI session에서 decision 후보 추출
- 매주: merged PR, closed ticket, 회의록에서 프로젝트별 digest 생성
- 스프린트 종료: 요구사항 변경, 결정, 미해결 질문 정리
- 월간: 조직 단위 pattern과 policy 업데이트

---

## Hermes 메모리 파일의 용도와 한계

앞의 다섯 층을 Hermes에서 운영하려면 어떤 내용을 메모리 파일에 두고 어떤 내용을 외부 문서로 보낼지 정해야 한다. Hermes가 system prompt에 주입하는 파일은 다음과 같다.

| 파일 | 역할 | 적용 범위 | 글자 제한 |
|---|---|---|---|
| `SOUL.md` | agent identity, 어조, 커뮤니케이션 스타일 | profile 단위 | 느슨 |
| `MEMORY.md` | 환경 정보, 규칙, 학습한 내용 | profile 단위 | 약 2,200자 |
| `USER.md` | 사용자 선호, 페어링된 커뮤니케이션 패턴 | profile 단위 | 약 1,375자 |
| `AGENTS.md` | 프로젝트별 컨텍스트(아키텍처, 코딩 규칙, tool 선호) | 프로젝트 디렉터리 | 느슨 |

[profile 문서](https://hermesagent.com/docs/user-guide/profiles)에 따르면 `SOUL.md`는 profile마다 따로 있고 복제한 뒤에도 서로 동기화되지 않는다. 조직 공통 원칙을 `SOUL.md`에 넣는다면 각 profile에 배포하는 절차가 필요하다. 이 파일들을 조직 단위에 맞추면 다음과 같다.

| 조직 scope | 주로 들어가는 Hermes 파일 | 비고 |
|---|---|---|
| 개인 | `USER.md` + 개인 vault | 사용자 선호와 일회성 메모 |
| 프로젝트 | `AGENTS.md` + repo `docs/` | 코드와 가까이, 코드 리뷰와 함께 갱신 |
| 팀 | 공유 `AGENTS.md` 템플릿 + team wiki | 여러 repo가 따르는 기본값 |
| 조직 | `SOUL.md`의 에이전트 정체성 + org knowledge hub | 글자 제한 안에 들어가는 핵심 원칙만 |

`MEMORY.md`와 `USER.md`는 세션을 시작할 때 한 번 읽은 고정 스냅샷으로 system prompt에 들어간다. 덕분에 prefix cache가 보존되지만, 세션 중간에 추가한 메모는 다음 세션부터 반영된다. 글자 제한도 작으므로 메모리에는 색인과 문서 위치만 두고, 본문은 wiki나 외부 store에 둬야 한다.

agent가 메모리를 갱신하는 호출은 로그에 남아 장기 기억에 무엇이 추가됐는지 확인할 수 있다. 다음은 동작을 줄여 쓴 예시다.

```python
memory.add("이 서버는 Debian 12, PostgreSQL 16")
memory.replace("Docker group", "Docker: no sudo needed, group active")
memory.remove("outdated-rule")
```

2026년 12월 기준 [메모리 문서](https://hermesagent.com/docs/user-guide/features/memory)에서는 `replace` 대신 `patch`를 쓴다. 저장 전에 사람의 승인을 받으려면 기본값이 `false`인 `write_approval`을 `true`로 바꾼다.

### 외부 메모리 provider를 도입하는 시점

내장 메모리로 부족하면 외부 provider를 연결한다. 글을 쓴 시점에는 Honcho, OpenViking, Mem0, Hindsight, Holographic, RetainDB, ByteRover, Supermemory의 8종이 연동됐다. 2026년 12월 기준 문서는 이 가운데 ByteRover와 RetainDB를 지원하지 않는 플러그인으로 분류한다.

```bash
hermes memory setup      # provider 선택
hermes memory status     # 현재 활성 provider 확인
```

별도 store를 쓰면 팀 메모리를 누적할 수 있지만 그 store의 권한과 audit도 관리해야 한다. 도입 순서는 다음이 자연스럽다.

1. 개인은 내장 MEMORY/USER로 시작한다.
2. 프로젝트 지식은 `AGENTS.md`와 repo `docs/`로 코드와 가까이 둔다.
3. 팀이나 조직 단위 누적이 필요해지면 external provider를 도입한다. provider는 권한, 감사, 검색 요구를 보고 고르고, source ACL을 보존하는지 확인한다.

---

## 검색을 위한 문서 구조

통합한 지식을 사람과 agent가 찾으려면 문서에 검색용 정보를 함께 적어야 한다. 최소 frontmatter는 이런 형태가 좋다.

```yaml
---
title: "프로젝트별 지식과 조직 위키를 하이브리드로 운영한다"
type: decision              # decision | requirement | pattern | runbook | project-map | customer-context
scope: project              # personal | project | team | org
project: syshin0116.dev
team: content-platform
status: accepted            # proposed | accepted | superseded | deprecated
visibility: internal        # public | internal | confidential | restricted
tags: [ai-agent, knowledge-management, hermes]
owners: [syshin0116]
sources:
  - slack:...
  - pr:...
  - linear:...
related:
  - adr-2026-05-18-001
  - llm-wiki
updated: 2026-05-18
review_after: 2026-08-18
---
```

검색 방식마다 잘 찾는 대상과 문서에 준비할 정보가 다르다.

| 검색 방식 | 잘 찾는 것 | 필요한 설계 |
|---|---|---|
| 전체 텍스트 / BM25 | 정확한 용어, 에러 메시지, API 이름 | 제목·별칭·키워드를 문서 안에 명시 |
| 벡터 검색 | 표현이 다른 유사 질문 | 좋은 summary, chunk 경계, embedding |
| 메타데이터 필터 | 프로젝트/팀/권한/상태별 제한 | `project`, `team`, `visibility`, `status` 필드 |
| 그래프 / wikilink | 결정-요구사항-코드-고객 문서 연결 | `related`, backlinks, ADR 링크 |

첫 문단에는 정의와 결론을 쓰고 `aliases`, `summary`, `tags`, `sources`, `related`를 채운다. [Dataquest의 hybrid search 글](https://www.dataquest.io/blog/metadata-filtering-and-hybrid-search-for-vector-databases/)이 설명하듯, metadata는 JSON blob 하나에 넣지 말고 개별 필드로 나눠야 필터링할 수 있다.

### 위키로 승격하지 않은 세션의 검색

Hermes는 모든 CLI/메시징 세션을 SQLite와 FTS5에 자동 보존한다. agent는 `session_search` 도구로 과거 세션을 전체 텍스트 검색하므로, 위키로 승격하지 않은 대화도 찾을 수 있다. 이 보존은 개인 또는 profile 단위다. raw 세션은 source ACL을 유지한 채 그대로 두고, 위키로 승격한 문서만 조직 검색과 권한 인덱스에 넣어야 한다.

---

## 검색보다 먼저 정하는 권한

조직 지식베이스에서 가장 위험한 실패는 보면 안 되는 문서가 검색되는 것이다. 고객 문서, 계약 조건, 보안 이슈, 인사 관련 결정, 비공개 레포명은 요약본에 섞여 나오기 쉽다. 기본 원칙은 다음과 같다.

1. source ACL을 보존한다. Slack private channel, 고객 폴더, repo 권한, Notion page 권한을 ingest 시점에 metadata로 복사한다.
2. 권한 없는 문서는 LLM에 전달하기 전에 검색 결과에서 제외한다.
3. 요약본의 공개 범위는 원본보다 넓히지 않는다. confidential 고객 문서를 요약한 wiki page도 최소 confidential이다.
4. 공개 블로그와 내부 위키를 분리한다. 공개 `content/`와 내부 `.wiki-cache/`, inbox, ledger를 따로 둔다.
5. private source를 public artifact로 내보낼 때는 자동화하지 않고 사람이 승인한다.

| 데이터 종류 | 권한 기본값 | 공개 가능성 |
|---|---|---|
| 공개 문서, 공개 GitHub 이슈 | public | 바로 인용 가능 |
| 사내 회의록, 내부 PR | internal | 요약만 내부 공유 |
| 고객 문서, 계약·가격·보안 논의 | confidential | 고객명/수치 제거 후 별도 승인 |
| 개인 메모, DM, 인사 관련 대화 | restricted | 원칙적으로 조직 위키 승격 금지 |

수집한 자료도 민감도 분류와 가림 처리를 마친 뒤에 초안으로 넘긴다.

```text
collect
  → classify sensitivity
  → redact
  → draft
  → review
  → publish
```

검색할 때는 아래 그림처럼 사용자 신원과 문서 ACL을 함께 확인하고, 읽기가 허용된 문서만 LLM에 전달한다.

```mermaid
flowchart TB
  A["지식 문서와 원본 ACL"] -->|함께 색인| B["검색 인덱스"]
  C["질문과 사용자 신원"] --> D["권한 필터를 적용한 검색"]
  B --> D
  D -->|읽기 허용 문서만| E["LLM"]
  E --> F["답변과 출처"]
```

### 색인한 뒤 바뀐 권한

ACL을 metadata로 복사하면 원본 권한이 바뀐 뒤에도 인덱스에는 이전 값이 남을 수 있다. [Azure AI Search 문서](https://learn.microsoft.com/en-us/azure/search/search-document-level-access-overview)도 질의 시점의 권한 필터가 색인에 저장된 권한 정보를 사용하며, 권한을 갱신해도 즉시 회수를 보장하지는 않는다고 설명한다. 퇴사, 프로젝트 이동, 채널 비공개 전환처럼 권한이 줄어드는 경우에는 문서 내용이 그대로여도 ACL을 다시 동기화해야 한다. 회수가 늦어지면 안 되는 문서는 조직 인덱스에 넣지 않거나, 답변하기 전에 원본 시스템에서 권한을 다시 확인하는 편이 안전하다.

---

## PARA와 CMDS에서 가져올 운영 방식

### PARA에 추가할 필드

Tiago Forte의 PARA는 정보를 주제보다 actionability 중심으로 정리한다. 조직 지식에도 같은 분류를 쓸 수 있다.

- `Projects`: 진행 중인 제품/고객/기능 단위 지식
- `Areas`: 보안, 데이터, 플랫폼, 채용처럼 계속 유지되는 책임 영역
- `Resources`: 기술 조사, 경쟁사 분석, reusable pattern
- `Archives`: 종료 프로젝트, superseded ADR, 과거 고객 맥락

다만 개인용 Second Brain을 조직에 그대로 복사하면 부족하다.

| 개인 Second Brain | 조직 Second Brain |
|---|---|
| 내가 다 볼 수 있다 | 사람마다 권한이 다르다 |
| owner가 나 하나다 | page owner와 review cycle이 필요하다 |
| 메모가 곧 지식이 될 수 있다 | raw 대화는 promotion 과정을 거쳐야 한다 |
| 검색 실패는 개인 불편이다 | 검색/권한 실패는 정보 유출이나 잘못된 의사결정이 된다 |

그래서 조직용 문서에는 PARA 분류에 `permission`, `owner`, `source`, `review_after`, `status` 필드를 더해야 한다.

### CMDS의 단계 구분과 포인터

구요한님의 [`cmds-vault`](https://github.com/prodbartist/cmds-vault)는 Obsidian 기반 PKM 시스템이며 지식 생애주기를 `Connect → Merge → Develop → Share`로 나눈다. starter vault에는 `WELCOME.md`, `CMDS.md`, `CLAUDE.md`, `AGENTS.md`, `🏛 CMDS Guide`, `🏛 CMDS Head Quarter` 같은 시스템 파일이 있고, Claude/Codex 같은 agent가 읽는 순서도 정해둔다.

각 단계를 Hermes 운영에 맞추면 다음과 같다.

| CMDS | Hermes 조직 지식 운영 |
|---|---|
| Connect | Slack, 회의록, 고객 문서, PR에서 raw signal 수집 |
| Merge | 중복 제거, 프로젝트/팀/조직 scope 분류, 관련 문서 연결 |
| Develop | ADR, requirement, runbook, wiki page로 정제 |
| Share | 블로그, 팀 digest, 고객 보고서, PR/Linear update로 배포 |

내가 참고하고 싶은 점은 네 가지다.

1. 단계마다 이름이 있다. 조직 지식도 `Capture → Triage → Synthesize → Publish`처럼 단계별 명령으로 만드는 게 좋다.
2. 시스템 파일과 사용자 노트의 작성자를 구분한다. 조직 위키에서도 platform policy와 프로젝트별 지식을 분리해야 한다.
3. `cmds-llm-wiki`의 `Core Context.md`는 내용을 복사하지 않고 `BRAIN.md`, Head Quarter, CMDS Guide를 가리킨다. 팀 위키도 프로젝트별 context를 링크로 연결하면 중복과 drift를 줄일 수 있다.
4. LLM Wiki를 vault 안에서 시작하고 커지면 분리한다. `cmds-llm-wiki`는 `10. Raw Sources/`를 원천으로 두고 `LLMWiki/index.md`, `log.md`, `Wiki/`, `Queries/`를 만들며, 소스가 커지면 standalone wiki로 옮기는 경로를 둔다.

---

## 도입 순서

### Phase 1. 명시적 요청만 도입

`@Hermes 이거 decision으로 남겨줘` 같은 명시적 요청부터 지원한다. 결과는 main에 바로 저장하지 않고 PR이나 review queue로 보낸다.

### Phase 2. 프로젝트별 문서 구조 표준화

앞에서 제안한 project repo의 `docs/` 구조에 `glossary.md`를 더해 여러 프로젝트에 똑같이 적용한다.

### Phase 3. 중앙 knowledge inbox 생성

```text
knowledge-inbox/
  2026-05-18/
    project-a-slack-thread.md
    project-b-pr-123.md
    customer-c-requirement-change.md
```

각 항목은 `discard`, `task-log`, `ADR`, `wiki-update`, `follow-up issue`로 분류한다.

### Phase 4. 주간 digest와 승격 PR

Hermes cron이 매주 결정과 요구사항 후보, 오래된 문서, 미해결 질문을 모은다. 사람이 승인하면 project wiki 또는 org wiki에 PR을 연다.

---

## 정리

이 설계에서 Hermes는 신호를 모으고, 초안을 만들고, PR을 열고, 검증을 실행한다. 지식으로 승격할지는 사람이 결정한다. 처음에는 명시적 요청과 PR 리뷰만으로 시작하고, 후보가 꾸준히 쌓이면 중앙 inbox와 주간 digest를 붙이는 순서를 권한다. 고객 문서나 비공개 채널을 수집 대상에 넣기 전에는 권한 보존과 회수 방식을 먼저 정해야 한다.

---

## 참고 자료

- [Hermes Agent Documentation](https://hermes-agent.nousresearch.com/docs/)
- [Karpathy - LLM Wiki](https://gist.github.com/karpathy/442a6bf555914893e9891c11519de94f)
- [구요한 / Yohan Koo - CMDS Vault](https://github.com/prodbartist/cmds-vault)
- [cmds-vault - cmds-llm-wiki skill](https://github.com/prodbartist/cmds-vault/blob/main/90.%20Settings/91.%20Skills/cmds-llm-wiki/SKILL.md)
- [Forte Labs - PARA Method](https://fortelabs.com/blog/para/)
- [Azure AI Search - Document-Level Access Control](https://learn.microsoft.com/en-us/azure/search/search-document-level-access-overview)
- [Dataquest - Metadata Filtering and Hybrid Search](https://www.dataquest.io/blog/metadata-filtering-and-hybrid-search-for-vector-databases/)
- [Microsoft - Maintain an architecture decision record](https://learn.microsoft.com/en-us/azure/well-architected/architect-role/architecture-decision-record)
- [Architectural Decision Records](https://adr.github.io/)
- [Hermes Agent 실무자 레퍼런스 종합 정리 (Blake Crosley)](https://blakecrosley.com/ko/guides/hermes)
