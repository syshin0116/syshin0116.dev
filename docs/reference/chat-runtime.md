# Chat runtime

The blog is the known corpus for comparing retrieval methods. Search tools and
method identities belong to that evaluation surface. A vector store is a separate
retrieval-method addition, not a prerequisite for this runtime migration.

## Execution

- Aegra owns threads, checkpoints, runs, cancellation, and Agent Protocol v2 delivery.
  Its current streaming implementation consumes LangGraph v3 events. Framework event
  version 3 and wire protocol version 2 are different version numbers.
- Visitors get the six search tools. Signed-in users also get `ls`, `read_file`,
  `write_file`, and `edit_file` for `/memories/`.
- Subagents are off in the chat (`SERVING_SUBAGENTS_ENABLED` in
  [graph.py](../../agent/src/agent/graph.py)). Evaluations turn them on with
  `create_graph(dynamic_subagents_enabled=True)`: Deep Agents then declares read-only
  specialists, and `CodeInterpreterMiddleware(subagents=True)` exposes JavaScript
  `task(...)` so the model can await independent tasks with `Promise.all`.
- Compiled specialists preserve the repository's state isolation and shared run budget.
  Both direct `task` calls and interpreter-dispatched tasks reserve from that same
  budget. Explicit offline evaluation flags keep interpreter and subagent arms separate.
- assistant-ui's `useStreamRuntime` from `@assistant-ui/react-langchain` owns message
  assembly, loading, run submission, stop, and resume through `@langchain/react`.
  `AegraThreadAdapter` only supplies thread-list metadata operations.
- Inspection uses the official channel hook and `ThreadStream.onEvent` for nested
  progress. There is no application SSE transport, message assembler, run polling loop,
  submit nonce, or cancellation credential snapshot.

Exact framework pins live in [agent/pyproject.toml](../../agent/pyproject.toml),
[web/package.json](../../web/package.json), and their lockfiles. The reviewed upstream
schemas and generated bindings live in
[agent-protocol.lock.json](../../protocol/agent-protocol.lock.json).

`@langchain/langgraph-sdk` stays at 1.12.6 and `@langchain/react` at 1.2.6. From SDK
1.12.7, a command that reports `applied_through_seq: 0` holds unknown interrupts until it
sees the root `running` event of its run, and it reads that run id only from LangGraph
Agent Server `synth:<run_id>:` event ids. Aegra (through 0.14.0) always reports 0 and
emits `<run_id>:running:0`, so a live HITL prompt never appears. The browser journey
`uses exact APv2 filters and survives nested HITL rejection/retry` fails on that
upgrade.

## Public boundary

The authenticated SDK client retains identity validation, one bounded token refresh,
and the existing origin restriction. Guest requests retain ownership checks, input
limits, read-only tools, and the shared spend reservation. Native human messages and
the matching thread id are accepted without private correlation metadata. Legacy nonce
pairs remain accepted so the server can be upgraded before existing clients.

Guest stream subscriptions use Aegra's `EventStreamRequest` schema, including native
`values`, `checkpoints`, replay cursors, and namespace filters. The outgoing public
projection exposes root answer messages and reviewed progress. It strips private graph
state, reasoning, arbitrary tool arguments/results, and unreviewed custom events.
Checkpoint tasks preserve only matching, sanitized root interrupt identities.

Aegra can emit a nested copy of a root interrupt before suppressing its duplicate.
The guest projection publishes a schema-valid copy at the public root; a resume still
has to match the authoritative root checkpoint id. Unreviewed nested payloads are
ignored. The UI sends an explicit interrupt id on retries through the official API.

## UI and evaluation detail

The chat shows the query, search method, elapsed time, and linked sources. Fingerprints,
implementation ids, corpus revisions, and truncation bookkeeping stay in inspection
contracts and evaluation records. They identify which experiment produced a result;
they do not help a visitor read an answer.

Conversation editing, forks, regeneration, and deletion stay unavailable until the
server supports their required persistence semantics. No controls for configuring
specialist inventories or orchestration graphs are added.

## References

- [Deep Agents dynamic subagents](https://docs.langchain.com/oss/python/deepagents/dynamic-subagents)
- [Aegra streaming](https://docs.aegra.dev/guides/streaming)
- [assistant-ui LangChain runtime](https://www.assistant-ui.com/docs/runtimes/langchain)
