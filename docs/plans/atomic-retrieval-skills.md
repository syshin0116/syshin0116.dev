---
title: "Plan: atomic retrieval tools composed by skills, evaluated by trajectory"
description: >
  Split the agent's retrieval tools into single-purpose primitives, move the choice of
  how to combine them into intent-specific skills, and add a trajectory evaluation so a
  skill change is measured the same way a retrieval-method change is.
when_to_read: >
  Before renaming or adding an agent tool, before writing or changing a skill under
  agent/skills/, or before building an agent-level (not retriever-level) evaluation.
tags: [plan, retrieval, skills, evaluation, deepagents]
status: draft
updated: "2026-12-17"
owners: ["@syshin0116"]
refs:
  - ../adr/0008-chatbot-is-a-rag-evaluation-testbed.md
  - ../reference/retrieval-methods.md
  - ../adr/0006-public-anonymous-chat-access.md
  - rag-restack.md
template: plan
---

# Plan: atomic retrieval tools composed by skills, evaluated by trajectory

> **Status: draft for owner review.** Packet 1 (the trajectory set and runner) is
> implemented and has a first baseline below. No tool or skill has changed yet.

## Why

[ADR-0008](../adr/0008-chatbot-is-a-rag-evaluation-testbed.md) makes retrieval methods
the experimental variable. The harness compares them at the retriever level. It does not
measure the other half of a RAG answer: which tools the agent calls, in what order, and
whether that path found the right posts. That half is decided today by one fixed
workflow, so it cannot be varied or compared.

What the code does now (2026-12-17, `origin/main`):

- Six tools in `agent/src/agent/tools.py`. Most are already single-purpose, but
  `semantic_search` runs whatever method the server configured, which is BM25 by
  default. The model picks tools by name, so the name misleads the choice it is meant to
  inform.
- One skill, `agent/skills/blog-retrieval/SKILL.md`, which lists the six tools in a fixed
  order. It covers every intent the same way.
- Guests get no skills. `GUEST_SYSTEM_PROMPT` in `agent/src/agent/prompts.py` hard-codes
  the same six-step order, and `SkillsMiddleware` gets `sources=[]` for guests
  (`agent/src/agent/graph.py`). Most real traffic is guest traffic.
- Two Production traces from 2026-12-17 show the effect. "최근에 쓴 글 3개" called only
  `list_posts`. "LangGraph checkpointer나 interrupt 다룬 글" made five model calls and ran
  `keyword_search` twice, `semantic_search` twice and `read_post` twice. Both answered,
  but nothing records whether a different path would have been cheaper or found more.

## Target shape

Two experimental axes that stay independent:

| Axis | What varies | Who chooses | Compared by |
|---|---|---|---|
| Retrieval method | BM25, field-weighted, char n-gram, dense, RRF | Server config (registry) | Existing retriever harness |
| Composition | Which primitives run, in what order, when to stop | Skill | New trajectory evaluation |

### Primitives

The published corpus is not mounted as files today. The backend routes only `/skills/`
(read-only) and, for the owner, `/memories/`; the skill tells the model never to use file
tools for posts. The reason is that `content/` holds drafts and private posts, and the
serving snapshot in `agent/.index` is the only checksum-verified published set.

The change is to mount that snapshot, not `content/`, as a read-only `/blog/` route, so
the deepagents file tools become the general-purpose primitives, and keep only the tools
a filesystem cannot express:

| Tool | Source | Does |
|---|---|---|
| `ls`, `glob`, `grep`, `read_file` | deepagents, over read-only `/blog/` | Browse, match paths, literal and regex search, read |
| `ranked_search` | replaces `semantic_search` and `keyword_search` | Ranked search with the server's active method; output names the method id |
| `filter_posts` | replaces `metadata_filter` and `list_posts` | Frontmatter tags, category, date range, newest first |
| `linked_posts` | replaces `graph_traverse` | Wikilink neighbours of a known post |

The mount has to be read-only for every caller and must expose only snapshot entries, so
a path that `grep` returns is always a published post. Guests get the same read-only
mount; this needs the ADR-0006 review listed below.

The comparison "file tools only" against "file tools plus `ranked_search`" is itself an
evaluation arm: it measures agentic grep search against BM25 retrieval on the same items.

### Skills

Each skill is a short `SKILL.md` that states when it applies, the steps, and when to
stop. Candidate set, to be trimmed by what the evaluation shows:

| Skill | Intent | Composition |
|---|---|---|
| `find-post` | A specific post the user half-remembers | `grep` on the distinctive term, then `ranked_search`; read only the top hit |
| `survey-topic` | "What has he written about X" | `ranked_search` with the user's words and a Korean/English rewrite, `filter_posts` if a tag fits, read the top two or three |
| `recent-activity` | Recent or dated questions | `filter_posts` with dates from the prompt's current date; no ranked search |
| `trace-error` | An error message or symbol | `grep` on the literal string first, `ranked_search` only if empty |
| `compare-posts` | Two topics or posts side by side | One retrieval per side, read both, answer per side |

### Self-improvement loop

The agent should improve its own skills and memory, with every change measured before it
is served. deepagents already supports the storage side: `memory=[...]` loads memory
files into each run, and skills can live in a `StoreBackend`. The current graph passes
neither, so `/memories/` is written but never read back, and skills are fixed files.

| Step | Mechanism |
|---|---|
| Remember | Owner runs load `/memories/AGENTS.md` through `memory=`. Guests stay stateless |
| Observe | LangSmith traces plus per-item trajectory results show failed or costly paths |
| Propose | A scheduled reflection run reads failing trajectories and writes candidate skill or memory edits to a proposals area, never to the served skills |
| Gate | The candidate runs against the trajectory set; it is promoted only when recall does not drop and cost or a failing item improves |
| Promote | The promoted skill lands as a commit through a PR, so every served skill version is in git and every result is reproducible ([ADR-0008](../adr/0008-chatbot-is-a-rag-evaluation-testbed.md)) |

Live self-editing of served skills is out of scope: it would make results irreproducible
and give a guest prompt a path to change behaviour for other visitors.

## Evaluation first

### Data

`eval/querysets/agent-trajectory-v1.seed.json`. It carries a label status but no content
checksum: expected posts are checked against the served catalog at run time instead,
and the result records the corpus fingerprint. Each item:

- `query`, and the `intent` it is meant to exercise (one of the skills above);
- `expected_doc_ids` with their source: known-item items reuse
  `known-item-alias-v1` qrels; topic items reuse `topic-smoke-v1` once owner-reviewed;
  recent items are derived from frontmatter dates;
- `constraints`: tools that must or must not appear, and a maximum tool-call count.

Production traces are a candidate source, not labels. A trace becomes an item only after
the owner writes its expected posts.

### Metrics

Per item and per run, written to a local results JSON (`eval/results/`, not committed);
LangSmith experiments are a viewer, not the record.

- cited-post recall against `expected_doc_ids`, and whether every cited path exists;
- constraint pass rate (required tools present, forbidden tools absent);
- tool calls, model calls, input and output tokens, wall time;
- which skill the agent loaded, when skills are enabled.

### Runner

A runner that drives the compiled graph with the guest model and budget, one fresh thread
per item, and reads the trajectory from the graph's own messages rather than from
LangSmith. Runs cost provider money, so the default is a small smoke subset and a full run
is owner-triggered, like the existing capability runner.

## Baseline (2026-12-17)

`agent-trajectory-v1.seed.json`, 20 items, `gpt-6-luna` on both arms, BM25 serving
method, corpus fingerprint `sha256:896b2e88...`. Labels are seeds, so these numbers guide
the next packets and are not publishable results.

| Arm | Cited recall | Retrieved recall | Tool calls / item | Input tokens / item | Errors | Constraint pass |
|---|---|---|---|---|---|---|
| guest (fixed prompt order, no skills) | 0.97 | 0.97 | 3.0 | 17.0k | 1 | 1.00 |
| owner (`blog-retrieval` skill, file tools) | 0.89 | 0.98 | 4.6 | 28.0k | 0 | 0.80 |

What the runs showed:

- The owner arm opens the skill with `read_file` on every item, then runs
  `semantic_search` and `keyword_search` in the same order whatever the intent. One fixed
  skill costs 1.6 times the input tokens of the guest prompt and does not raise recall.
- The guest run for `compare-docling-marker` ended with `RunBudgetExceededError` before
  answering: reading two full posts exhausts the guest input budget. Comparison questions
  can fail for visitors today.
- One owner answer linked `Tools/Docker Compose에서 ...`, a path that does not exist; the
  post is under `Tools/Docker/`. `unknown_citations` records such broken links.
- Owner comparison items read four or five posts where two would answer.

## Work packets

1. **Trajectory query set and runner.** Done: `eval/querysets/agent-trajectory-v1.seed.json`,
   `eval/src/blogeval/trajectory.py`, `blogeval trajectory`. Remaining: owner review of the
   seed labels.
2. **Read-only `/blog/` mount and primitive tools.** Files: `agent/src/agent/tools.py`,
   `graph.py`, `prompts.py`, `public_wire.py`, inspection, `web/tests/browser/fixture/`.
   Done when only snapshot posts are visible under `/blog/`, writes are denied for every
   caller, the baseline rerun shows no recall loss, and guest wire contract tests pass.
3. **Intent skills for the owner path.** Files: `agent/skills/`. Done when each skill has
   items in the query set and its intent's recall or cost improves over the baseline, or
   the skill is dropped with the result recorded.
4. **Skills for guests.** Needs the decision below first. Done when guests load the same
   skills through a read-only backend and the public-access security tests still pass.
5. **Memory loading and the reflection loop.** Files: `graph.py`, a reflection runner in
   `eval/`. Done when owner runs read `/memories/AGENTS.md`, one reflection run produces a
   candidate that the gate either promotes through a PR or rejects with its result.

## Open decisions

- Whether guests may load skills and read the `/blog/` mount, and through which backend. This touches the boundary in
  [ADR-0006](../adr/0006-public-anonymous-chat-access.md).
- Whether `ranked_search` should accept an optional method id for owner runs, which would
  let one trajectory compare methods directly, or stay server-selected only.
- Item count for the first query set. Twenty to thirty items across five intents keeps a
  full guest-model run within one day's guest budget; this needs a measured cost per item.
