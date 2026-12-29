type JsonRecord = Record<string, unknown>

interface ThreadRow {
  thread_id: string
  metadata: JsonRecord
  created_at: string
  updated_at: string
  state_updated_at: string
  status: "idle" | "busy" | "interrupted"
  messages: JsonRecord[]
}

interface RunRow {
  run_id: string
  thread_id: string
  status:
    | "pending"
    | "running"
    | "error"
    | "success"
    | "timeout"
    | "interrupted"
  metadata: JsonRecord
}

interface Subscriber {
  body: JsonRecord
  controller: ReadableStreamDefaultController<Uint8Array>
  closed: boolean
  id: number
  threadId: string
}

interface MessageIdMapping {
  clientId: string
  projectedId: string
  storedId: string
}

// Mirrors _GUEST_STREAM_IDENTITY_LIMIT in agent/src/agent/http.py. Production answered
// with 429 past this many open SSE responses, and the SDK then never rendered the answer.
const GUEST_STREAM_LIMIT = 4

interface FixtureState {
  cancellations: Array<{ runId: string; threadId: string }>
  commands: JsonRecord[]
  errors: string[]
  events: Array<{ threadId: string; event: JsonRecord; audience: "all" | "content" | "watcher" }>
  messageIdMappings: MessageIdMapping[]
  nextRun: number
  nextSequence: number
  nextStoredMessage: number
  maxOpenStreams: number
  nextSubscriber: number
  renameAttempts: number
  streamRejections: number
  reconnectDisconnects: number
  responses: JsonRecord[]
  scenario:
    | "cancel-auth-failure"
    | "default"
    | "delayed-replay"
    | "load-error"
    | "public-root-interrupt"
    | "reconnect"
    | "stale-source"
  stateRequests: Array<{
    authorization: boolean
    interrupted: boolean
    threadId: string
  }>
  staleSourceDeliveries: number
  streamSubscriptions: Array<{
    authorization: boolean
    body: JsonRecord
    threadId: string
  }>
  subscribers: Map<number, Subscriber>
  threads: Map<string, ThreadRow>
  runs: Map<string, RunRow[]>
}

const encoder = new TextEncoder()
const browserOrigin = "http://127.0.0.1:3128"
const publicRootInterruptId = "0123456789abcdef0123456789abcdef"
const corsHeaders = {
  "access-control-allow-headers": "authorization, content-type, prefer",
  "access-control-allow-methods": "GET, POST, PATCH, OPTIONS",
  "access-control-allow-origin": browserOrigin,
  "access-control-expose-headers": "content-location",
}

function fixtureThread(): ThreadRow {
  const now = new Date().toISOString()
  return {
    thread_id: "browser-thread-1",
    metadata: {
      archived: false,
      graph_id: "agent",
      title: "브라우저 테스트 대화",
      title_status: "manual",
    },
    created_at: now,
    updated_at: now,
    state_updated_at: now,
    status: "idle",
    messages: [],
  }
}

function resetState(
  scenario: FixtureState["scenario"] = "default"
): FixtureState {
  const thread = fixtureThread()
  return {
    cancellations: [],
    commands: [],
    errors: [],
    events: [],
    messageIdMappings: [],
    nextRun: 1,
    nextSequence: 1,
    nextStoredMessage: 1,
    maxOpenStreams: 0,
    nextSubscriber: 1,
    renameAttempts: 0,
    streamRejections: 0,
    reconnectDisconnects: 0,
    responses: [],
    scenario,
    stateRequests: [],
    staleSourceDeliveries: 0,
    streamSubscriptions: [],
    subscribers: new Map(),
    threads: new Map([[thread.thread_id, thread]]),
    runs: new Map([[thread.thread_id, []]]),
  }
}

let state = resetState()

function responseJson(body: unknown, status = 200): Response {
  return Response.json(body, {
    status,
    headers: corsHeaders,
  })
}

function emptyResponse(status = 204): Response {
  return new Response(null, {
    status,
    headers: corsHeaders,
  })
}

function channelFor(event: JsonRecord): string | undefined {
  if (event.method === "input.requested") return "input"
  return typeof event.method === "string" ? event.method : undefined
}

function namespaceFor(event: JsonRecord): string[] {
  const params = event.params
  if (
    params &&
    typeof params === "object" &&
    !Array.isArray(params) &&
    Array.isArray((params as JsonRecord).namespace)
  ) {
    return (params as JsonRecord).namespace as string[]
  }
  return []
}

function subscriberMatches(
  subscriber: Subscriber,
  event: JsonRecord,
  audience: "all" | "content" | "watcher" = "all"
): boolean {
  const channels = subscriber.body.channels
  const channel = channelFor(event)
  if (!Array.isArray(channels) || !channel || !channels.includes(channel)) {
    return false
  }
  const isWatcher = channels.length === 2 && channels[0] === "lifecycle" &&
    channels[1] === "input" && subscriber.body.namespaces === undefined &&
    subscriber.body.depth === undefined
  if ((audience === "watcher" && !isWatcher) || (audience === "content" && isWatcher)) return false
  const namespaces = subscriber.body.namespaces
  if (namespaces === undefined) return true
  if (!Array.isArray(namespaces)) return false
  const namespace = namespaceFor(event)
  const depth = typeof subscriber.body.depth === "number" ? subscriber.body.depth : undefined
  return namespaces.some((prefix) => Array.isArray(prefix) &&
    prefix.length <= namespace.length &&
    prefix.every((part, index) => namespace[index] === part) &&
    (depth === undefined || namespace.length - prefix.length <= depth))
}

function writeEvent(
  subscriber: Subscriber,
  event: JsonRecord
): boolean {
  if (subscriber.closed) return false
  try {
    subscriber.controller.enqueue(
      encoder.encode(`data: ${JSON.stringify(event)}\n\n`)
    )
    return true
  } catch {
    subscriber.closed = true
    state.subscribers.delete(subscriber.id)
    return false
  }
}

function emit(
  threadId: string,
  event: JsonRecord,
  audience: "all" | "content" | "watcher" = "all"
): number {
  state.events.push({ threadId, event, audience })
  let deliveries = 0
  for (const subscriber of state.subscribers.values()) {
    if (
      subscriber.threadId !== threadId ||
      !subscriberMatches(subscriber, event, audience)
    ) {
      continue
    }
    if (writeEvent(subscriber, event)) deliveries += 1
  }
  return deliveries
}

function protocolEvent(
  method: string,
  namespace: string[],
  data: JsonRecord,
  sequence = state.nextSequence++,
  runId?: string
): JsonRecord {
  const rootRunning =
    runId !== undefined &&
    method === "lifecycle" &&
    namespace.length === 0 &&
    data.event === "running"
  return {
    type: "event",
    event_id:
      runId === undefined
        ? `browser-event-${sequence}`
        : rootRunning
          ? `${runId}:running:0`
          : `${runId}_event_${sequence}:0`,
    seq: sequence,
    method,
    params: {
      namespace,
      timestamp: Date.now(),
      data,
    },
  }
}

async function waitForStreams(threadId: string, requireWatcher = true): Promise<void> {
  for (let attempt = 0; attempt < 2_000; attempt += 1) {
    const streams = [...state.subscribers.values()].filter(
      (subscriber) => subscriber.threadId === threadId && !subscriber.closed
    )
    if (streams.some((stream) => Array.isArray(stream.body.channels) && stream.body.channels.includes("messages")) &&
        (!requireWatcher || streams.some((stream) => stream.body.namespaces === undefined))) return
    await Bun.sleep(5)
  }
  throw new Error("browser fixture streams were not opened")
}

function messageEvents(
  runId: string,
  text = "브라우저 fixture 응답이 완료되었습니다.",
  messageId = `browser-answer-${state.nextSequence}`,
  role: "ai" | "human" = "ai"
): JsonRecord[] {
  return [
    protocolEvent("messages", [], {
      event: "message-start",
      role,
      id: messageId,
    }, undefined, runId),
    protocolEvent("messages", [], {
      event: "content-block-start",
      index: 0,
      content: { type: "text", text: "" },
    }, undefined, runId),
    protocolEvent("messages", [], {
      event: "content-block-delta",
      index: 0,
      delta: {
        type: "text-delta",
        text,
      },
    }, undefined, runId),
    protocolEvent("messages", [], {
      event: "content-block-finish",
      index: 0,
      content: {
        type: "text",
        text,
      },
    }, undefined, runId),
    protocolEvent("messages", [], {
      event: "message-finish",
    }, undefined, runId),
  ]
}

async function emitDelayedReplayThenInitial(
  threadId: string,
  run: RunRow
): Promise<void> {
  const staleRunId = "browser-stale-run"
  await waitForStreams(threadId)
  await Bun.sleep(300)
  emit(
    threadId,
    protocolEvent(
      "lifecycle",
      [],
      { event: "running", graph_name: "agent" },
      undefined,
      staleRunId
    )
  )
  for (const event of messageEvents(
    staleRunId,
    "STALE_BROWSER_HISTORY_MUST_NOT_RENDER",
    "stale-browser-answer"
  )) {
    emit(threadId, event)
  }
  emit(
    threadId,
    protocolEvent(
      "lifecycle",
      [],
      { event: "completed", graph_name: "agent" },
      undefined,
      staleRunId
    )
  )
  emit(threadId, protocolEvent("values", [], { messages: [{
    type: "ai", id: "stale-browser-answer", content: "STALE_BROWSER_HISTORY_MUST_NOT_RENDER",
  }] }, undefined, staleRunId))
  await Bun.sleep(50)
  await emitInitialRun(threadId, run)
}

async function emitStaleSourceFailure(
  threadId: string,
  run: RunRow
): Promise<void> {
  await waitForStreams(threadId)
  emit(
    threadId,
    protocolEvent(
      "lifecycle",
      [],
      { event: "running", graph_name: "agent" },
      undefined,
      run.run_id
    )
  )
  await Bun.sleep(80)
  state.staleSourceDeliveries += emit(
    threadId,
    protocolEvent(
      "lifecycle",
      ["nested_subgraph:stale-source"],
      { event: "running", graph_name: "nested" },
      undefined,
      run.run_id
    ),
    "watcher"
  )
  state.staleSourceDeliveries += emit(
    threadId,
    protocolEvent(
      "lifecycle",
      [],
      {
        event: "failed",
        graph_name: "agent",
        error: "PRIVATE_STALE_SOURCE_ERROR",
      },
      undefined,
      run.run_id
    )
  )
  run.status = "error"
}

async function emitInitialRun(threadId: string, run: RunRow): Promise<void> {
  await waitForStreams(threadId)
  emit(
    threadId,
    protocolEvent("lifecycle", [], {
      event: "running",
      graph_name: "agent",
    }, undefined, run.run_id)
  )
  emit(
    threadId,
    protocolEvent("lifecycle", ["nested_subgraph:browser-task"], {
      event: "running",
      graph_name: "nested",
    }, undefined, run.run_id),
    "watcher"
  )
  emit(threadId, protocolEvent("values", [], threadState(threadId).values as JsonRecord, undefined, run.run_id))
  const nestedInput = protocolEvent(
    "input.requested",
    ["nested_subgraph:browser-task"],
    {
      interrupt_id: "browser-interrupt-1",
      payload: {
        schema: "syshin.rag.interrupt.v1",
        kind: "approval",
        title: "브라우저 검색 승인",
        prompt: "브라우저 fixture 검색을 계속할까요?",
        input_hint: "수정할 내용을 입력해 재개",
      },
    },
    undefined,
    run.run_id
  )
  const rootInterrupted = protocolEvent(
    "lifecycle",
    [],
    {
      event: "interrupted",
      graph_name: "agent",
    },
    undefined,
    run.run_id
  )
  // Deliberately deliver the terminal over the root content SSE before the
  // earlier nested input reaches the independent SDK watcher SSE.
  emit(threadId, rootInterrupted, "content")
  await Bun.sleep(40)
  emit(threadId, nestedInput, "watcher")
  emit(
    threadId,
    protocolEvent("lifecycle", ["nested_subgraph:browser-task"], {
      event: "interrupted",
      graph_name: "nested",
    }, undefined, run.run_id),
    "watcher"
  )
  emit(threadId, rootInterrupted, "watcher")
  run.status = "interrupted"
  const thread = state.threads.get(threadId)
  if (thread) thread.status = "interrupted"
}

async function emitPublicRootStateFallback(
  threadId: string,
  run: RunRow
): Promise<void> {
  await waitForStreams(threadId)
  emit(
    threadId,
    protocolEvent(
      "lifecycle",
      [],
      {
        event: "running",
        graph_name: "agent",
      },
      undefined,
      run.run_id
    )
  )
  const mapping = state.messageIdMappings.at(-1)
  const thread = state.threads.get(threadId)
  const storedMessage = thread?.messages.find(
    (message) => message.id === mapping?.storedId
  )
  if (
    mapping &&
    storedMessage &&
    (typeof storedMessage.content === "string" ||
      Array.isArray(storedMessage.content))
  ) {
    const text =
      typeof storedMessage.content === "string"
        ? storedMessage.content
        : storedMessage.content
            .map((part) =>
              part &&
              typeof part === "object" &&
              !Array.isArray(part) &&
              typeof (part as JsonRecord).text === "string"
                ? ((part as JsonRecord).text as string)
                : ""
            )
            .join("")
    for (const event of messageEvents(
      run.run_id,
      text,
      mapping.projectedId,
      "human"
    )) {
      emit(threadId, event)
    }
  }
  emit(threadId, protocolEvent("input.requested", [], {
    interrupt_id: publicRootInterruptId,
    payload: {
      schema: "syshin.rag.interrupt.v1", kind: "approval",
      title: "공개 검색 승인", prompt: "공개 fixture 검색을 계속할까요?",
      input_hint: "응답을 입력해 재개",
    },
  }, undefined, run.run_id))
  emit(
    threadId,
    protocolEvent(
      "lifecycle",
      [],
      {
        event: "interrupted",
        graph_name: "agent",
      },
      undefined,
      run.run_id
    )
  )
  run.status = "interrupted"
  if (thread) thread.status = "interrupted"
}

/**
 * Stream one tool call per model step, as the search agent does. The guest wire
 * keeps the steps in state but blanks the tool results.
 */
async function emitSearchSteps(
  threadId: string, run: RunRow, { steps, guest }: { steps: number; guest: boolean }
): Promise<void> {
  const thread = state.threads.get(threadId)
  const send = (method: string, data: JsonRecord) =>
    emit(threadId, protocolEvent(method, [], data, undefined, run.run_id))
  for (let step = 1; step <= steps; step += 1) {
    const id = `step-${step}-${run.run_id}`
    const messageId = `browser-${id}`
    const call = { id, name: "read_post", args: {} }
    send("messages", { event: "message-start", id: messageId, role: "ai" })
    send("messages", {
      event: "content-block-start", index: 0, content: { type: "tool_call_chunk", ...call, args: "" },
    })
    await Bun.sleep(80)
    send("messages", {
      event: "content-block-finish", index: 0, content: { type: "tool_call", ...call },
    })
    send("messages", { event: "message-finish", reason: "tool_use" })
    send("tools", { event: "tool-started", tool_call_id: id, tool_name: "read_post", input: {} })
    if (thread) {
      thread.messages = [...thread.messages, { id: messageId, type: "ai", content: "", tool_calls: [call] }]
    }
    send("values", threadState(threadId).values as JsonRecord)
    await Bun.sleep(120)
    send("tools", { event: "tool-finished", tool_call_id: id, output: guest ? null : "본문" })
    if (thread) {
      thread.messages = [...thread.messages, { id: `result-${id}`, type: "tool", tool_call_id: id, content: guest ? "" : "본문" }]
    }
    send("values", threadState(threadId).values as JsonRecord)
    await Bun.sleep(80)
  }
}

async function emitCompletedRun(
  threadId: string,
  run: RunRow,
  delayMs = 0,
  showTools = false,
  answerText = "브라우저 fixture 응답이 완료되었습니다.",
  search?: { steps: number; guest: boolean }
): Promise<void> {
  await waitForStreams(threadId, false)
  // Let the command acknowledgement arrive before the simulated model response.
  await Bun.sleep(50)
  emit(
    threadId,
    protocolEvent("lifecycle", [], {
      event: "running",
      graph_name: "agent",
    }, undefined, run.run_id)
  )
  emit(
    threadId,
    protocolEvent("lifecycle", ["nested_subgraph:browser-task"], {
      event: "running",
      graph_name: "nested",
    }, undefined, run.run_id),
    "watcher"
  )
  if (showTools) {
    const taskId = `task-${run.run_id}`
    const toolId = `search-${run.run_id}`
    emit(threadId, protocolEvent("tools", [], {
      event: "tool-started", tool_call_id: taskId, tool_name: "task",
      input: { subagent_type: "researcher", description: "관련 글을 찾아 요약합니다." },
    }, undefined, run.run_id))
    await Bun.sleep(200)
    emit(threadId, protocolEvent("tools", [`tools:${taskId}`], {
      event: "tool-started", tool_call_id: toolId, tool_name: "semantic_search", input: { query: "LangGraph" },
    }, undefined, run.run_id))
    await Bun.sleep(1500)
    emit(threadId, protocolEvent("tools", [`tools:${taskId}`], {
      event: "tool-finished", tool_call_id: toolId, output: "관련 글 2개를 찾았습니다.",
    }, undefined, run.run_id))
    emit(threadId, protocolEvent("tools", [], {
      event: "tool-finished", tool_call_id: taskId, output: "검색 완료",
    }, undefined, run.run_id))
  }
  if (search) await emitSearchSteps(threadId, run, search)
  if (delayMs) await Bun.sleep(delayMs)
  const answerId = `browser-answer-${run.run_id}`
  for (const [index, event] of messageEvents(run.run_id, answerText, answerId).entries()) {
    emit(threadId, event)
    if (index === 2 && answerText.includes("![")) await Bun.sleep(2500)
  }
  emit(
    threadId,
    protocolEvent("lifecycle", ["nested_subgraph:browser-task"], {
      event: "completed",
      graph_name: "nested",
    }, undefined, run.run_id),
    "watcher"
  )
  run.status = "success"
  const thread = state.threads.get(threadId)
  if (thread) {
    thread.status = "idle"
    thread.messages = [
      ...thread.messages,
      {
        id: answerId,
        role: "assistant",
        content: [
          {
            type: "text",
            text: answerText,
          },
        ],
      },
    ]
  }
  emit(threadId, protocolEvent("values", [], threadState(threadId).values as JsonRecord, undefined, run.run_id))
  emit(
    threadId,
    protocolEvent("lifecycle", [], {
      event: "completed",
      graph_name: "agent",
    }, undefined, run.run_id)
  )
}

function newRun(threadId: string, metadata: JsonRecord): RunRow {
  const run: RunRow = {
    run_id: `browser-run-${state.nextRun++}`,
    thread_id: threadId,
    status: "running",
    metadata,
  }
  const runs = state.runs.get(threadId) ?? []
  runs.push(run)
  state.runs.set(threadId, runs)
  const thread = state.threads.get(threadId)
  if (thread) thread.status = "busy"
  return run
}

function capturePublicGuestMessage(
  threadId: string,
  params: JsonRecord
): void {
  const input = params.input
  if (!input || typeof input !== "object" || Array.isArray(input)) return
  const messages = (input as JsonRecord).messages
  if (!Array.isArray(messages) || messages.length !== 1) return
  const message = messages[0]
  if (!message || typeof message !== "object" || Array.isArray(message)) {
    return
  }
  const record = message as JsonRecord
  if (typeof record.id !== "string") return
  if (state.scenario !== "public-root-interrupt") {
    state.threads.get(threadId)?.messages.push({ ...record, role: "user" })
    return
  }
  const storedId = `guest-user:${record.id}:${state.nextStoredMessage
    .toString(16)
    .padStart(32, "0")}`
  state.nextStoredMessage += 1
  state.messageIdMappings.push({
    clientId: record.id,
    projectedId: record.id,
    storedId,
  })
  const thread = state.threads.get(threadId)
  if (thread) {
    thread.messages = [
      {
        ...record,
        id: storedId,
        role: "user",
      },
    ]
  }
}

function threadState(threadId: string): JsonRecord {
  const thread = state.threads.get(threadId)
  const publicInterrupts =
    state.scenario === "public-root-interrupt" &&
    thread?.status === "interrupted"
      ? [
          {
            id: publicRootInterruptId,
            ns: [],
            resumable: true,
            when: "during",
            value: {
              schema: "syshin.rag.interrupt.v1",
              kind: "approval",
              title: "공개 검색 승인",
              prompt: "공개 fixture 검색을 계속할까요?",
              input_hint: "응답을 입력해 재개",
            },
          },
        ]
      : []
  const messages = (thread?.messages ?? []).map((message) => {
    if (state.scenario !== "public-root-interrupt") return message
    const mapping = state.messageIdMappings.find(
      (candidate) => candidate.storedId === message.id
    )
    return mapping ? { ...message, id: mapping.projectedId } : message
  })
  return {
    values: { messages },
    next: [],
    checkpoint: {
      thread_id: threadId,
      checkpoint_ns: "",
      checkpoint_id: "browser-checkpoint-1",
      checkpoint_map: null,
    },
    metadata: {},
    created_at: new Date().toISOString(),
    parent_checkpoint: null,
    tasks: publicInterrupts.length ? [{
      id: "public-task", name: "agent", interrupts: publicInterrupts,
      checkpoint: null, state: null, result: null, error: null,
    }] : [],
    interrupts: publicInterrupts,
  }
}

async function jsonBody(request: Request): Promise<JsonRecord> {
  const value = (await request.json()) as unknown
  return value && typeof value === "object" && !Array.isArray(value)
    ? (value as JsonRecord)
    : {}
}

function publicState(): JsonRecord {
  return {
    cancellations: state.cancellations,
    commands: state.commands,
    errors: state.errors,
    maxOpenStreams: state.maxOpenStreams,
    streamRejections: state.streamRejections,
    messageIdMappings: state.messageIdMappings,
    renameAttempts: state.renameAttempts,
    reconnectDisconnects: state.reconnectDisconnects,
    responses: state.responses,
    revision: process.env.GITHUB_SHA ?? "local",
    scenario: state.scenario,
    stateRequests: state.stateRequests,
    staleSourceDeliveries: state.staleSourceDeliveries,
    streamSubscriptions: state.streamSubscriptions,
  }
}

const server = Bun.serve({
  hostname: "127.0.0.1",
  idleTimeout: 0,
  port: 3130,
  async fetch(request) {
    const url = new URL(request.url)
    if (request.method === "OPTIONS") return emptyResponse()
    // The chat mount warms the agent before the first question; the real service
    // answers this from Cloud Run's startup probe path.
    if (url.pathname === "/ready" && request.method === "GET") {
      return emptyResponse()
    }
    if (url.pathname === "/__fixture/state" && request.method === "GET") {
      return responseJson(publicState())
    }
    if (url.pathname === "/__fixture/reset" && request.method === "POST") {
      const body = await jsonBody(request)
      state = resetState(
        body.scenario === "cancel-auth-failure" ||
          body.scenario === "delayed-replay" ||
          body.scenario === "load-error" ||
          body.scenario === "public-root-interrupt" ||
          body.scenario === "reconnect" ||
          body.scenario === "stale-source"
          ? body.scenario
          : "default"
      )
      return responseJson(publicState())
    }
    if (url.pathname === "/threads/search" && request.method === "POST") {
      return responseJson([...state.threads.values()])
    }
    if (url.pathname === "/threads" && request.method === "POST") {
      const body = await jsonBody(request)
      const threadId =
        typeof body.thread_id === "string"
          ? body.thread_id
          : `browser-thread-${state.threads.size + 1}`
      const now = new Date().toISOString()
      const row: ThreadRow = {
        thread_id: threadId,
        metadata:
          body.metadata &&
          typeof body.metadata === "object" &&
          !Array.isArray(body.metadata)
            ? (body.metadata as JsonRecord)
            : {},
        created_at: now,
        updated_at: now,
        state_updated_at: now,
        status: "idle",
        messages: [],
      }
      state.threads.set(threadId, row)
      state.runs.set(threadId, [])
      return responseJson(row)
    }

    const streamMatch =
      /^\/threads\/([^/]+)\/stream\/events$/.exec(url.pathname)
    if (streamMatch && request.method === "POST") {
      const threadId = streamMatch[1]!
      const body = await jsonBody(request)
      state.streamSubscriptions.push({
        authorization: request.headers
          .get("authorization")
          ?.startsWith("Bearer ") === true,
        body,
        threadId,
      })
      if (
        state.scenario === "reconnect" &&
        state.reconnectDisconnects === 0 &&
        Array.isArray(body.namespaces)
      ) {
        state.reconnectDisconnects += 1
        return responseJson({ error: "temporary stream failure" }, 503)
      }
      if (state.subscribers.size >= GUEST_STREAM_LIMIT) {
        state.streamRejections += 1
        return new Response(
          JSON.stringify({ error: "rate_limited", message: "Guest stream concurrency limit exceeded" }),
          { status: 429, headers: { ...corsHeaders, "content-type": "application/json", "retry-after": "1" } }
        )
      }
      const id = state.nextSubscriber++
      let subscriber: Subscriber
      const stream = new ReadableStream<Uint8Array>({
        start(controller) {
          subscriber = {
            body,
            controller,
            closed: false,
            id,
            threadId,
          }
          state.subscribers.set(id, subscriber)
          state.maxOpenStreams = Math.max(state.maxOpenStreams, state.subscribers.size)
          controller.enqueue(encoder.encode(": ready\n\n"))
          // Aegra replays matching events when the SDK replaces a subscription.
          const since = typeof body.since === "number" ? body.since : 0
          for (const recorded of state.events) {
            if (recorded.threadId === threadId && Number(recorded.event.seq) > since &&
                subscriberMatches(subscriber, recorded.event, recorded.audience)) {
              writeEvent(subscriber, recorded.event)
            }
          }
          request.signal.addEventListener(
            "abort",
            () => {
              subscriber.closed = true
              state.subscribers.delete(id)
              try {
                controller.close()
              } catch {
                // The browser may already have closed the response body.
              }
            },
            { once: true }
          )
        },
        cancel() {
          const current = state.subscribers.get(id)
          if (current) current.closed = true
          state.subscribers.delete(id)
        },
      })
      return new Response(stream, {
        headers: {
          ...corsHeaders,
          "cache-control": "no-cache, no-transform",
          connection: "keep-alive",
          "content-type": "text/event-stream",
        },
      })
    }

    const commandsMatch =
      /^\/threads\/([^/]+)\/commands$/.exec(url.pathname)
    if (commandsMatch && request.method === "POST") {
      const threadId = commandsMatch[1]!
      const command = await jsonBody(request)
      state.commands.push(command)
      const params =
        command.params &&
        typeof command.params === "object" &&
        !Array.isArray(command.params)
          ? (command.params as JsonRecord)
          : {}
      if (command.method === "run.start") {
        const metadata =
          params.metadata &&
          typeof params.metadata === "object" &&
          !Array.isArray(params.metadata)
            ? (params.metadata as JsonRecord)
            : {}
        const run = newRun(threadId, metadata)
        capturePublicGuestMessage(threadId, params)
        const serialized = JSON.stringify(params.input ?? "")
        if (state.scenario === "delayed-replay") {
          void emitDelayedReplayThenInitial(threadId, run).catch(
            (error: unknown) => {
              state.errors.push(
                error instanceof Error
                  ? error.message
                  : "delayed replay emit failed"
              )
            }
          )
        } else if (state.scenario === "stale-source") {
          void emitStaleSourceFailure(threadId, run).catch(
            (error: unknown) => {
              state.errors.push(
                error instanceof Error
                  ? error.message
                  : "stale source emit failed"
              )
            }
          )
        } else if (state.scenario === "public-root-interrupt") {
          void emitPublicRootStateFallback(threadId, run).catch(
            (error: unknown) => {
              state.errors.push(
                error instanceof Error
                  ? error.message
                  : "public root fallback emit failed"
              )
            }
          )
        } else if (serialized.includes("연속 검색")) {
          void emitCompletedRun(threadId, run, serialized.includes("대기열 검증") ? 2500 : 0, serialized.includes("서브에이전트 검증"), serialized.includes("이미지 검증")
            ? "이미지 경로를 확인합니다.\n\n![상태 경계](https://syshin0116.vercel.app/assets/agent-state-sync-boundaries.svg)\n\n![없는 이미지](/assets/not-found.svg)"
            : serialized.includes("레이아웃 검증")
              ? Array.from({ length: 24 }, (_, index) => `레이아웃 문단 ${index + 1}`).join("\n\n") +
                "\n\n| 검색 방법 | 측정값 |\n| --- | --- |\n| " + "retrieval_".repeat(40) + " | 0.82 |\n\n레이아웃 답변 끝"
              : undefined, serialized.includes("도구 단계 검증")
            ? { steps: 8, guest: serialized.includes("방문자") } : undefined).catch((error: unknown) => {
            state.errors.push(error instanceof Error ? error.message : "search failed")
          })
        } else if (serialized.includes("취소")) {
          void waitForStreams(threadId)
            .then(() => {
              emit(
                threadId,
                protocolEvent("lifecycle", [], {
                  event: "running",
                  graph_name: "agent",
                }, undefined, run.run_id)
              )
            })
            .catch((error: unknown) => {
              state.errors.push(
                error instanceof Error ? error.message : "stream wait failed"
              )
            })
        } else {
          void emitInitialRun(threadId, run).catch((error: unknown) => {
            state.errors.push(
              error instanceof Error ? error.message : "initial emit failed"
            )
          })
        }
        return responseJson({
          type: "success",
          id: command.id,
          result: { run_id: run.run_id },
          meta: { applied_through_seq: state.nextSequence - 1 },
        })
      }
      if (command.method === "input.respond") {
        state.responses.push(params)
        if (
          state.scenario === "public-root-interrupt" &&
          (!Array.isArray(params.namespace) ||
            params.namespace.length !== 0 ||
            params.interrupt_id !== publicRootInterruptId)
        ) {
          state.errors.push("public fallback widened the resume target")
        }
        if (
          state.scenario !== "public-root-interrupt" &&
          state.responses.length === 1
        ) {
          return responseJson(
            {
              type: "error",
              id: command.id,
              error: "unknown_error",
              message:
                "postgres://owner:fixture-secret@db.internal input.respond failed",
            },
            200
          )
        }
        const metadata =
          params.metadata &&
          typeof params.metadata === "object" &&
          !Array.isArray(params.metadata)
            ? (params.metadata as JsonRecord)
            : {}
        const run = newRun(threadId, metadata)
        void emitCompletedRun(threadId, run).catch((error: unknown) => {
          state.errors.push(
            error instanceof Error ? error.message : "resume emit failed"
          )
        })
        return responseJson({
          type: "success",
          id: command.id,
          result: { run_id: run.run_id },
          meta: { applied_through_seq: state.nextSequence - 1 },
        })
      }
      return responseJson(
        {
          type: "error",
          id: command.id,
          error: { message: "unsupported fixture command" },
        },
        400
      )
    }

    const stateMatch = /^\/threads\/([^/]+)\/state$/.exec(url.pathname)
    if (stateMatch && request.method === "GET") {
      if (state.scenario === "load-error") {
        return new Response('{"fixture_secret":', {
          status: 200,
          headers: {
            ...corsHeaders,
            "content-type": "application/json",
          },
        })
      }
      const threadId = stateMatch[1]!
      state.stateRequests.push({
        authorization: request.headers
          .get("authorization")
          ?.startsWith("Bearer ") === true,
        interrupted:
          state.threads.get(threadId)?.status === "interrupted",
        threadId,
      })
      return responseJson(threadState(threadId))
    }
    const historyMatch =
      /^\/threads\/([^/]+)\/history$/.exec(url.pathname)
    if (historyMatch && request.method === "POST") return responseJson([])

    const cancelMatch =
      /^\/threads\/([^/]+)\/runs\/([^/]+)\/cancel$/.exec(url.pathname)
    if (cancelMatch && request.method === "POST") {
      const [, threadId, runId] = cancelMatch
      state.cancellations.push({ threadId: threadId!, runId: runId! })
      if (state.scenario === "cancel-auth-failure") {
        return responseJson(
          { error: "PRIVATE_CANCEL_AUTH_BODY_MUST_NOT_RENDER" },
          401
        )
      }
      const run = (state.runs.get(threadId!) ?? []).find(
        (candidate) => candidate.run_id === runId
      )
      if (run) run.status = "interrupted"
      return emptyResponse()
    }
    const runMatch =
      /^\/threads\/([^/]+)\/runs\/([^/]+)$/.exec(url.pathname)
    if (runMatch && request.method === "GET") {
      const run = (state.runs.get(runMatch[1]!) ?? []).find(
        (candidate) => candidate.run_id === runMatch[2]
      )
      return run
        ? responseJson(run)
        : responseJson({ error: "run not found" }, 404)
    }
    const runsMatch = /^\/threads\/([^/]+)\/runs$/.exec(url.pathname)
    if (runsMatch && request.method === "GET") {
      return responseJson(state.runs.get(runsMatch[1]!) ?? [])
    }

    const threadMatch = /^\/threads\/([^/]+)$/.exec(url.pathname)
    if (threadMatch && request.method === "GET") {
      const thread = state.threads.get(threadMatch[1]!)
      return thread
        ? responseJson(thread)
        : responseJson({ error: "thread not found" }, 404)
    }
    if (threadMatch && request.method === "PATCH") {
      const thread = state.threads.get(threadMatch[1]!)
      if (!thread) return responseJson({ error: "thread not found" }, 404)
      const body = await jsonBody(request)
      const metadata =
        body.metadata &&
        typeof body.metadata === "object" &&
        !Array.isArray(body.metadata)
          ? (body.metadata as JsonRecord)
          : {}
      if (metadata.title_status === "manual") {
        state.renameAttempts += 1
        if (state.renameAttempts === 1) {
          return new Response('{"fixture_secret":', {
            status: 200,
            headers: {
              ...corsHeaders,
              "content-type": "application/json",
            },
          })
        }
      }
      thread.metadata = { ...thread.metadata, ...metadata }
      thread.updated_at = new Date().toISOString()
      return request.headers.get("prefer") === "return=minimal"
        ? emptyResponse()
        : responseJson(thread)
    }

    return responseJson({ error: "fixture route not found" }, 404)
  },
})

console.log(`APv2 browser fixture listening on ${server.url}`)
