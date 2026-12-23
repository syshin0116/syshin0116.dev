---
title: "Multica와 AI Agent 협업 플랫폼 비교"
date: 2026-05-22
tags:
  - AI-Agent
  - Multica
  - OpenHands
  - Claude-Code
  - Codex
  - Devin
  - Cline
  - SWE-agent
  - Vibe-Kanban
  - Claude-Squad
  - Conductor
  - GitHub
  - automation
draft: false
enableToc: true
description: 코딩 에이전트를 이슈에 배정하고 추적하는 Multica의 구조와 팀 활용법을 정리하고, Vibe Kanban, Claude Squad, OpenHands, Devin, Claude Code GitHub Actions, Cursor Cloud Agents 등과 선택 기준을 비교한다.
summary: "Multica는 Claude Code, Codex, Cursor, Hermes 같은 코딩 에이전트를 사람처럼 이슈에 배정하고 진행 상황을 추적하는 협업 보드다. 여러 에이전트를 팀이 함께 쓰면 맞고, 혼자 쓰거나 GitHub에서 Claude만 호출하면 충분한 팀에는 더 단순한 도구가 낫다. 비교표와 상황별 선택 기준, 도입할 때의 리스크를 함께 정리한다."
published: 2026-05-22
modified: 2026-12-23
---

Claude Code, Codex, Cursor 같은 코딩 에이전트를 팀에서 쓰기 시작하면 누가 어떤 에이전트에게 무슨 일을 시켰고 어디까지 진행됐는지가 개인 터미널과 채팅 로그에 흩어진다. [Multica](https://github.com/multica-ai/multica)는 이미 쓰고 있는 에이전트를 팀원처럼 이슈에 배정하고 진행 상황과 결과를 한 보드에 남기는 도구다.

여러 종류의 에이전트를 팀이 함께 쓰면서 작업 이력이 흩어진다면 Multica를 검토할 만하다. 혼자 쓰거나, GitHub에서 Claude만 호출하면 충분하거나, 아직 에이전트를 팀에 도입하지 않았다면 더 단순한 도구로 시작하는 편이 낫다.

## 상황별 선택 기준

| 상황 | 더 맞는 선택 |
|---|---|
| 여러 agent CLI를 팀원처럼 한 보드에서 관리하고 싶다 | Multica |
| 혼자서 여러 에이전트를 worktree로 나눠 동시에 돌리고 싶다 | Claude Squad, Conductor |
| 오픈소스 Devin류 agent platform을 직접 운영하고 싶다 | OpenHands |
| managed AI software engineer를 쓰고 싶다 | Devin, Codegen |
| GitHub issue/PR에서 Claude만 호출하면 충분하다 | Claude Code GitHub Actions |
| GitHub issue를 Copilot에게 바로 assign하고 싶다 | GitHub Copilot coding agent |
| Cursor가 팀의 기본 IDE다 | Cursor Cloud Agents |
| VS Code 안에서 사람이 승인하며 agent와 페어링하고 싶다 | Cline |
| 터미널에서 빠르게 pair programming하고 싶다 | Aider, Codex CLI |
| agent 연구나 SWE-bench 실험이 목적이다 | SWE-agent, mini-SWE-agent |

## 도구별 역할과 장단점

| 도구 | 역할 | 강점 | 약점 |
|---|---|---|---|
| Multica | 여러 coding agent를 팀원처럼 관리하는 협업 보드 | 여러 공급사의 agent 지원, self-host, workspace/squad/skill, 로컬 실행 | 초기 제품, runtime 운영 필요, 순수 오픈소스 라이선스는 아님 |
| OpenHands | 오픈소스 Devin류 agent platform | 성숙한 커뮤니티, GUI/CLI/SDK, sandbox, cloud/enterprise 선택지 | 여러 외부 CLI를 팀원으로 묶는 보드와는 용도가 다름 |
| Devin | 상용 AI software engineer | 완성된 UX, managed sandbox, 긴 작업 자동화 | 폐쇄형, 비용/데이터 통제/커스터마이징 제약 |
| Cursor Cloud Agents | Cursor 안의 cloud/background agent | IDE에서 바로 cloud agent로 넘기기 좋음 | Cursor 생태계 종속, 팀 agent governance는 제한적 |
| Claude Code GitHub Actions | GitHub issue/PR에서 Claude 실행 | 단순한 설정, PR review/issue 작업에 적합 | Claude 중심, multi-agent board나 skill marketplace 없음 |
| GitHub Copilot coding agent | GitHub issue를 Copilot에 assign | GitHub와 통합, Actions runner 기반 | GitHub/Copilot 생태계 중심, provider 선택권 제한 |
| Codegen | 티켓을 PR로 바꾸는 상용 agent OS | Linear/Jira/Slack/GitHub 연결, PR 자동화에 집중 | 상용 SaaS 중심, 내부 실행/라이선스 통제는 확인 필요 |
| Cline / Cline Kanban | IDE/CLI/SDK + multi-agent kanban | VS Code 사용자 경험, human approval, kanban/worktree | 팀 전체의 여러 provider daemon을 관리하지 않음 |
| Aider | 터미널 pair programming | 안정적이고 가벼우며 git workflow가 좋음 | 팀 보드/agent 상태 관리 없음 |
| Codex CLI / Codex Web | OpenAI coding agent | CLI, IDE, cloud agent 선택지 | 팀 협업 보드는 별도 필요 |
| SWE-agent / mini-SWE-agent | 연구/benchmark용 issue-solving agent | 단순하고 고치기 쉬움, SWE-bench 계열에 강함 | 팀 협업 UI는 약함 |

Multica와 같은 역할을 하는 오케스트레이터는 [뒤에서 따로 비교](#같은-역할의-오케스트레이터)한다.

## Multica의 작업 흐름

이슈를 에이전트에게 배정하면 Multica server가 task를 만들고, 사용자 장비에서 도는 daemon이 이를 가져가 코딩 도구를 실행한다. 서버는 workspace, issue, comment, task queue를 관리하고, 코드 실행은 각자의 장비나 runner 머신에서 일어난다.

```mermaid
sequenceDiagram
  participant U as 사용자
  participant S as Multica server
  participant D as 장비의 daemon
  participant A as 코딩 도구
  U->>S: 이슈를 에이전트에 배정
  S->>S: task를 큐에 추가
  D->>S: task 가져오기
  D->>A: 작업 폴더를 만들고 실행
  A-->>D: 진행 상황과 결과
  D-->>S: 댓글과 상태 전송
  S-->>U: 완료 또는 실패 표시
```

### 주요 기능

| 기능 | 설명 |
|---|---|
| Issues / projects | Linear/Jira처럼 작업 단위를 만들고 상태와 우선순위를 관리한다. |
| Agent as assignee | 사람 대신 agent를 assignee로 선택할 수 있다. |
| Comments / mentions | 이슈 댓글에서 사람, agent, squad를 mention할 수 있고 agent mention은 실행 trigger가 된다. |
| Daemon / runtimes | 각 장비의 daemon이 설치된 AI CLI를 감지해 runtime으로 등록한다. |
| Skills | SKILL.md 기반 지식 pack을 agent에 붙여 반복 업무 지식을 공유한다. |
| Squads | 여러 agent와 사람을 묶고 leader agent가 적절한 멤버에게 라우팅한다. |
| Autopilots | cron, manual run, webhook으로 agent 작업을 자동 실행한다. |
| GitHub integration | PR branch/title/body의 issue key를 읽어 PR을 issue에 연결하고, merge 시 issue를 Done으로 이동한다. |
| Desktop app | workspace별 tab, daemon 자동 시작, 업데이트를 제공한다. |

### 지원하는 코딩 도구

2026년 5월 공식 문서는 Claude Code, Codex, Cursor, GitHub Copilot CLI, Gemini, Hermes, Kimi, Kiro CLI, OpenCode, OpenClaw, Pi의 11개 도구를 지원한다고 적었다. 다만 session resume, MCP, skill 경로의 지원 수준이 도구마다 달랐다. 당시 문서에서 MCP를 제대로 쓰는 도구는 사실상 Claude Code뿐이었고, Gemini, Hermes, OpenClaw는 skill을 공용 경로에 두어 실제로 읽는지 따로 확인해야 했다.

2026년 12월 기준 [지원 도구 문서](https://multica.ai/docs/providers)는 31개 도구를 나열하고, 그중 25개에서 Multica가 MCP 설정을 전달한다고 적는다. Gemini CLI는 지원 목록에서 빠졌다. 도구별 차이는 여전히 있으므로 쓰려는 도구의 행을 확인해야 한다.

## 여러 장비에서 쓰는 방법

runtime은 daemon, 도구, workspace의 조합마다 하나씩 생긴다. MacBook에 Claude Code와 Codex를 설치하고 두 workspace에 속해 있다면 runtime은 다음과 같다.

| 장비 | Workspace | Tool | Runtime |
|---|---|---|---|
| MacBook | Blog | Claude Code | Blog × Claude runtime |
| MacBook | Blog | Codex | Blog × Codex runtime |
| MacBook | Internal | Claude Code | Internal × Claude runtime |
| MacBook | Internal | Codex | Internal × Codex runtime |

Linux workstation이나 Mac mini runner에 daemon을 더 띄우면 그 장비의 도구도 같은 서버에 runtime으로 등록된다.

이 구조에서는 API key, Git 인증, 로컬 repo, 사내 네트워크 접근권한이 각 장비에 남는다. 코드가 전혀 나가지 않는다는 뜻은 아니다. [runtime 문서](https://multica.ai/docs/daemon-runtimes)에 따르면 tool 입력과 출력 미리보기는 실행 로그용으로 서버에 전송된다.

노트북이 잠들면 runtime 연결이 끊기고, 팀원마다 노트북 환경도 다르다. 그래서 팀에서 쓸 때는 전용 runner 머신을 두는 편이 안정적이다. 2026년 12월 기준 문서에 따르면 연결이 끊겨도 실행 중인 작업은 기본 3시간의 재연결 유예 뒤에 실패 처리되고, 대기 중인 작업은 다른 장비로 옮겨 가지 않고 그 runtime이 돌아오기를 기다린다.

5월에는 cloud runtime이 waitlist 상태였다. 2026년 12월 기준으로는 로컬 daemon 없이 원격에서 실행하는 Qoder Cloud Agents를 연결할 수 있다.

## 팀에서 맡길 작업과 피할 작업

처음부터 Linear나 Jira를 대체하기보다 AI가 맡을 수 있는 작업만 모은 보드로 시작하는 편이 자연스럽다.

| 맡기기 좋은 작업 | 처음부터 맡기기 부담스러운 작업 |
|---|---|
| README와 docs 정리, 테스트 추가 | 결제, 권한, 보안 로직 수정 |
| lint/type error 수정, 작은 bug fix | production migration 직접 실행 |
| dependency update 조사, issue triage | 요구사항이 애매한 제품 기능 |
| PR review checklist 실행 | 대규모 architecture refactor |
| 반복적인 migration 초안, 요약과 stale issue 확인 같은 정기 작업 | secret이나 고객 데이터에 접근해야 하는 작업 |

Squad를 쓰면 `@FrontendTeam`, `@BugTriage`, `@MigrationSquad` 같은 묶음에 이슈를 맡기고, leader agent가 내용을 보고 적절한 agent나 사람에게 넘긴다. 에이전트의 구현 능력이 늘지는 않지만, agent가 많아질수록 담당을 고르는 수고가 줄어든다.

Workspace skill을 쓰면 한 사람의 Claude Code에만 있던 prompt를 여러 agent가 공유한다. `nextjs-conventions`, `db-migration-checklist`, `pr-review-style`, `blog-writing-style` 같은 규칙이 대상이다.

## 같은 역할의 오케스트레이터

여러 코딩 에이전트를 보드나 큐로 묶어 병렬로 돌리는 도구는 2026년 들어 빠르게 늘었다. Multica와 직접 비교할 대상은 OpenHands나 Devin 같은 agent platform보다 이쪽이다. 대부분 git worktree로 작업을 격리하고 self-host를 지원한다.

| 도구 | 형태 | 지원 에이전트 | 특징 |
|---|---|---|---|
| Vibe Kanban | 칸반 + MCP | ~10종(Claude Code, Codex, Gemini, Copilot, Amp, Cursor, OpenCode) | Multica와 가장 비슷한 OSS. Bloop 폐업 후 커뮤니티 유지 |
| Claude Squad | TUI | Claude Code, Codex, Aider, Gemini, OpenCode, Amp | tmux + git worktree로 병렬 세션 관리 |
| Conductor (계열) | macOS 앱 / YAML 워크플로 | 계열마다 다름 | 같은 이름의 프로젝트가 여럿이라 주의 |
| Crystal / Nimbalyst | 칸반 | 여러 에이전트 혼합 | worktree 세션 칸반 + 인라인 diff 리뷰 |
| Emdash | 데스크톱(Electron) | ~22종(Hermes 포함) | 표에서 지원 에이전트가 가장 많음 |
| Composio Agent Orchestrator | 웹 | Claude Code, Codex, Aider, OpenCode | worktree 다중 실행 + 자동 PR |
| Baton | CLI | Claude Code, Codex, OpenCode, Gemini | GitHub Issue 폴링 → worktree (poll-dispatch-reconcile) |
| Bernstein | CLI/웹 | Claude Code, Codex, Gemini | planning→merge, 결정론적 스케줄링 + pre-merge 검증 |
| Agent Kanban | VS Code 확장 | Copilot 위주 | AGENTS.md sentinel로 세션 맥락 유지 |

고를 때는 함께 쓰는 사람 수를 먼저 본다. Multica의 [자체 비교 문서](https://multica.ai/docs/compare/worktree-managers)도 개발자 한 명이 여러 에이전트를 지켜보며 직접 리뷰하고 merge한다면 Conductor나 Claude Squad를, 여러 사람이 에이전트를 공유한다면 Multica를 권한다. Multica에는 작업별 터미널과 앱 안의 diff 화면이 없어 리뷰는 PR에서 한다.

### Vibe Kanban

칸반 보드에 작업을 올리면 MCP로 task를 나눠 여러 에이전트에 병렬로 맡긴다. 보드로 여러 에이전트를 운영한다는 점이 Multica와 가장 많이 겹친다. Multica는 여러 장비의 daemon/runtime, Squad 라우팅, workspace skill 같은 팀 기능을 더 갖췄다.

개발사 Bloop은 [2026년 4월 10일 폐업을 알리며](https://www.vibekanban.com/blog/shutdown) 프로젝트를 커뮤니티 유지보수로 넘겼다. 원격 서비스는 30일 뒤 종료하고 로컬 전용으로 바꾼다고 밝혔으므로, 팀 공유 보드가 필요하면 현재 가능한 구성을 먼저 확인해야 한다.

### Claude Squad

tmux 세션과 git worktree로 여러 에이전트를 띄우고 터미널 한 화면에서 전환한다. 가볍고 로컬에서 돌기 때문에 개인이 쓰기 좋다. 팀 단위 issue, assignee, role 관리는 Multica가 낫다.

### Conductor

이름이 같은 프로젝트가 여럿이다. 여러 Claude Code 세션을 병렬로 돌리는 macOS 앱도 있고, YAML로 정의한 멀티에이전트 워크플로와 웹 대시보드를 제공하는 Microsoft Conductor도 있다. 도입을 검토한다면 어느 Conductor인지부터 확정해야 한다.

### Orkas, Slock, LobeHub

“agent collaboration platform”을 표방하는 신생 도구들이다. [CodePick의 비교 글](https://codepick.dev/en/guides/agent-collaboration-platforms-2026)은 Slock, Multica, LobeHub, Orkas를 같은 범주로 묶고, Multica의 차별점으로 skill sharing을, Slock은 MEMORY.md 기반 공유 기억을, Orkas는 에이전트가 같은 일을 다시 배우지 않게 하는 self-evolution을 꼽는다. Orkas의 self-evolution은 변화가 빠른 기술 정보를 스스로 재평가하는 시스템을 고민할 때 참고할 만하다. Multica를 뺀 세 도구는 공개 자료가 적고 빠르게 바뀌므로 도입 전에 공식 문서를 확인해야 한다.

## 에이전트와 agent platform

### OpenHands

[OpenHands](https://github.com/All-Hands-AI/OpenHands)는 2026년 5월 기준 GitHub stars가 약 74.5k인 오픈소스 agent platform이다. Docker sandbox, browser, terminal, editor를 갖춘 자체 agent가 repo를 직접 다루며, GUI, CLI, SDK, Cloud, Enterprise를 제공한다. Local GUI는 Devin/Jules류 경험에 가깝고, SDK로 agent를 코드에서 구성할 수도 있다.

OpenHands를 팀 표준 agent로 삼으려면 OpenHands가 더 직접적이다. 팀원들이 Claude Code, Codex, Cursor, Hermes를 섞어 쓰고 있고 이를 한 보드에서 관리하려면 Multica가 맞다.

### Devin

[Devin](https://www.cognition.ai/blog/introducing-devin)은 sandbox 안의 shell, editor, browser로 장시간 작업을 수행하고 진행 상황을 보고하는 상용 서비스다. daemon이나 self-host를 운영하지 않고 환경 세팅과 긴 작업을 managed service로 넘기고 싶다면 맞는다.

Multica는 직접 운영해야 하는 대신 provider와 실행 환경을 고를 수 있다. API key를 내부에 두고 사내 runner에서 실행하거나 여러 CLI agent를 섞고 싶다면 Multica 쪽이 낫다.

### Claude Code GitHub Actions

[Claude Code GitHub Actions](https://github.com/anthropics/claude-code-action)는 GitHub issue/PR의 `@claude` mention이나 workflow trigger로 Claude Code를 실행한다. PR review, issue 구현, 문서 동기화, 정기 유지보수에 맞는다. GitHub Actions runner에서 돌기 때문에 별도 보드 없이 기존 CI/CD 권한 모델을 그대로 쓴다.

여러 provider를 팀원처럼 등록하거나 workspace skill을 공유하거나 squad로 라우팅하는 기능은 없다. GitHub 안에서 Claude를 부르는 것으로 충분하면 이쪽이 더 단순하다.

### Cursor Cloud Agents

[Cursor Cloud Agents](https://cursor.com/docs/cloud-agent)에서는 cloud 환경의 agent가 repo를 clone하고 branch에서 작업한 뒤 결과를 PR이나 diff로 돌려준다. Cursor가 주 IDE인 팀이라면 무거운 작업을 넘기고 완료 후 diff를 확인하는 흐름이 자연스럽다. Claude Code, Codex, Hermes, OpenCode도 함께 쓰는 팀이라면 관리 화면이 갈라지므로, Cursor까지 한 보드에 묶는 Multica가 맞다.

### Cline

[Cline](https://github.com/cline/cline)은 IDE extension, CLI, SDK, Kanban을 갖춘 오픈소스 coding agent다. VS Code에서 diff를 보고 명령 실행을 승인하며 checkpoint로 되돌릴 수 있어, 사람이 붙어서 품질을 관리하기 좋다. Cline Kanban은 카드마다 worktree를 두고 여러 agent를 병렬로 돌린다. 개발자 한 명의 작업 환경으로는 Cline이, 여러 사람과 agent의 작업 배정에는 Multica가 맞는다.

### Aider, Codex CLI, SWE-agent

[Aider](https://github.com/Aider-AI/aider)는 repo map, git commit, test/lint loop를 갖춘 가벼운 터미널 pair programming 도구다. [Codex CLI](https://github.com/openai/codex)는 OpenAI의 로컬 coding agent로, IDE integration, desktop app, Codex Web과 함께 제공된다. 둘 다 팀 보드는 없다. Codex CLI는 Multica의 runtime으로 등록해 함께 쓸 수 있다.

[SWE-agent](https://github.com/SWE-agent/SWE-agent)와 mini-SWE-agent는 GitHub issue를 해결하는 agent를 실험하거나 SWE-bench 계열 연구를 할 때 맞는다. 팀 협업 UI, member role, skill 공유는 다루지 않는다.

## Multica의 장점과 리스크

특정 모델이나 agent에 묶이지 않고 여러 도구를 한 workspace에 올릴 수 있고, issue, comment, assignee, role처럼 팀이 이미 아는 개념으로 agent를 다룬다. 실행이 각 장비에서 일어나고 self-host도 가능해, 서비스 업체의 cloud에서 코드를 실행하는 제품보다 보안팀과 이야기하기 쉬울 수 있다.

도입 전에는 다음을 확인해야 한다.

- 제품 성숙도: 릴리즈가 빠른 만큼 변화도 잦고 open issue가 많다. 핵심 업무 시스템보다 agent 작업을 실험하는 보조 시스템으로 시작하는 편이 맞다.
- 운영 부담: daemon, runtime, local CLI, Git 인증, API key, repo 접근권한, 장비의 절전과 오프라인을 직접 관리해야 한다.
- 라이선스: Apache 2.0에 조건을 더한 자체 [LICENSE](https://raw.githubusercontent.com/multica-ai/multica/main/LICENSE)를 쓴다. 2026년 12월 기준 한 조직 안의 내부 사용은 상용 라이선스가 필요 없지만, 제3자에게 hosted service로 제공하거나 판매하는 제품에 넣으려면 필요하다. UI의 로고와 저작권 표시를 바꾸는 것도 제한된다. 회사 도입 전에는 법무 검토가 필요하다.
- 도구별 기능 차이: session resume, MCP, skill 지원이 도구마다 다르다. 특히 skill이 실제로 적용되는지는 도구별로 시험해야 한다.
- 외부 skill: skill은 agent에게 주는 지시문이고 script나 reference file을 포함할 수 있다. 믿을 수 없는 GitHub repo나 marketplace에서 가져온 skill을 검토 없이 쓰면 안 된다.

## 도입 순서

바로 팀 전체에 깔기보다 작은 실험이 좋다. 내가 쓴다면 이렇게 시작할 것 같다.

1. Cloud quickstart로 개인 workspace를 만든다.
2. Claude Code나 Codex 중 하나만 agent로 등록한다.
3. 중요하지 않은 repo에서 README 수정, 테스트 추가, 작은 bug fix를 맡겨본다.
4. GitHub integration을 붙여 PR auto-link가 잘 되는지 본다.
5. 전용 runner 머신을 하나 붙인다. 반복 작업은 runner에 맡기고 노트북 runtime은 실험용으로 둔다.
6. team workspace를 만들고 member role, private agent, squad를 실험한다.
7. 반복 작업 하나를 skill로 만들어 agent별 품질 차이를 본다.

이 과정에서는 agent의 작업 품질과 함께, 팀이 agent 작업을 추적하고 문제가 생겼을 때 회수할 수 있는지를 확인한다.

## 프로젝트 현황과 외부 반응

GitHub API로 조회한 2026년 5월 22일의 `multica-ai/multica` 상태다.

| 항목 | 값 |
|---|---:|
| Stars | 30.9k |
| Forks | 3.8k |
| Open issues | 659 |
| Contributors | 122 |
| Releases | 74 |
| 생성일 | 2026-01-13 |
| 최근 push | 2026-05-22 |
| 최신 릴리즈 | v0.3.5, 2026-05-21 |

2026년 12월 23일에는 stars가 약 61.4k, 최신 릴리즈가 v0.17.1이다.

영어권에는 [DEV Community 소개글](https://dev.to/arshtechpro/multica-an-open-source-platform-for-managing-ai-coding-agents-like-teammates-2469)이 있고, 중국어권과 대만 블로그에서 특히 활발하게 소개됐다. 여러 글이 “AI 직원 관리 시스템”, “오픈소스 Claude Managed Agents”, “인간 + AI 혼합 팀을 위한 협업 인프라”로 설명한다. 라이선스, 지원 agent, cloud runtime 상태는 글마다 조금씩 다르므로 도입 전에는 [README](https://github.com/multica-ai/multica)와 [공식 문서](https://multica.ai/docs)를 확인하는 편이 안전하다.

## 참고한 자료

- [Multica GitHub repository](https://github.com/multica-ai/multica)
- [Multica docs](https://multica.ai/docs)
- [Multica self-hosting guide](https://raw.githubusercontent.com/multica-ai/multica/main/SELF_HOSTING.md)
- [Multica license](https://raw.githubusercontent.com/multica-ai/multica/main/LICENSE)
- [DEV Community: Multica 소개글](https://dev.to/arshtechpro/multica-an-open-source-platform-for-managing-ai-coding-agents-like-teammates-2469)
- [OpenHands GitHub repository](https://github.com/All-Hands-AI/OpenHands)
- [SWE-agent GitHub repository](https://github.com/SWE-agent/SWE-agent)
- [mini-SWE-agent GitHub repository](https://github.com/SWE-agent/mini-swe-agent)
- [Aider GitHub repository](https://github.com/Aider-AI/aider)
- [Cline GitHub repository](https://github.com/cline/cline)
- [Codex CLI GitHub repository](https://github.com/openai/codex)
- [Claude Code GitHub Actions](https://github.com/anthropics/claude-code-action)
- [Claude Code GitHub Actions docs](https://docs.anthropic.com/en/docs/claude-code/github-actions)
- [Cognition: Introducing Devin](https://www.cognition.ai/blog/introducing-devin)
- [Cursor Cloud Agents docs](https://cursor.com/docs/cloud-agent)
- [GitHub Blog: Copilot coding agent](https://github.blog/news-insights/product-news/github-copilot-meet-the-new-coding-agent/)
- [Vibe Kanban](https://vibekanban.com/)
- [awesome-agent-orchestrators (GitHub)](https://github.com/andyrewlee/awesome-agent-orchestrators)
- [9 Open-Source Agent Orchestrators for AI Coding (Augment Code)](https://www.augmentcode.com/tools/open-source-agent-orchestrators)
- [Best Multi-Agent Coding Tools for Claude Code and Codex (Nimbalyst)](https://nimbalyst.com/blog/best-multi-agent-coding-tools-2026/)
- [2026 Agent Collaboration Platform Guide: Slock, Multica, LobeHub, Orkas (CodePick)](https://codepick.dev/en/guides/agent-collaboration-platforms-2026)
- [Multica docs: 지원 도구](https://multica.ai/docs/providers)
- [Multica docs: daemon과 runtime](https://multica.ai/docs/daemon-runtimes)
- [Multica docs: worktree 관리 도구와 비교](https://multica.ai/docs/compare/worktree-managers)
- [Vibe Kanban: Bloop 폐업 공지](https://www.vibekanban.com/blog/shutdown)
