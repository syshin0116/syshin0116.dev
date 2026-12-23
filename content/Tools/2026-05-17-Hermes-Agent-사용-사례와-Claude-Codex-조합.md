---
title: "Hermes Agent 사용 사례와 Claude Code + Codex 조합 전략"
date: 2026-05-17
tags:
  - Hermes-Agent
  - Claude-Code
  - Codex
  - AI-Agent
  - AI도구
  - 생산성
  - Tools
draft: false
enableToc: true
description: Hermes Agent와 Codex CLI, Claude Code의 계층 차이를 정리하고, GPT-5.5와 Claude Opus 4.7 기준으로 구현, 리뷰, 검증을 나누는 조합을 제안한다.
summary: "Hermes Agent는 여러 모델과 도구를 호출해 작업을 관리하는 실행 레이어다. Codex를 Hermes의 메인 모델로 연결하면 Codex CLI 단독 사용에 없는 Slack 입구, 메모리, 스킬, cron, PR 관리가 더해진다. GPT-5.5와 Claude Opus 4.7 기준으로 구현, 리뷰, 설계, 이미지 작업을 나누는 방법과 사람이 승인할 지점을 정리했다."
published: 2026-05-17
modified: 2026-12-23
---

## 들어가며

채팅창, 터미널, GitHub, 로컬 파일, 서버 작업을 하나의 흐름으로 묶으려면 코딩 모델 말고도 요청을 받고 도구를 실행하고 결과를 확인하는 층이 필요하다. [Hermes Agent](https://hermes-agent.nousresearch.com/docs/)는 이 층을 맡는 오픈소스 AI 에이전트 프레임워크다. 처음엔 나도 Hermes, Codex, Claude Code를 서로 다른 코딩 도구로 나눠서 생각했는데, 실제로는 계층이 다르다.

내 기본 조합은 Hermes가 작업을 관리하고, Codex가 구현하고, Claude Code가 리뷰하는 방식이다. 이 글에서는 Hermes에 Codex를 연결하는 것과 Codex CLI를 직접 쓰는 것의 차이, 대표 사용 사례, 모델별 역할 분담, 사람이 승인할 지점, self-host에서 자주 막히는 설정을 차례로 다룬다.

---

## Hermes와 Codex CLI의 계층 차이

Hermes Agent는 Nous Research가 만든 자기 개선형(self-improving) AI 에이전트다. 공식 문서에서는 Hermes를 "경험으로부터 스킬을 만들고, 사용 중 스킬을 개선하며, 세션을 넘어 사용자를 이해하는 에이전트"로 설명한다. 파일 편집, 터미널, 웹 검색, 브라우저, 이미지와 음성 도구를 실행하며, 추론에 쓰는 모델은 OpenAI Codex, Anthropic, OpenRouter, Gemini, GitHub Copilot, 로컬 OpenAI 호환 엔드포인트 가운데서 고른다.

"Hermes를 Codex로 쓴다"는 말은 보통 Hermes의 메인 LLM provider를 OpenAI/Codex 계열로 둔다는 뜻이다. 추론은 GPT-5.5나 Codex 계열 모델이 하고, 요청 접수와 도구 실행은 Hermes가 관리한다. "Codex를 그냥 쓴다"는 말은 Codex CLI를 터미널에서 직접 실행한다는 뜻이다.

| 구분 | Codex CLI 단독 | Hermes + Codex provider |
|---|---|---|
| 기본 입구 | 터미널 | 터미널, Slack, Telegram, Discord 등 |
| 기억 | 세션/레포 컨텍스트 중심 | 장기 memory, skill, session search |
| 반복 작업 | 직접 스크립트화 필요 | cron job, webhook, gateway delivery |
| 도구 확장 | Codex CLI가 제공하는 범위 | Hermes toolset, MCP, 브라우저, 파일, 웹, 이미지, 음성 |
| GitHub 작업 | 가능하지만 직접 흐름 관리 | 브랜치, 커밋, PR, CI 확인을 한 흐름으로 묶기 좋음 |
| 모델 교체 | Codex 계열 중심 | OpenAI, Anthropic, OpenRouter, Gemini, 로컬 endpoint 등 교체 가능 |

예를 들어 Slack에서 "블로그 글 만들고 PR 올려줘"라고 시키려면 Codex CLI 단독으로는 터미널을 열고 레포 안에서 직접 실행해야 한다. Hermes에 Codex provider를 연결하면 Slack 메시지 하나로 레포 위치 확인, 문서 조사, 파일 수정, 빌드, 커밋, PR 생성까지 이어진다. 터미널에서 코드만 고친다면 Codex CLI로 충분하고, 요청이 메신저나 스케줄에서 들어오거나 PR과 CI까지 맡길 때 Hermes를 두는 이점이 생긴다.

### API mode와 인증 경로

Hermes는 provider에 따라 세 가지 API mode 중 하나로 모델을 호출한다.

| API mode | 사용 provider 예 | 인증 방식 |
|---|---|---|
| `chat_completions` | OpenRouter, z.ai, Kimi, MiniMax, DeepSeek 등 대부분의 OpenAI 호환 서버 | `.env`의 API key |
| `codex_responses` | OpenAI Codex (ChatGPT OAuth) | `hermes model`로 device code OAuth |
| `anthropic_messages` | Anthropic API / OAuth | `ANTHROPIC_API_KEY` 또는 OAuth |

인증 정보를 등록하는 경로도 세 가지다. `.env`에 API key를 넣거나, `hermes model`로 OAuth device code를 등록하거나(자격증명은 `auth.json`에 저장), `config.yaml`에 Custom endpoint를 적는다. 로컬 LLM은 OpenAI 호환 서버라면 Custom endpoint로 연결한다.

세션 중간에도 대화 기록을 유지한 채 모델을 바꿀 수 있다. Codex 계열 모델을 중심으로 쓰는 Codex CLI와 운영 방식이 가장 크게 갈리는 부분이다.

```text
/model zai:glm-5
/model openrouter:anthropic/claude-sonnet-4
/model custom:local:qwen-2.5
```

---

## 대표 사용 사례

### Slack과 Telegram에서 작업 요청

가장 체감되는 장점은 [Messaging Gateway](https://hermes-agent.nousresearch.com/docs/user-guide/messaging/)다. Gateway를 켜두면 Slack, Telegram, Discord, WhatsApp, Email에서 Hermes에게 직접 일을 시킬 수 있다.

```text
Hermes Agent 사용 사례 조사해서 내 블로그 레포에 글 만들고 PR 올려줘
```

이 요청을 받으면 Hermes는 레포 위치를 확인하고, 공식 문서를 조사해 Markdown 글을 쓰고, 로컬 빌드를 검증한 뒤 브랜치와 커밋, GitHub PR을 만든다. 노트북을 열지 않고 모바일 메신저에서 지시할 수 있다는 점이 IDE 안에서 동작하는 코딩 어시스턴트와 다르다. Hermes 문서에 따르면 Gateway는 "하나의 백그라운드 프로세스"로 여러 플랫폼을 연결하고 플랫폼별 세션과 cron job까지 관리한다.

이동 중에 간단한 PR을 요청하거나, 서버에서 도는 장기 작업을 확인하거나, 배포 후 로그를 요약하거나, 팀 채널에서 반복 업무를 맡길 때 유용하다.

### 메모리와 스킬로 반복 설명 줄이기

AI 도구를 오래 쓰다 보면 모델 성능 차이보다 내 환경을 매번 다시 설명하는 비용이 더 크게 느껴진다. Hermes는 이 정보를 두 종류의 장기 기억으로 나눠 보관한다.

- Memory: 사용자 선호, 프로젝트 위치, 환경 정보 같은 짧은 사실
- Skills: 반복 가능한 절차를 적은 Markdown 문서

[Persistent Memory 문서](https://hermes-agent.nousresearch.com/docs/user-guide/features/memory/)에 따르면 Hermes는 `~/.hermes/memories/` 아래의 메모리를 세션 시작 시 시스템 프롬프트에 주입한다. "사용자는 GitHub 레포를 `/Users/.../Desktop/...` 아래에 둔다" 같은 정보가 다음 세션에도 남는다. [Skills System](https://hermes-agent.nousresearch.com/docs/user-guide/features/skills/)은 "GitHub PR 만들기", "Claude Code 호출하기", "블로그 글 작성하기" 같은 절차를 담고, Hermes가 필요할 때 문서를 로드한다.

메모리 파일별 글자 제한과 팀 단위로 확장하는 방법은 [[2026-05-18-Hermes-Agent로-조직-지식-Second-Brain-만들기|Hermes Agent로 조직 지식 Second Brain 만들기]]에서 다룬다.

### Cron으로 정기 작업 자동화

[Scheduled Tasks(Cron)](https://hermes-agent.nousresearch.com/docs/user-guide/features/cron/)는 "매일 오전 9시에 뉴스 요약해서 보내줘" 같은 자연어 요청을 cron job으로 등록한다. 다음과 같은 작업에 쓸 수 있다.

- 매일 아침 AI 뉴스, Hacker News, arXiv 요약 받기
- 매주 블로그 소재 후보 수집하기
- 정해진 시간에 서버 상태를 확인해 Slack에 보고하기
- GitHub PR과 CI 상태를 주기적으로 확인하기
- RSS 피드나 특정 웹페이지 변경 감지하기

cron job도 skill을 로드한다. `blogwatcher` 스킬과 `maps` 스킬을 함께 붙이면 동네 행사와 새 글을 합친 브리핑을 만들 수 있다. `no_agent` 모드는 LLM 없이 스크립트 출력만 전달하므로, 단순 모니터링은 이 모드로 돌리고 요약과 판단이 필요한 작업에만 LLM 비용을 쓰면 된다.

### MCP로 외부 도구 연결

Hermes는 [MCP(Model Context Protocol)](https://hermes-agent.nousresearch.com/docs/user-guide/features/mcp/)로 GitHub, 데이터베이스, 파일 시스템, 브라우저 자동화, 사내 API 같은 외부 도구 서버를 연결한다. 시작할 때 MCP 서버의 도구를 자동 등록하고 `mcp_<server>_<tool>` 형식으로 이름을 붙여 충돌을 피한다. 이미 MCP 서버가 있는 도구는 설정만 추가하면 된다.

### 그 밖에 자주 등장하는 연결

정확한 사용량 telemetry는 공개되어 있지 않다. 다음은 공식 문서, OpenRouter 연동 문서, 설치 가이드류에서 반복적으로 등장하는 조합이다.

| 연결 대상 | 용도 |
|---|---|
| OpenRouter | API key 하나로 Claude, OpenAI, Gemini, DeepSeek 등을 바꿔 쓴다. |
| Web search / Firecrawl / Tavily / Exa | 리서치, 블로그 초안, 문서 조사에 쓴다. |
| Browser automation | 로그인된 웹앱 확인, UI QA, 폼 입력, 시각 검증에 쓴다. |
| Webhook | cron과 함께 PR 상태 확인, RSS 감시 같은 무인 작업에 쓴다. |
| Open WebUI / LobeChat / LibreChat | Hermes를 OpenAI-compatible API처럼 열어 다른 chat frontend에서 쓴다. |
| Voice / TTS | Telegram 같은 메신저에서 음성 메모를 받아 요약하거나 답변한다. |
| Home Assistant / 스마트홈 | 개인 서버에 상주시켜 집안 자동화까지 연결하는 사례가 있다. |

---

## GPT-5.5와 Claude Opus 4.7의 역할 분담

2026년 5월 기준으로 GPT-5.5와 Claude Opus 4.7은 둘 다 코딩을 잘하지만 성향이 다르다. OpenRouter의 GPT-5.5 페이지는 1M급 컨텍스트, 텍스트와 이미지 입력, 복잡한 전문 작업과 코딩을 강조한다. Anthropic은 Opus 4.7을 발표하면서 고난도 소프트웨어 엔지니어링, 긴 agentic task, 지시 이행, 고해상도 이미지 이해, 문서와 슬라이드 품질을 강조했다.

아래 표는 두 모델을 같은 조건에서 측정한 결과가 아닌 내 사용 기준이다.

| 작업 | 먼저 쓰는 쪽 | 이유 |
|---|---|---|
| 작은 버그 수정, 테스트 추가, 명확한 구현 | GPT-5.5 / Codex | 빠르고 도구 호출 흐름이 안정적이다. 구현 지시가 명확할수록 효율이 좋다. |
| 큰 리팩토링 전 설계 검토 | Claude Opus 4.7 / Claude Code | 코드 구조를 비판적으로 보고, 놓친 전제나 위험을 짚는 데 강하다. |
| PR diff 리뷰 | Claude Opus 4.7 / Claude Code | 변경이 맞는지 따지는 리뷰어 역할에 잘 맞는다. |
| 긴 컨텍스트 문서 정리와 대량 파일 읽기 | GPT-5.5 또는 Opus 4.7 | 둘 다 가능하다. 비용, 속도, 접근성을 보고 고르면 된다. |
| UI/UX 방향, 문서/슬라이드/기획안 | Claude Opus 4.7 | 디자인 의도, 정보 구조, 톤 비평을 잘하는 편이다. |
| 이미지 생성 | OpenAI 이미지 계열 또는 전용 이미지 모델 | Claude Opus는 이미지를 이해하지만 생성하지는 않는다. 프롬프트와 시안 비평에는 쓸 수 있다. |

구현은 Codex, 리뷰는 Claude로 나누는 조합이 대체로 좋은 기본값이다. 구현자와 리뷰어를 분리하면 한 모델의 실수를 다른 모델이 다른 관점에서 볼 가능성이 생기고, 실전에서도 꽤 안정적이었다. 다만 요구사항이 애매하고 설계가 더 중요하면 Opus 4.7로 계획과 리뷰를 먼저 받은 뒤 구현을 맡긴다. 단순 반복 수정은 Claude 리뷰 없이 GPT-5.5/Codex와 테스트로 끝낸다.

Hermes, Codex, Claude Code를 작업 유형별로 나누면 다음과 같다. 기호는 개인적인 추천이다. `◎`는 주 담당, `○`는 보조, `△`는 상황에 따라 가능, `×`는 직접 담당하기 어렵다는 뜻이다.

| 작업 유형 | Hermes | Codex | Claude Code |
|---|---|---|---|
| 요구사항 정리 | ◎ | △ | ○ |
| 빠른 코드 수정 | ○ | ◎ | △ |
| 대규모 리팩토링 | ○ | △ | ◎ |
| PR 생성/CI 확인 | ◎ | △ | △ |
| 코드 리뷰 | ○ | △ | ◎ |
| 반복 업무 자동화 | ◎ | △ | △ |
| Slack/Telegram 작업 | ◎ | × | × |
| 프로젝트 규칙 기억 | ◎(memory/skill) | ○ | ◎(CLAUDE.md) |
| 병렬 issue 처리 | ◎(orchestration) | ◎(worktree) | ○(worktree/tmux) |

---

## 구현에서 PR까지의 작업 흐름

Hermes는 요청을 정리해 구현과 리뷰를 각각 다른 도구에 맡기고, 마지막에 결과를 직접 확인한다. 아래 그림에서 볼 것은 PR 생성 전에 거치는 두 번의 확인이다. 리뷰 지적이나 테스트 실패는 구현 단계로 돌아간다.

```mermaid
flowchart TB
  A["요청<br/>Slack, CLI, cron"] --> B["Hermes<br/>요구사항 정리"]
  B --> C["Codex<br/>구현"]
  C --> D["Claude Code<br/>diff 리뷰"]
  D -->|통과| E["Hermes<br/>테스트와 diff 확인"]
  E -->|통과| F["PR 생성"]
  D -->|지적 반영| C
  E -->|실패| C
```

### 1단계. Hermes의 요구사항 정리

사용자는 Slack에서 자연어로 요청한다.

```text
이 이슈 보고 수정해서 PR 올려줘. 리뷰는 Claude Code로 한 번 돌려줘.
```

Hermes는 레포 상태를 확인하고 필요한 문서를 읽어 작업 범위를 좁힌다.

```bash
git status --short --branch
git fetch origin
git checkout -b fix/some-issue
```

### 2단계. GPT-5.5/Codex의 구현

구현 범위가 명확하면 Codex 계열 모델에게 맡긴다. Hermes의 메인 모델이 GPT-5.5라면 Hermes가 직접 파일을 수정해도 되고, 별도 Codex CLI를 호출해도 된다.

```bash
codex exec --full-auto "Implement the fix described in ISSUE.md. Run tests and commit when done."
```

2026년 12월 기준으로 `codex exec`의 `--full-auto`는 [제거됐다](https://github.com/openai/codex/pull/36054). 최신 버전에서는 `--sandbox workspace-write`로 쓰기 범위를 지정한다.

### 3단계. Claude Opus 4.7의 리뷰

구현 후에는 Claude Code에 diff를 넘겨 정확성, 설계, 빠진 테스트를 검토하게 한다.

```bash
git diff origin/main...HEAD | claude -p \
  "Review this diff for correctness, edge cases, security issues, and missing tests. Return actionable findings." \
  --max-turns 1
```

### 4단계. Hermes의 최종 검증과 PR 생성

```bash
bun run build
git status --short
git add <changed-files>
git commit -m "docs: add Hermes Agent use cases"
git push -u origin HEAD
gh pr create --title "docs: add Hermes Agent use cases" --body "..."
```

Codex나 Claude Code가 완료했다고 보고해도 최종 책임은 Hermes에 둔다. Hermes가 실제 파일과 테스트 결과, Git 상태를 확인한 뒤 PR을 올려야 한다.

### 여러 agent가 함께 쓰는 Kanban 보드

위 흐름은 한 사람이 시키는 단일 작업이다. 여러 agent가 동시에 작업하고 결과를 주고받으려면 v0.13.0에서 추가된 Multi-Agent Kanban 보드를 쓴다. 작업 상태가 보드에 남으므로 worker가 죽어도 다른 worker가 이어받는다.

| 메커니즘 | 역할 |
|---|---|
| Heartbeats | worker가 살아 있다는 신호를 주기적으로 전송 |
| Reclaim | worker가 죽으면 다른 worker가 작업을 이어받음 |
| Zombie detection | 죽은 worker가 작업을 점유한 채 막히는 상황을 차단 |
| Hallucination gate | worker가 만들었다고 보고한 카드가 실제로 있는지 확인하고, 없으면 완료 처리를 거부 |

[Hallucination gate](https://github.com/NousResearch/hermes-agent/pull/20232)는 카드 ID만 확인하며 코드의 정확성은 판정하지 않는다. Codex의 결과를 Claude가 검토하는 절차는 따로 두어야 한다. 2026년 12월 기준 [Kanban 문서](https://hermesagent.com/docs/user-guide/features/kanban)에서는 worker가 `kanban_request_review`로 카드를 `review` 상태로 넘기고, 리뷰어가 `kanban_complete`나 `kanban_request_changes`로 끝낸다.

---

## 사람이 승인하는 지점

여러 모델이 결과를 주고받게 할 때는 역할과 승인 지점을 먼저 나눈다. [Atlassian HULA](https://www.atlassian.com/blog/atlassian-engineering/hula-blog-autodev-paper-human-in-the-loop-software-development-agents) 사례에서 agent는 Jira 작업을 읽고 계획, 코드, PR을 만들고, 엔지니어는 계획과 코드를 검토해 승인한다. Atlassian이 공개한 두 달간의 결과를 보면 작업 663건 중 79%에서 계획이 생성됐고, PR 단계까지 간 비율은 25%, 그 PR이 merge된 비율은 59%였다. 계획이 만들어진 작업도 상당수가 merge까지 가지 못했으므로 중간 검토를 생략하기 어렵다. [GitHub Agentic Workflows](https://github.blog/ai-and-ml/automate-repository-tasks-with-github-agentic-workflows/)도 agent를 GitHub Actions 안에서 실행하고, 권한과 로그, 리뷰 범위는 repo owner가 정한다.

Hermes를 기반으로 하면 다음 6단계를 추천한다.

| 단계 | agent가 하는 일 | 사람이 하는 일 | 추천 모델/도구 |
|---|---|---|---|
| 1. Repository scan | README, AGENTS.md, package, test, 기존 ADR/issue를 읽고 repo map 작성 | 목표와 제약 제공 | Hermes + GPT-5.5 |
| 2. Research brief | 관련 문서, 경쟁안, 기존 구현 사례 조사 | 빠진 맥락 지적 | Hermes web + GPT-5.5 |
| 3. Decision brief | 대안 A/B/C, 비용, 위험, 되돌리기 난이도, 추천안 작성 | 선택, 보류, 수정 결정 | Claude Opus 4.7 리뷰 |
| 4. ADR + issue 생성 | accepted/proposed ADR, task issue, acceptance criteria 작성 | ADR의 decision outcome 승인 | Hermes + GitHub CLI |
| 5. Implementation PR | Codex/GPT-5.5가 구현, 테스트, PR 작성 | 큰 방향 변경만 승인 | Codex/GPT-5.5 |
| 6. Review loop | Claude가 PR 리뷰, Codex가 수정, Hermes가 CI/댓글 반영 | merge 여부 결정 | Claude + Codex + Hermes |

위험이 낮은 반복 작업은 자동화하고, 되돌리기 어려운 결정은 사람에게 올린다. 이 기준을 미리 적어두면 agent가 불필요하게 멈추거나 위험한 결정을 혼자 내리는 일을 줄일 수 있다.

| 사람 승인 필요 | 자동 진행 가능 |
|---|---|
| public API 변경 | 내부 구현 정리 |
| DB schema / migration | 테스트 추가 |
| 인증/권한/비용/보안 영향 | 문서 보강 |
| 되돌리기 어려운 아키텍처 결정 | lint, format, 작은 버그 수정 |
| 제품 방향/UX trade-off | PR 설명, changelog 초안 |
| ADR status를 accepted로 바꾸는 순간 | proposed ADR 초안 작성 |

### 결정 기록을 남기는 곳

PR과 issue comment는 소통에는 좋지만 장기 지식을 보관하기에는 맞지 않는다. 맥락이 흩어지고, 레포마다 포맷이 다르고, merge 이후에는 다시 찾기 어렵다. 결정의 이유는 append-only ADR에 남기고, 현재 상태는 계속 갱신하는 wiki에 정리하는 편이 낫다. 결정이 바뀌면 기존 ADR을 고치지 않고 새 ADR로 대체한다.

ADR이나 wiki에는 결론과 함께 결정이 필요했던 문제와 제약, 검토한 대안과 버린 이유, 우선한 기준(성능, 비용, 보안, 운영, 개발 속도), 좋아지는 점과 나빠지는 점, 다시 볼 조건, 관련 PR과 코드 경로를 적는다. 결론만 남기면 다음 agent가 같은 논쟁을 반복한다. 여러 레포의 PR과 Slack에서 후보를 모아 분류하고 승격하는 방법은 [[2026-05-18-Hermes-Agent로-조직-지식-Second-Brain-만들기|조직 지식 Second Brain 글]]에 정리했다.

이 블로그 레포에는 우선 작은 검증 트리거만 붙였다. PR에서 `content/wiki/**`, `content/**/*.md`, `scripts/verify-wiki.py`, `.github/workflows/wiki-verify.yml`이 바뀌면 GitHub Actions가 `scripts/verify-wiki.py`를 실행해 wiki frontmatter, wikilink 해석, index 누락, 비공개 레포명과 조직명 같은 금지어 노출을 검사한다. 2026년 12월 기준으로 이 검사는 `.github/workflows/ci.yml`로 옮겼다. 모든 레포에서 후보를 모아 중앙 wiki에 PR을 여는 자동화는 이 검사에 포함되지 않으며, Hermes cron이나 webhook으로 별도 파이프라인을 만드는 편이 맞다.

---

## 작업 요청 프롬프트 예시

### Hermes에 전체 작업 요청

```text
이 레포에서 로그인 실패 버그를 조사해줘.
1. 새 브랜치를 만들고
2. Codex로 수정안을 구현한 뒤
3. Claude Code로 diff 리뷰를 받고
4. 테스트 통과하면 PR을 올려줘.
리뷰에서 지적된 내용은 반영하고, 최종 요약도 남겨줘.
```

### Codex에 구현만 요청

```text
Implement the minimal fix for the login redirect bug.
Do not change unrelated files.
Run the relevant tests.
Leave a concise commit message suggestion.
```

### Claude Code에 리뷰만 요청

```text
Review this diff as a senior engineer.
Focus on correctness, missing tests, security, and maintainability.
Do not rewrite the code unless necessary.
Return findings in priority order.
```

### Hermes에 결과 대조 요청

```text
Compare Codex's changes with Claude Code's review findings.
Apply only high-confidence fixes.
Run the project's build/test command.
If anything is uncertain, report it instead of guessing.
```

---

## 운영할 때 주의할 점

### 하위 에이전트의 보고 재확인

Codex나 Claude Code가 "테스트 통과"라고 보고해도 실제로는 실패했거나 다른 디렉터리에서 실행했을 수 있다. Hermes가 테스트 명령과 `git diff`를 직접 확인해야 한다. 한 에이전트에게 구현, 리뷰, PR 생성, 배포를 모두 맡기면 이 검증 지점이 사라진다.

### 최소 권한 유지

Claude Code의 `--dangerously-skip-permissions`와 Codex의 `--yolo`는 승인 절차를 건너뛴다. 빠르지만 위험하므로 개인 실험 레포가 아니라면 최소 권한 원칙을 지키는 편이 좋다.

### 프로젝트 컨텍스트 파일 관리

Hermes는 `AGENTS.md`, `CLAUDE.md`, `.cursorrules` 같은 프로젝트 컨텍스트 파일을 읽을 수 있다. Claude Code는 `CLAUDE.md`와 `.claude/settings.json`을 활용하고, Codex도 레포의 작업 가이드를 참고할 수 있다. 2026년 12월 기준 [Hermes 문서](https://hermesagent.com/docs/user-guide/features/context-files)에 따르면 Hermes는 이 가운데 한 종류만 로드하고 `AGENTS.md`가 `CLAUDE.md`보다 우선한다. 두 파일의 내용이 다르면 도구마다 다른 규칙을 따르게 된다.

프로젝트 루트에는 다음 정보를 적어두는 것이 좋다.

- 수정 가능한 디렉터리와 금지된 디렉터리
- 테스트/빌드 명령
- 커밋 메시지 규칙
- 배포 주의사항
- 비밀키/환경파일 접근 금지 규칙

---

## Self-host에서 자주 막히는 설정

Hermes를 자기 환경에 띄우면 모델 선택보다 인프라 설정에서 막히는 경우가 잦다. 다음은 공식 문서와 실무자 가이드에서 반복적으로 등장하는 문제다.

### 로컬 LLM의 기본 context length

Ollama나 llama.cpp 같은 로컬 서버는 기본 context length가 4K 수준으로 낮은 경우가 많다. 그대로 띄우면 "Context limit: 2048 tokens" 같은 에러가 난다.

```bash
# Ollama: 서버 기동 시 환경변수
OLLAMA_CONTEXT_LENGTH=32768 ollama serve

# 또는 Hermes config.yaml에서 명시
model:
  context_length: 32768
```

vLLM은 `--max-model-len 65536`, llama.cpp는 `-c 32768`처럼 명시한다. 2026년 12월 기준 [Hermes provider 문서](https://hermesagent.com/docs/integrations/providers)는 도구를 쓰는 agent에 최소 64,000 토큰을 요구하므로, 위 예시의 32768은 그 이상으로 올려야 한다.

### Tool call이 텍스트로 출력되는 경우

로컬 서버가 tool calling을 활성화하지 않으면 agent가 호출했어야 할 도구 이름이 일반 텍스트로 나온다. 서버별로 켜는 옵션이 다르다.

| 서버 | 필요한 옵션 |
|---|---|
| llama.cpp | `--jinja` 필수 |
| vLLM | `--enable-auto-tool-choice --tool-call-parser hermes` |
| SGLang | `--tool-call-parser qwen` |
| LM Studio | 0.3.6+ 업데이트 + 네이티브 tool 모델 사용 |

### 보조 모델이 오류 없이 실패하는 경우

Hermes는 vision, web extract, compression 같은 보조 작업에 별도 모델을 쓴다. Anthropic API key만 설정해두면 이 보조 모델들이 기본 fallback 체인을 따라가다 오류 표시 없이 실패한다. 메인 모델로 처리하려면 `config.yaml`에 다음 설정을 추가한다.

```yaml
auxiliary:
  vision: { provider: "main" }
  web_extract: { provider: "main" }
```

2026년 12월 기준 문서에서는 보조 작업의 기본값(`auto`)이 메인 모델을 사용한다. 이전 버전이거나 보조 모델을 따로 지정했을 때 이 설정을 확인하면 된다.

### WSL2에서 Windows 호스트 모델 접근

WSL2는 기본적으로 Windows와 다른 서브넷에 있어서 `127.0.0.1`로 호스트 모델 서버를 부르면 "Connection refused"가 난다. Windows 11 22H2+에서는 `%USERPROFILE%\.wslconfig`에 `[wsl2] networkingMode=mirrored`를 켜는 게 가장 간단하다. 구형 Windows라면 default gateway IP를 알아내고 모델 서버를 `0.0.0.0`에 바인딩해야 한다.

### 설정의 출처를 모를 때 쓰는 진단 명령

모델, 도구, 인증 설정을 어디서 읽어 오는지 모를 때는 다음 명령으로 확인한다.

```bash
hermes doctor          # 설정과 의존성 문제 진단
hermes status          # 현재 설정 + auth 상태
hermes dump            # 복붙용 setup 요약(secret 마스킹)
hermes logs list       # 모든 로그 파일 경로
```

---

## 정리

내 기본값은 다음과 같다.

- Hermes 메인 모델: GPT-5.5 또는 Codex provider
- 빠른 구현: Hermes 내부 도구 실행 또는 Codex CLI
- 설계/리뷰: Claude Opus 4.7 / Claude Code
- 이미지 생성: OpenAI 이미지 계열 또는 전용 이미지 모델
- 최종 검증/PR 관리: Hermes Agent

그동안 써 보니 AI 에이전트는 하나의 만능 모델을 찾기보다 작업의 성격에 맞춰 모델과 도구를 나누고 검증 루프를 만들 때 더 잘 굴러갔다. Hermes Agent는 이 구성에서 모델과 도구를 묶는 역할로 꽤 좋은 위치에 있다.

---

## 참고 자료

- [Hermes Agent Documentation](https://hermes-agent.nousresearch.com/docs/)
- [Hermes Agent - Integrations](https://hermes-agent.nousresearch.com/docs/integrations/)
- [Hermes Agent - AI Providers](https://hermes-agent.nousresearch.com/docs/integrations/providers/)
- [Hermes Agent - Messaging Gateway](https://hermes-agent.nousresearch.com/docs/user-guide/messaging/)
- [Hermes Agent - Persistent Memory](https://hermes-agent.nousresearch.com/docs/user-guide/features/memory/)
- [Hermes Agent - Skills System](https://hermes-agent.nousresearch.com/docs/user-guide/features/skills/)
- [Hermes Agent - Scheduled Tasks](https://hermes-agent.nousresearch.com/docs/user-guide/features/cron/)
- [Hermes Agent - MCP](https://hermes-agent.nousresearch.com/docs/user-guide/features/mcp/)
- [OpenRouter - Hermes Agent Integration](https://openrouter.ai/docs/cookbook/coding-agents/hermes-integration)
- [Anthropic - Introducing Claude Opus 4.7](https://www.anthropic.com/news/claude-opus-4-7)
- [OpenRouter - GPT-5.5 model page](https://openrouter.ai/openai/gpt-5.5/benchmarks)
- [Atlassian - Human in the Loop Software Development Agents](https://www.atlassian.com/blog/atlassian-engineering/hula-blog-autodev-paper-human-in-the-loop-software-development-agents)
- [GitHub Blog - Automate repository tasks with GitHub Agentic Workflows](https://github.blog/ai-and-ml/automate-repository-tasks-with-github-agentic-workflows/)
- [MSR 2026 - How AI Coding Agents Communicate](https://arxiv.org/html/2602.17084)
- [AWS Architecture Blog - ADR best practices](https://aws.amazon.com/blogs/architecture/master-architecture-decision-records-adrs-best-practices-for-effective-decision-making/)
- [Microsoft - Maintain an architecture decision record](https://learn.microsoft.com/en-us/azure/well-architected/architect-role/architecture-decision-record)
- [Architectural Decision Records](https://adr.github.io/)
- [Claude Code GitHub Actions](https://code.claude.com/docs/en/github-actions)
- [OpenAI Cookbook - Build Code Review with the Codex SDK](https://developers.openai.com/cookbook/examples/codex/build_code_review_with_codex_sdk)
- [OpenAI Codex GitHub Repository](https://github.com/openai/codex)
- [Claude Code Overview](https://docs.anthropic.com/en/docs/claude-code/overview)
- [Claude Code CLI Reference](https://docs.anthropic.com/en/docs/claude-code/cli-reference)
- [Claude Code Settings](https://docs.anthropic.com/en/docs/claude-code/settings)
- [Hermes Agent 실무자 레퍼런스 종합 정리 (Blake Crosley)](https://blakecrosley.com/ko/guides/hermes)
