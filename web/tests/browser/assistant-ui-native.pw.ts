import AxeBuilder from "@axe-core/playwright"
import { ProtocolSseTransportAdapter } from "@langchain/langgraph-sdk"
import {
  expect,
  test,
  type Locator,
  type Page,
  type TestInfo,
} from "@playwright/test"

interface FixtureState {
  cancellations: Array<{ runId: string; threadId: string }>
  commands: Array<{
    method?: unknown
    params?: unknown
  }>
  errors: string[]
  maxOpenStreams: number
  streamRejections: number
  messageIdMappings: Array<{
    clientId: string
    projectedId: string
    storedId: string
  }>
  reconnectDisconnects: number
  renameAttempts: number
  responses: Array<{
    interrupt_id?: unknown
    metadata?: unknown
    namespace?: unknown
    response?: unknown
  }>
  revision: string
  stateRequests: Array<{
    authorization: boolean
    interrupted: boolean
    threadId: string
  }>
  staleSourceDeliveries: number
  streamSubscriptions: Array<{
    authorization: boolean
    body: Record<string, unknown>
    threadId: string
  }>
}

interface BrowserDiagnostics {
  consoleIssues: string[]
  pageErrors: string[]
}

const fixtureOrigin = "http://127.0.0.1:3130"
const fixtureWebOrigin = "http://127.0.0.1:3128"
const fixtureOwnerCookie = "fixture-owner-session"
const revision =
  process.env.GITHUB_SHA?.trim() ||
  process.env.TEST_REVISION?.trim() ||
  "local"

async function resetFixture(
  page: Page,
  scenario:
    | "cancel-auth-failure"
    | "default"
    | "delayed-replay"
    | "load-error"
    | "public-root-interrupt"
    | "reconnect"
    | "stale-source" = "default",
  access: "anonymous" | "owner" = "owner"
): Promise<void> {
  await page.context().clearCookies()
  if (access === "owner") {
    await page.context().addCookies([
      {
        name: fixtureOwnerCookie,
        value: "1",
        url: fixtureWebOrigin,
      },
    ])
  }
  const response = await page.request.post(
    `${fixtureOrigin}/__fixture/reset`,
    { data: { scenario } }
  )
  expect(response.ok()).toBe(true)
}

async function fixtureState(page: Page): Promise<FixtureState> {
  const response = await page.request.get(
    `${fixtureOrigin}/__fixture/state`
  )
  expect(response.ok()).toBe(true)
  return (await response.json()) as FixtureState
}

async function attachEvidence(
  page: Page,
  testInfo: TestInfo,
  name: string
): Promise<void> {
  await testInfo.attach(`${name}-${revision}.png`, {
    body: await page.screenshot({ animations: "disabled", caret: "initial" }),
    contentType: "image/png",
  })
  await testInfo.attach(`${name}-${revision}.json`, {
    body: Buffer.from(
      JSON.stringify(
        {
          fixture: await fixtureState(page),
          revision,
          viewport: page.viewportSize(),
        },
        null,
        2
      )
    ),
    contentType: "application/json",
  })
}

async function settleChatLayout(page: Page): Promise<void> {
  await page.getByRole("region", { name: "RAG 평가 챗봇" }).evaluate(async (element) => {
    await Promise.all(element.getAnimations({ subtree: true })
      .filter((animation) => animation.effect?.getComputedTiming().iterations !== Infinity)
      .map((animation) => animation.finished.catch(() => {})))
  })
}

async function expectNoBrowserErrors(
  page: Page,
  diagnostics: BrowserDiagnostics
): Promise<void> {
  const unhandled = await page.evaluate(
    () =>
      (
        window as typeof window & {
          __browserUnhandledRejections?: string[]
        }
      ).__browserUnhandledRejections ?? []
  )
  expect(diagnostics.consoleIssues).toEqual([])
  expect(diagnostics.pageErrors).toEqual([])
  expect(unhandled).toEqual([])
}

async function expectA11yClean(page: Page): Promise<void> {
  if (await page.getByRole("region", { name: "RAG 평가 챗봇" }).count()) await settleChatLayout(page)
  const result = await new AxeBuilder({ page }).analyze()
  expect(
    result.violations.map((violation) => ({
      id: violation.id,
      impact: violation.impact,
      nodes: violation.nodes.map((node) => ({
        failureSummary: node.failureSummary,
        html: node.html,
        target: node.target,
      })),
    }))
  ).toEqual([])
}

test.beforeEach(async ({ page }) => {
  await page.addInitScript(() => {
    const browserWindow = window as typeof window & {
      __browserUnhandledRejections?: string[]
    }
    browserWindow.__browserUnhandledRejections = []
    window.addEventListener("unhandledrejection", (event) => {
      const reason = event.reason as unknown
      browserWindow.__browserUnhandledRejections?.push(
        reason instanceof Error ? reason.message : String(reason)
      )
    })
  })
})

function collectDiagnostics(page: Page): BrowserDiagnostics {
  const diagnostics: BrowserDiagnostics = {
    consoleIssues: [],
    pageErrors: [],
  }
  page.on("console", (message) => {
    if (message.type() === "error" || message.type() === "warning") {
      diagnostics.consoleIssues.push(message.text())
    }
  })
  page.on("pageerror", (error) => {
    diagnostics.pageErrors.push(error.message)
  })
  return diagnostics
}

async function selectFixtureThread(
  page: Page,
  closeThreadList = true
): Promise<void> {
  await page.getByRole("button", { name: "대화 목록 열기" }).click()
  await page
    .getByRole("button", { name: /브라우저 테스트 대화/ })
    .click()
  if (closeThreadList) {
    await expect(page.getByRole("dialog")).toBeHidden()
  }
}

function bottomGap(viewport: Locator): Promise<number> {
  return viewport.evaluate((element) => element.scrollHeight - element.scrollTop - element.clientHeight)
}

/** Open a conversation that already overflows, then send a question answered in eight tool steps. */
async function startToolSteps(page: Page, guest: boolean): Promise<Locator> {
  await resetFixture(page)
  await page.goto("/")
  await expect(page.getByText("연결됨", { exact: true })).toBeVisible()
  const composer = page.getByRole("textbox", { name: "AI에게 보낼 메시지" })
  await composer.fill("연속 검색 레이아웃 검증")
  await composer.press("Enter")
  await expect(page.getByText("레이아웃 답변 끝", { exact: true })).toBeInViewport()
  await expect(page.getByRole("button", { name: "응답 중지" })).toBeHidden()
  await settleChatLayout(page)
  await page.evaluate(() => {
    Object.assign(window, { queueSeen: false })
    new MutationObserver(() => {
      if (document.querySelector('[aria-label="전송 대기열"]')) Object.assign(window, { queueSeen: true })
    }).observe(document.body, { childList: true, subtree: true })
  })
  await composer.fill(`연속 검색 도구 단계 검증 ${guest ? "방문자" : "로그인"}`)
  await composer.press("Enter")
  const viewport = page.getByLabel("대화 메시지", { exact: true })
  await expect(viewport.locator("summary", { hasText: "read_post" }).first()).toBeVisible()
  return viewport
}

test.describe.serial("native assistant-ui production journey", () => {
  test("preserves a draft through connection setup, offline mode, and recovery", async ({ page }, testInfo) => {
    await resetFixture(page)
    let finishConnection!: () => void
    const connection = new Promise<void>((resolve) => { finishConnection = resolve })
    await page.route(`${fixtureOrigin}/ready`, async (route) => {
      await connection
      await route.fulfill({ status: 200, body: "ready" })
    })
    await page.goto("/")
    const composer = page.getByRole("textbox", { name: "AI에게 보낼 메시지" })
    const send = page.getByRole("button", { name: "메시지 보내기" })
    await expect(page.getByRole("status")).toHaveText("연결 중")
    expect(await page.getByRole("status").evaluate((element) => element.closest("button"))).toBeNull()
    await expect(page.getByText("서버를 준비하고 있어요.", { exact: false })).toBeHidden()
    await page.getByRole("button", { name: "연결 상태 안내" }).click()
    await expect(page.getByRole("dialog", { name: "연결 상태 안내" })).toContainText("콜드스타트")
    await page.keyboard.press("Escape")
    await expect(page.getByRole("dialog", { name: "연결 상태 안내" })).toBeHidden()
    await settleChatLayout(page)
    const connectingY = (await composer.boundingBox())!.y
    await attachEvidence(page, testInfo, "connection-pending")
    await composer.fill("연속 검색 연결 복구")
    await composer.press("Enter")
    await expect(composer).toHaveValue("연속 검색 연결 복구")
    await expect(send).toBeDisabled()
    expect((await fixtureState(page)).commands).toHaveLength(0)
    await attachEvidence(page, testInfo, "connection-draft")
    await page.getByRole("button", { name: "연결 상태 안내" }).click()
    await expect(page.getByRole("dialog", { name: "연결 상태 안내" })).toBeFocused()
    finishConnection()
    await expect(send).toBeEnabled()
    await expect(page.getByRole("status")).toHaveText("연결됨")
    await expect(page.getByRole("dialog", { name: "연결 상태 안내" })).toBeFocused()
    await expect(page.getByRole("dialog", { name: "연결 상태 안내" })).toContainText("AI 연결이 완료됐어요.")
    await attachEvidence(page, testInfo, "connection-help-ready")
    await page.keyboard.press("Escape")
    await expect(page.getByRole("button", { name: "연결 상태 안내" })).toBeFocused()
    expect((await composer.boundingBox())!.y).toBeCloseTo(connectingY, 0)
    await attachEvidence(page, testInfo, "connection-ready")
    await page.getByRole("button", { name: "연결 상태 안내" }).click()
    await expect(page.getByRole("dialog", { name: "연결 상태 안내" })).toBeFocused()
    await page.context().setOffline(true)
    await expect(composer).toBeFocused()
    await expect(page.getByRole("status")).toContainText("인터넷 연결이 끊겼어요")
    await expect(send).toBeDisabled()
    await composer.press("Enter")
    await expect(composer).toHaveValue("연속 검색 연결 복구")
    await attachEvidence(page, testInfo, "connection-offline")
    await page.context().setOffline(false)
    await expect(send).toBeEnabled()
    await attachEvidence(page, testInfo, "connection-recovered")
    await send.click()
    await expect(page.getByText("브라우저 fixture 응답이 완료되었습니다.", { exact: true })).toHaveCount(1)
    const completed = await fixtureState(page)
    expect(completed.commands).toHaveLength(1)
    const replayAdapter = new ProtocolSseTransportAdapter({
      apiUrl: fixtureOrigin,
      threadId: completed.streamSubscriptions[0]!.threadId,
    })
    try {
      let since = 0
      for (let reconnect = 0; reconnect < 2; reconnect += 1) {
        const replay = replayAdapter.openEventStream({ channels: ["messages"], namespaces: [[]], depth: 0, since })
        try {
          const { value: event } = await replay.events[Symbol.asyncIterator]().next()
          expect(event?.type).toBe("event")
          expect(event?.method).toBe("messages")
          expect(event?.seq).toBeGreaterThan(since)
          since = event!.seq
        } finally {
          replay.close()
        }
      }
    } finally {
      await replayAdapter.close()
    }
    await attachEvidence(page, testInfo, "connection-sent")
  })

  test("keeps one focused composer from a new thread through consecutive turns", async ({ page }, testInfo) => {
    const diagnostics = collectDiagnostics(page)
    await resetFixture(page)
    await page.goto("/")
    const composer = page.getByRole("textbox", { name: "AI에게 보낼 메시지" })
    await expect(composer).toBeEnabled()
    const originalInput = await composer.elementHandle()
    let conversationY: number | undefined
    await attachEvidence(page, testInfo, "new-thread-empty")
    for (const turn of [1, 2, 3, 4, 5, 6]) {
      await composer.fill(`연속 검색 ${turn}`)
      await attachEvidence(page, testInfo, `new-thread-input-${turn}`)
      await composer.press("Enter")
      await expect(page.getByText("브라우저 fixture 응답이 완료되었습니다.", { exact: true })).toHaveCount(turn)
      await expect(page.getByRole("button", { name: "응답 중지" })).toBeHidden()
      expect(await originalInput!.evaluate((element) => element.isConnected)).toBe(true)
      await expect(composer).toBeFocused()
      await expect(composer).toHaveValue("")
      await expect(composer).toHaveCount(1)
      await settleChatLayout(page)
      conversationY ??= (await composer.boundingBox())!.y
      expect((await composer.boundingBox())!.y).toBeCloseTo(conversationY, 0)
      await expect(composer).toBeInViewport()
      await expect(page.getByText(`연속 검색 ${turn}`, { exact: true })).toBeInViewport()
      const answer = page.getByText("브라우저 fixture 응답이 완료되었습니다.", { exact: true }).last()
      await expect(answer).toBeInViewport()
      await expect.poll(async () => {
        const answerBox = await answer.boundingBox()
        const composerBox = await composer.boundingBox()
        return answerBox !== null && composerBox !== null &&
          answerBox.y + answerBox.height <= composerBox.y
      }).toBe(true)
      await attachEvidence(page, testInfo, `new-thread-complete-${turn}`)
    }
    const finalState = await fixtureState(page)
    expect(finalState.commands).toHaveLength(6)
    // The fixture refuses streams past the production guest cap, as Aegra does.
    expect(finalState.streamRejections).toBe(0)
    expect(finalState.maxOpenStreams).toBeGreaterThanOrEqual(2)
    await expectNoBrowserErrors(page, diagnostics)
  })

  test("shows dynamic subagents and their tools inside the answer without leaking into the next turn", async ({ page }, testInfo) => {
    await resetFixture(page)
    await page.goto("/")
    const composer = page.getByRole("textbox", { name: "AI에게 보낼 메시지" })
    await expect(page.getByText("연결됨", { exact: true })).toBeVisible()
    await composer.fill("연속 검색 서브에이전트 검증")
    await composer.press("Enter")
    const activity = page.getByLabel("답변 실행 상태")
    await expect(activity.getByText("서브에이전트 · researcher", { exact: true })).toBeHidden()
    await attachEvidence(page, testInfo, "subagent-collapsed")
    await activity.getByText("실행 과정", { exact: true }).click()
    await activity.getByText("서브에이전트 · researcher", { exact: true }).click()
    await expect(activity.getByText("semantic_search", { exact: true })).toBeVisible()
    await attachEvidence(page, testInfo, "subagent-running")
    await expect(page.getByRole("button", { name: "응답 중지" })).toBeHidden()
    await expect(activity.getByText("semantic_search", { exact: true })).toBeVisible()
    await attachEvidence(page, testInfo, "subagent-completed")
    await composer.fill("연속 검색 다음 질문")
    await composer.press("Enter")
    await expect(page.getByText("브라우저 fixture 응답이 완료되었습니다.", { exact: true })).toHaveCount(2)
    await expect(page.getByText("서브에이전트 · researcher", { exact: true })).toHaveCount(0)
    await attachEvidence(page, testInfo, "subagent-next-turn")
  })

  for (const guest of [false, true]) {
    test(`follows tool steps without a queue flash and settles their status for a ${guest ? "guest" : "signed-in"} wire`, async ({ page }, testInfo) => {
      const viewport = await startToolSteps(page, guest)
      await expect(page.getByText("브라우저 fixture 응답이 완료되었습니다.", { exact: true })).toBeInViewport()
      await expect(page.getByRole("button", { name: "응답 중지" })).toBeHidden()
      await settleChatLayout(page)
      await expect.poll(() => bottomGap(viewport)).toBeLessThanOrEqual(1)
      expect(await page.evaluate(() => (window as unknown as { queueSeen: boolean }).queueSeen)).toBe(false)
      await expect(viewport.locator("summary", { hasText: "read_post" })).toHaveCount(8)
      await expect(viewport.getByText("완료", { exact: true })).toHaveCount(8)
      await expect(viewport.getByText("실행 중", { exact: true })).toHaveCount(0)
      await attachEvidence(page, testInfo, `tool-steps-${guest ? "guest" : "owner"}`)
    })
  }

  test("resumes following after a small nudge or a closed tool, and stays put after a real scroll up", async ({ page }) => {
    const answer = page.getByText("브라우저 fixture 응답이 완료되었습니다.", { exact: true })
    let viewport = await startToolSteps(page, false)
    const firstTool = viewport.locator("summary", { hasText: "read_post" }).first()
    await firstTool.click()
    await expect(viewport.locator("details[open]")).toHaveCount(1)
    await firstTool.click()
    await expect(answer).toBeInViewport()

    viewport = await startToolSteps(page, false)
    await viewport.locator("summary", { hasText: "read_post" }).first().hover()
    await page.mouse.wheel(0, -3)
    await expect(answer).toBeInViewport()

    viewport = await startToolSteps(page, false)
    await viewport.locator("summary", { hasText: "read_post" }).first().hover()
    await page.mouse.wheel(0, -400)
    await expect(page.getByRole("button", { name: "응답 중지" })).toBeHidden()
    await expect(answer).not.toBeInViewport()
    expect(await bottomGap(viewport)).toBeGreaterThan(300)
  })

  test("replaces the waiting effect with streamed text and resolves blog images", async ({ page }, testInfo) => {
    await resetFixture(page)
    await page.route("**/content/AI/assets/agent-state-sync-boundaries.svg", (route) => route.fulfill({
      status: 200, contentType: "image/svg+xml",
      body: '<svg xmlns="http://www.w3.org/2000/svg" width="640" height="200"><rect width="640" height="200" fill="#ddd"/><text x="24" y="100">Stream image</text></svg>',
    }))
    await page.goto("/")
    await expect(page.getByText("연결됨", { exact: true })).toBeVisible()
    const composer = page.getByRole("textbox", { name: "AI에게 보낼 메시지" })
    await composer.fill("연속 검색 대기열 검증 이미지 검증")
    await composer.press("Enter")
    await expect(page.getByRole("status", { name: "답변 작성 중" })).toBeVisible()
    await attachEvidence(page, testInfo, "answer-waiting")
    await expect(page.getByText("이미지 경로를 확인합니다.", { exact: true })).toBeVisible()
    await expect(page.getByRole("button", { name: "응답 중지" })).toBeVisible()
    await expect(page.getByRole("status", { name: "답변 작성 중" })).toHaveCount(0)
    const image = page.getByRole("img", { name: "상태 경계", exact: true })
    await expect(image).toHaveAttribute("src", "/content/AI/assets/agent-state-sync-boundaries.svg")
    await expect.poll(() => image.evaluate((img: HTMLImageElement) => img.naturalWidth)).toBeGreaterThan(0)
    await expect(page.getByText("없는 이미지 · 이미지를 불러올 수 없습니다.")).toBeVisible()
    await attachEvidence(page, testInfo, "answer-streaming-image")
    await expect(page.getByRole("button", { name: "응답 중지" })).toBeHidden()
  })

  test("restores a rejected submission to the queue for explicit retry", async ({ page }, testInfo) => {
    await resetFixture(page)
    await page.goto("/")
    const composer = page.getByRole("textbox", { name: "AI에게 보낼 메시지" })
    await expect(page.getByText("연결됨", { exact: true })).toBeVisible()
    let reject = true
    await page.route(`${fixtureOrigin}/threads/*/commands`, async (route) => {
      if (reject && route.request().postDataJSON().method === "run.start") {
        await route.fulfill({ status: 503, contentType: "application/json", body: '{"detail":"unavailable"}' })
      } else await route.continue()
    })
    await composer.fill("연속 검색 실패 복구")
    await composer.press("Enter")
    await expect(page.getByLabel("전송 대기열")).toContainText("전송 일시정지")
    await expect(page.getByLabel("전송 대기열")).toContainText("연속 검색 실패 복구")
    expect((await fixtureState(page)).commands).toHaveLength(0)
    // One failure, one recovery control: the queue does not repeat the notice's action.
    await expect(page.getByRole("region", { name: "RAG 평가 챗봇" }).getByRole("alert")).toHaveCount(1)
    await expect(page.getByRole("region", { name: "RAG 평가 챗봇" }).getByRole("alert")).toContainText("AI 서버가 잠시 응답하지 않아요.")
    await expect(page.getByRole("button", { name: "대기 메시지 보내기" })).toHaveCount(0)
    await attachEvidence(page, testInfo, "queue-rejected")
    reject = false
    await page.getByRole("region", { name: "RAG 평가 챗봇" }).getByRole("alert").getByRole("button", { name: "다시 시도" }).click()
    await expect(page.getByRole("region", { name: "RAG 평가 챗봇" }).getByRole("alert")).toHaveCount(0)
    await expect(page.getByText("브라우저 fixture 응답이 완료되었습니다.", { exact: true })).toHaveCount(1)
    await expect(page.getByLabel("전송 대기열")).toBeHidden()
    await expect(page.getByText("연속 검색 실패 복구", { exact: true })).toHaveCount(1)
    expect((await fixtureState(page)).commands).toHaveLength(1)
    await attachEvidence(page, testInfo, "queue-retried")
  })

  test("explains a spent signed-in daily budget in one inline notice", async ({ page }, testInfo) => {
    await resetFixture(page)
    await page.route(`${fixtureOrigin}/threads/*/commands`, async (route) => {
      if (route.request().postDataJSON().method === "run.start") {
        await route.fulfill({
          status: 429,
          contentType: "application/json",
          headers: { "access-control-allow-origin": fixtureWebOrigin, "retry-after": "3600" },
          body: JSON.stringify({ error: "daily_budget_exhausted", message: "Signed-in daily budget is exhausted" }),
        })
      } else await route.continue()
    })
    await page.goto("/")
    const composer = page.getByRole("textbox", { name: "AI에게 보낼 메시지" })
    await expect(page.getByText("연결됨", { exact: true })).toBeVisible()
    await composer.fill("연속 검색 오늘 한도")
    await composer.press("Enter")
    const notice = page.getByRole("region", { name: "RAG 평가 챗봇" }).getByRole("alert")
    await expect(notice).toHaveCount(1)
    await expect(notice).toContainText("오늘 사용 한도를 모두 썼어요.")
    // Retry-After is not exposed cross-origin here, so the reset falls back to the next UTC midnight.
    await expect(notice).toContainText("(한국 시간 오전 9시) 다시 이용할 수 있어요.")
    await expect(notice).not.toContainText("로그인")
    await expect(notice.getByRole("button", { name: "다시 시도" })).toHaveCount(0)
    await expect(composer).toBeFocused()
    for (const [width, height, dark] of [[1280, 800, false], [390, 844, false], [390, 844, true]] as const) {
      await page.setViewportSize({ width, height })
      await page.evaluate((enabled) => document.documentElement.classList.toggle("dark", enabled), dark)
      expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBe(true)
      await expectA11yClean(page)
      await attachEvidence(page, testInfo, `daily-budget-${width}-${dark ? "dark" : "light"}`)
    }
    await page.evaluate(() => document.documentElement.classList.remove("dark"))
    await page.setViewportSize({ width: 1280, height: 800 })
    await notice.getByRole("button", { name: "확인" }).click()
    await expect(notice).toHaveCount(0)
    await expect(page.getByLabel("전송 대기열")).toContainText("연속 검색 오늘 한도")
  })

  test("counts down a known Retry-After before offering the retry", async ({ page }, testInfo) => {
    await resetFixture(page)
    let reject = true
    await page.route(`${fixtureOrigin}/threads/*/commands`, async (route) => {
      if (reject && route.request().postDataJSON().method === "run.start") {
        await route.fulfill({
          status: 429,
          contentType: "application/json",
          headers: {
            "access-control-allow-origin": fixtureWebOrigin,
            "access-control-expose-headers": "retry-after",
            "retry-after": "3",
          },
          body: JSON.stringify({ error: "rate_limited", message: "Guest run rate limit exceeded" }),
        })
      } else await route.continue()
    })
    await page.goto("/")
    const composer = page.getByRole("textbox", { name: "AI에게 보낼 메시지" })
    await expect(page.getByText("연결됨", { exact: true })).toBeVisible()
    await composer.fill("연속 검색 요청 제한")
    await composer.press("Enter")
    const notice = page.getByRole("region", { name: "RAG 평가 챗봇" }).getByRole("alert")
    await expect(notice).toContainText("요청이 잠시 많아요.")
    const retry = notice.getByRole("button", { name: /다시 시도/ })
    await expect(retry).toBeDisabled()
    await expect(retry).toHaveText(/초 후 다시 시도/)
    await attachEvidence(page, testInfo, "rate-limit-countdown")
    reject = false
    await expect(retry).toBeEnabled({ timeout: 5_000 })
    await expect(retry).toHaveText("다시 시도")
    await retry.click()
    await expect(page.getByText("브라우저 fixture 응답이 완료되었습니다.", { exact: true })).toHaveCount(1)
    await expect(notice).toHaveCount(0)
  })

  test("shows only the expired session when a queued send fails on auth", async ({ page }, testInfo) => {
    await resetFixture(page)
    await page.route(`${fixtureOrigin}/threads/*/commands`, async (route) => {
      if (route.request().postDataJSON().method === "run.start") {
        await route.fulfill({ status: 401, contentType: "application/json", body: '{"detail":"expired"}' })
      } else await route.continue()
    })
    await page.goto("/")
    const composer = page.getByRole("textbox", { name: "AI에게 보낼 메시지" })
    await expect(page.getByText("연결됨", { exact: true })).toBeVisible()
    await composer.fill("연속 검색 세션 만료")
    await composer.press("Enter")
    const notice = page.getByRole("region", { name: "RAG 평가 챗봇" }).getByRole("alert")
    await expect(notice).toContainText("로그인 세션이 만료됐어요.")
    await expect(notice).toHaveCount(1)
    await expect(notice.getByRole("button", { name: "다시 로그인" })).toBeVisible()
    await expect(page.getByLabel("전송 대기열")).toContainText("연속 검색 세션 만료")
    await expect(page.getByRole("button", { name: "대기 메시지 보내기" })).toHaveCount(0)
    await attachEvidence(page, testInfo, "auth-expired-desktop")
    await page.setViewportSize({ width: 390, height: 844 })
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBe(true)
    await attachEvidence(page, testInfo, "auth-expired-mobile")
  })

  test("does not requeue an accepted run that fails before a message echo", async ({ page }, testInfo) => {
    await resetFixture(page, "stale-source")
    await page.goto("/")
    await selectFixtureThread(page)
    const composer = page.getByRole("textbox", { name: "AI에게 보낼 메시지" })
    await composer.fill("수락 후 실패한 실행")
    await composer.press("Enter")
    await expect(page.getByRole("alert").filter({ has: page.getByRole("button", { name: "확인", exact: true }) })).toBeVisible()
    await expect(page.getByRole("button", { name: "응답 중지" })).toBeHidden()
    await settleChatLayout(page)
    await attachEvidence(page, testInfo, "accepted-run-failed-before-echo")
    await expect(page.getByLabel("전송 대기열")).toBeHidden()
    await expect(page.getByRole("button", { name: "대기 메시지 보내기" })).toHaveCount(0)
    expect((await fixtureState(page)).commands).toHaveLength(1)
  })

  test("keeps pending messages in their original thread across a conversation switch", async ({ page }, testInfo) => {
    await resetFixture(page)
    await page.goto("/")
    await selectFixtureThread(page)
    const composer = page.getByRole("textbox", { name: "AI에게 보낼 메시지" })
    await composer.fill("연속 검색 대기열 검증")
    await composer.press("Enter")
    await expect(page.getByRole("button", { name: "응답 중지" })).toBeVisible()
    await composer.fill("연속 검색 원래 대화의 후속 질문")
    await composer.press("Enter")
    await expect(page.getByLabel("전송 대기열")).toContainText("1개 대기")
    await page.getByRole("button", { name: "새 대화", exact: true }).click()
    await expect(page.getByLabel("전송 대기열")).toBeHidden()
    await expect(composer).toHaveValue("")
    await attachEvidence(page, testInfo, "queue-other-thread")
    await selectFixtureThread(page)
    await expect(page.getByText("브라우저 fixture 응답이 완료되었습니다.", { exact: true })).toHaveCount(2)
    expect((await fixtureState(page)).commands).toHaveLength(2)
    await expect(page.getByText("연속 검색 원래 대화의 후속 질문", { exact: true })).toHaveCount(1)
    await attachEvidence(page, testInfo, "queue-original-thread")
  })

  test("copies a sent message without extra line breaks", async ({ page, context }, testInfo) => {
    const diagnostics = collectDiagnostics(page)
    await context.grantPermissions(["clipboard-read", "clipboard-write"])
    await resetFixture(page)
    await page.goto("/")
    const composer = page.getByRole("textbox", { name: "AI에게 보낼 메시지" })
    await expect(page.getByText("연결됨", { exact: true })).toBeVisible()
    const sent = "연속 검색 첫 줄\n    들여쓴 줄\n셋째 줄"
    await composer.fill(sent)
    await composer.press("Enter")
    await expect(page.getByText("브라우저 fixture 응답이 완료되었습니다.", { exact: true })).toBeVisible()
    await expect(page.getByRole("button", { name: "응답 중지" })).toBeHidden()
    await settleChatLayout(page)

    // End the drag below the bubble, where the browser default adds blank lines.
    const text = (await page.getByText("연속 검색 첫 줄").boundingBox())!
    await page.mouse.move(text.x + 1, text.y + 8)
    await page.mouse.down()
    await page.mouse.move(text.x + text.width, text.y + text.height + 24, { steps: 5 })
    await page.mouse.up()
    await page.keyboard.press("ControlOrMeta+c")
    const copied = await page.evaluate(async () => {
      const [item] = await navigator.clipboard.read()
      return { types: item.types, text: await navigator.clipboard.readText() }
    })
    expect(copied).toEqual({ types: ["text/plain"], text: sent })

    // Indentation inside the selection belongs to the message.
    await page.mouse.click(text.x - 40, text.y + text.height + 40)
    await page.mouse.move(text.x + 1, text.y + 36)
    await page.mouse.down()
    await page.mouse.move(text.x + text.width, text.y + 36, { steps: 5 })
    await page.mouse.up()
    await page.keyboard.press("ControlOrMeta+c")
    expect(await page.evaluate(() => navigator.clipboard.readText())).toBe("    들여쓴 줄")

    await page.evaluate(() => navigator.clipboard.writeText(""))
    const copyButtons = page.getByRole("button", { name: "메시지 복사" })
    await expect(copyButtons).toHaveCount(2)
    await copyButtons.first().click()
    await expect.poll(() => page.evaluate(() => navigator.clipboard.readText())).toBe(sent)
    await attachEvidence(page, testInfo, "sent-message-copy")
    await expectNoBrowserErrors(page, diagnostics)
  })

  test("batches queued messages into one run and keeps the unsent draft", async ({ page }, testInfo) => {
    const diagnostics = collectDiagnostics(page)
    await resetFixture(page)
    await page.goto("/")
    const composer = page.getByRole("textbox", { name: "AI에게 보낼 메시지" })
    await expect(page.getByText("연결됨", { exact: true })).toBeVisible()
    await composer.fill("연속 검색 대기열 검증")
    await composer.press("Enter")
    await expect(page.getByRole("button", { name: "응답 중지" })).toBeVisible()
    await expect(page.getByLabel("답변 실행 상태")).toBeVisible()
    await settleChatLayout(page)
    const inputY = (await composer.boundingBox())!.y
    await attachEvidence(page, testInfo, "queue-running")
    for (const text of ["연속 검색 두 번째", "세 번째 질문"]) {
      await composer.fill(text)
      await composer.press("Enter")
      await expect(composer).toHaveValue("")
    }
    await expect(page.getByLabel("전송 대기열")).toContainText("2개 대기")
    expect((await fixtureState(page)).commands).toHaveLength(1)
    expect((await composer.boundingBox())!.y).toBeCloseTo(inputY, 0)
    await composer.fill("아직 보내지 않은 초안")
    await attachEvidence(page, testInfo, "queue-buffered")
    await expect(page.getByText("브라우저 fixture 응답이 완료되었습니다.", { exact: true })).toHaveCount(2)
    const commands = (await fixtureState(page)).commands
    expect(commands).toHaveLength(2)
    expect(commands[1]).toMatchObject({ method: "run.start", params: { input: { messages: [{ type: "human", content: "연속 검색 두 번째\n세 번째 질문" }] } } })
    await expect(composer).toHaveValue("아직 보내지 않은 초안")
    await expect(page.getByLabel("전송 대기열")).toBeHidden()
    await expect(page.locator('img[src*="logo"]')).toHaveCount(0)
    await expect(page.getByText("다음 질문을 미리 적어두세요")).toHaveCount(0)
    await attachEvidence(page, testInfo, "queue-complete")
    await page.setViewportSize({ width: 390, height: 844 })
    await expect(page.getByText("연속 검색 대기열 검증", { exact: true })).toBeVisible()
    const bubble = page.getByText("연속 검색 대기열 검증", { exact: true })
    expect((await bubble.boundingBox())!.height).toBeLessThanOrEqual(30)
    await attachEvidence(page, testInfo, "queue-mobile")
    await expectNoBrowserErrors(page, diagnostics)
  })

  test("keeps text typed before the thread runtime mounts", async ({ page }, testInfo) => {
    const diagnostics = collectDiagnostics(page)
    await resetFixture(page)
    // Types from the first moment the composer exists. React drops input that
    // arrives while it hydrates, so repeat until the text stays. Without the
    // held draft, a try that lands before the runtime mounts throws.
    await page.addInitScript(() => {
      const text = "준비 전에 쓴 질문"
      const type = () => {
        const input = document.querySelector<HTMLTextAreaElement>("textarea[name=input]")
        if (input && Object.keys(input).some((key) => key.startsWith("__reactProps$"))) {
          Object.getOwnPropertyDescriptor(HTMLTextAreaElement.prototype, "value")!.set!.call(input, text)
          input.dispatchEvent(new InputEvent("input", { bubbles: true }))
          if (input.value === text) {
            document.documentElement.dataset.typedEarly = "true"
            return
          }
        }
        setTimeout(type)
      }
      type()
    })
    await page.goto("/")
    await expect(page.locator("html")).toHaveAttribute("data-typed-early", "true")
    const composer = page.getByRole("textbox", { name: "AI에게 보낼 메시지" })
    await expect(page.getByText("연결됨", { exact: true })).toBeVisible()
    await expect(composer).toHaveValue("준비 전에 쓴 질문")
    await attachEvidence(page, testInfo, "early-draft")
    await page.getByRole("button", { name: "메시지 보내기" }).click()
    await expect(composer).toHaveValue("")
    await expect.poll(async () => (await fixtureState(page)).commands).toHaveLength(1)
    expect((await fixtureState(page)).commands[0]).toMatchObject({ params: { input: { messages: [{ type: "human", content: "준비 전에 쓴 질문" }] } } })
    await expectNoBrowserErrors(page, diagnostics)
  })

  test("keeps queued messages after stopping until explicitly resumed", async ({ page }, testInfo) => {
    await resetFixture(page)
    await page.goto("/")
    const composer = page.getByRole("textbox", { name: "AI에게 보낼 메시지" })
    await expect(page.getByText("연결됨", { exact: true })).toBeVisible()
    await composer.fill("취소 후 후속 질문")
    await attachEvidence(page, testInfo, "busy-input")
    await page.getByRole("button", { name: "메시지 보내기" }).click()
    const stop = page.getByRole("button", { name: "응답 중지" })
    await expect(stop).toBeVisible()
    await attachEvidence(page, testInfo, "busy-running")
    await composer.fill("연속 검색 후속 질문")
    await composer.press("Enter")
    await composer.press("Enter")
    expect((await fixtureState(page)).commands).toHaveLength(1)
    await expect(composer).toHaveValue("")
    await attachEvidence(page, testInfo, "busy-draft")
    await stop.click()
    await expect(stop).toBeHidden()
    await expect(composer).toHaveValue("")
    await attachEvidence(page, testInfo, "busy-stopped")
    await page.getByRole("button", { name: "대기 메시지 보내기" }).click()
    await expect(page.getByText("브라우저 fixture 응답이 완료되었습니다.", { exact: true })).toHaveCount(1)
    expect((await fixtureState(page)).commands).toHaveLength(2)
    await expect(page.getByText("연속 검색 후속 질문", { exact: true })).toHaveCount(1)
    await attachEvidence(page, testInfo, "busy-followup-complete")
  })

  test("retries a failed connection without replacing the draft", async ({ page }, testInfo) => {
    await resetFixture(page)
    let available = false
    let failConnection!: () => void
    const connection = new Promise<void>((resolve) => { failConnection = resolve })
    await page.route(`${fixtureOrigin}/ready`, async (route) => {
      await connection
      await route.fulfill({
        status: available ? 200 : 404,
        body: available ? "ready" : "unavailable",
      })
    })
    await page.goto("/")
    const composer = page.getByRole("textbox", { name: "AI에게 보낼 메시지" })
    await composer.fill("연속 검색 재연결")
    await page.getByRole("button", { name: "연결 상태 안내" }).click()
    await expect(page.getByRole("dialog", { name: "연결 상태 안내" })).toBeFocused()
    failConnection()
    await expect(composer).toBeFocused()
    const connectionError = page.getByRole("alert").filter({ hasText: "다시 연결" })
    await expect(connectionError).toBeVisible()
    await expect(page.getByRole("button", { name: "메시지 보내기" })).toBeDisabled()
    await attachEvidence(page, testInfo, "connection-failed-draft")
    available = true
    await page.getByRole("button", { name: "다시 연결", exact: true }).click()
    await expect(page.getByRole("button", { name: "메시지 보내기" })).toBeEnabled()
    await expect(composer).toHaveValue("연속 검색 재연결")
    await expect(connectionError).toBeHidden()
    await attachEvidence(page, testInfo, "connection-retried")
  })

  test("keeps remote thread-list and composer notifications live under StrictMode", async ({
    page,
  }, testInfo) => {
    const diagnostics = collectDiagnostics(page)
    await resetFixture(page)
    await page.goto("/")
    await expect(
      page.getByTestId("production-native-runtime-fixture")
    ).toBeVisible()
    await expect(
      page.getByRole("textbox", { name: "AI에게 보낼 메시지" })
    ).toBeEnabled()

    await attachEvidence(page, testInfo, "chat-empty")
    await page.getByRole("button", { name: "LangGraph 글 찾기", exact: true }).click()
    await expect(page.getByRole("textbox", { name: "AI에게 보낼 메시지" })).toHaveValue("LangGraph 관련 글을 찾아줘")
    expect((await fixtureState(page)).commands).toHaveLength(0)
    await page.getByRole("button", { name: "대화 목록 열기" }).click()
    await expect(
      page.getByRole("dialog", { name: "대화 목록" })
    ).toBeVisible()
    await attachEvidence(page, testInfo, "chat-thread-list")
    await page
      .getByRole("button", { name: /브라우저 테스트 대화/ })
      .click()
    await expect(page.getByRole("dialog")).toBeHidden()

    const composer = page.getByRole("textbox", {
      name: "AI에게 보낼 메시지",
    })
    await expect(composer).toBeEnabled()
    await composer.fill("StrictMode 알림 회귀 검증")
    await expect(composer).toHaveValue("StrictMode 알림 회귀 검증")
    await expect
      .poll(async () => (await fixtureState(page)).commands.length)
      .toBe(0)

    await page.getByRole("button", { name: "실행 상세 열기" }).click()
    await expect(
      page.getByRole("dialog", { name: "실행 상세" })
    ).toBeVisible()
    await attachEvidence(page, testInfo, "chat-run-detail")
    await page.getByRole("button", { name: "Close" }).click()
    await attachEvidence(page, testInfo, "strict-mode-notifications")
    await expectNoBrowserErrors(page, diagnostics)
  })

  test("uses exact APv2 filters and survives nested HITL rejection/retry", async ({
    page,
  }, testInfo) => {
    const diagnostics = collectDiagnostics(page)
    await resetFixture(page)
    await page.goto("/")
    await expect(
      page.getByTestId("production-native-runtime-fixture")
    ).toBeVisible()
    await selectFixtureThread(page)
    await page.getByRole("button", { name: "모델 선택" }).click()
    await page.getByRole("menuitemradio", { name: /Terra/ }).click()
    await expect(
      page.getByRole("button", { name: "모델 선택" })
    ).toHaveText("Terra")

    const composer = page.getByRole("textbox", {
      name: "AI에게 보낼 메시지",
    })
    await expect(composer).toBeEnabled()
    await composer.fill("첫째 줄")
    await composer.press("Shift+Enter")
    await composer.type("둘째 줄")
    await expect(composer).toHaveValue("첫째 줄\n둘째 줄")
    await expect
      .poll(async () => (await fixtureState(page)).commands.length)
      .toBe(0)
    await composer.dispatchEvent("compositionstart")
    await composer.fill("한글 조합 중 Enter")
    await composer.press("Enter")
    await expect
      .poll(async () => (await fixtureState(page)).commands.length)
      .toBe(0)
    await composer.dispatchEvent("compositionend")
    await composer.press("Enter")

    await expect(
      page.getByText("브라우저 fixture 검색을 계속할까요?")
    ).toBeVisible({ timeout: 12_000 })
    await expect(composer).toBeHidden()
    const initialState = await fixtureState(page)
    expect(initialState.errors).toEqual([])
    expect(initialState.commands).toHaveLength(1)
    expect(initialState.commands[0]).toMatchObject({
      method: "run.start",
      params: {
        config: {
          configurable: { model: "gpt-6.1-terra" },
        },
      },
    })
    expect(initialState.streamSubscriptions.every((entry) => entry.authorization)).toBe(true)
    expect(initialState.streamSubscriptions).toEqual(expect.arrayContaining([
      expect.objectContaining({ body: expect.objectContaining({
        channels: expect.arrayContaining(["messages", "values", "checkpoints", "tools", "input", "lifecycle"]),
        namespaces: [[]], depth: 1,
      }) }),
      expect.objectContaining({ body: { channels: ["lifecycle", "input"] } }),
    ]))

    const approve = page.getByRole("button", {
      name: "승인",
      exact: true,
    })
    await approve.click()
    await expect(
      page.getByText(
        "응답을 보내지 못했습니다. 승인 요청은 유지되었습니다. 다시 시도해 주세요."
      )
    ).toBeVisible()
    await expect(page.locator("body")).not.toContainText(
      /postgres:\/\/|fixture-secret|db\.internal/
    )
    await expect(
      page.getByText("브라우저 fixture 검색을 계속할까요?")
    ).toBeVisible()
    await expect(
      page.getByRole("textbox", { name: "수정해서 재개할 응답" })
    ).toBeFocused()
    expect((await fixtureState(page)).responses).toEqual([
      expect.objectContaining({
        namespace: ["nested_subgraph:browser-task"],
        interrupt_id: "browser-interrupt-1",
        response: "approve",
      }),
    ])

    await approve.click()
    await expect(
      page.getByText("브라우저 fixture 응답이 완료되었습니다.")
    ).toBeVisible()
    await expect(composer).toBeVisible()
    await expect(composer).toBeFocused()
    await page.getByRole("button", { name: "실행 상세 열기" }).click()
    expect((await fixtureState(page)).responses).toEqual([
      expect.objectContaining({
        namespace: ["nested_subgraph:browser-task"],
        interrupt_id: "browser-interrupt-1",
        response: "approve",
      }),
      expect.objectContaining({
        namespace: ["nested_subgraph:browser-task"],
        interrupt_id: "browser-interrupt-1",
        response: "approve",
      }),
    ])
    expect((await fixtureState(page)).streamSubscriptions.every((entry) => entry.authorization)).toBe(true)
    await expect(
      page.getByText("중첩 작업이 끝났습니다.")
    ).toBeVisible()
    await page.getByRole("button", { name: "Close" }).click()

    await page.reload()
    await selectFixtureThread(page)
    await expect(
      page.getByText("브라우저 fixture 응답이 완료되었습니다.")
    ).toBeVisible()

    await expectA11yClean(page)
    await expectNoBrowserErrors(page, diagnostics)
    await attachEvidence(page, testInfo, "native-hitl-wire")
  })

  test("keeps rename rejection inline and cancels one exact active run", async ({
    page,
  }, testInfo) => {
    const diagnostics = collectDiagnostics(page)
    await resetFixture(page)
    await page.goto("/")
    await selectFixtureThread(page)
    await page.getByRole("button", { name: "대화 목록 열기" }).click()

    await page.getByRole("button", { name: "대화 제목 변경" }).click()
    const title = page.getByRole("textbox", { name: "대화 제목" })
    await title.fill("안전한 새 제목")
    await title.press("Enter")
    await expect(
      page.getByText(
        "대화 제목을 바꾸지 못했습니다. 잠시 후 다시 시도해 주세요."
      )
    ).toBeVisible()
    await expect(title).toBeFocused()
    await title.press("Enter")
    await expect(
      page.getByText("안전한 새 제목", { exact: true })
    ).toBeVisible()
    expect((await fixtureState(page)).renameAttempts).toBe(2)
    await page.getByRole("button", { name: "Close" }).click()

    const composer = page.getByRole("textbox", {
      name: "AI에게 보낼 메시지",
    })
    await composer.fill("취소 테스트")
    await composer.press("Enter")
    const stop = page.getByRole("button", { name: "응답 중지" })
    await expect(stop).toBeVisible()
    await expect
      .poll(async () => (await fixtureState(page)).commands.length)
      .toBe(1)
    await stop.click()
    await expect(stop).toBeHidden()
    await expect
      .poll(async () => (await fixtureState(page)).cancellations)
      .toEqual([
        {
          runId: "browser-run-1",
          threadId: "browser-thread-1",
        },
      ])

    expect(diagnostics.consoleIssues.splice(0)).toEqual([
      "[assistant-ui] thread list rename failed: SyntaxError: Unexpected end of JSON input",
    ])
    await expectNoBrowserErrors(page, diagnostics)
    await attachEvidence(page, testInfo, "rename-cancel")
  })

  test("routes a thread-load rejection without leaking or rejecting globally", async ({
    page,
  }) => {
    const diagnostics = collectDiagnostics(page)
    await resetFixture(page, "load-error")
    await page.goto("/")
    await selectFixtureThread(page)
    await expect(
      page.getByText(
        "응답을 끝까지 만들지 못했어요."
      )
    ).toBeVisible()
    await expect(page.getByText(/fixture_secret/)).toHaveCount(0)
    await expectNoBrowserErrors(page, diagnostics)
  })

  test("shows a redacted error after one cancellation credential refresh", async ({
    page,
  }) => {
    const diagnostics = collectDiagnostics(page)
    await resetFixture(page, "cancel-auth-failure")
    await page.goto("/")
    await selectFixtureThread(page)
    const composer = page.getByRole("textbox", {
      name: "AI에게 보낼 메시지",
    })
    await composer.fill("취소 인증 갱신 실패 검증")
    await composer.press("Enter")
    const stop = page.getByRole("button", { name: "응답 중지" })
    await expect(stop).toBeVisible()
    await expect
      .poll(async () => (await fixtureState(page)).commands.length)
      .toBe(1)
    await stop.click()

    await expect
      .poll(async () => (await fixtureState(page)).cancellations.length)
      .toBe(2)
    await expect(
      page.getByText(
        "로그인 세션이 만료됐어요."
      )
    ).toBeVisible()
    await expect(page.locator("body")).not.toContainText(
      "PRIVATE_CANCEL_AUTH_BODY_MUST_NOT_RENDER"
    )
    expect(diagnostics.consoleIssues).toEqual([
      expect.stringContaining("401 (Unauthorized)"),
      expect.stringContaining("401 (Unauthorized)"),
    ])
    diagnostics.consoleIssues.length = 0
    await expectNoBrowserErrors(page, diagnostics)
  })

  test("reconnects the native APv2 content stream without duplicating the nested lifecycle", async ({
    page,
  }, testInfo) => {
    const diagnostics = collectDiagnostics(page)
    await resetFixture(page, "reconnect")
    await page.goto("/")
    await selectFixtureThread(page)
    const composer = page.getByRole("textbox", {
      name: "AI에게 보낼 메시지",
    })
    await composer.fill("재연결 검증")
    await composer.press("Enter")

    await expect(
      page.getByText("브라우저 fixture 검색을 계속할까요?")
    ).toBeVisible({ timeout: 12_000 })
    await expect
      .poll(async () => (await fixtureState(page)).reconnectDisconnects)
      .toBe(1)
    await expect
      .poll(
        async () =>
          (await fixtureState(page)).streamSubscriptions.length
      )
      .toBeGreaterThanOrEqual(3)
    await page.getByRole("button", { name: "실행 상세 열기" }).click()
    await expect(
      page.getByText("중첩 작업이 입력을 기다립니다.")
    ).toHaveCount(1)
    expect(diagnostics.consoleIssues).toEqual([
      expect.stringContaining(
        "503 (Service Unavailable)"
      ),
    ])
    diagnostics.consoleIssues.length = 0
    await expectNoBrowserErrors(page, diagnostics)
    await attachEvidence(page, testInfo, "native-reconnect")
  })

  test("reconciles delayed history from authoritative native snapshots", async ({
    page,
  }) => {
    const diagnostics = collectDiagnostics(page)
    await resetFixture(page, "delayed-replay")
    await page.goto("/")
    await selectFixtureThread(page)
    const composer = page.getByRole("textbox", {
      name: "AI에게 보낼 메시지",
    })
    await composer.fill("지연 replay 상관관계 검증")
    await composer.press("Enter")

    await expect(
      page.getByText("브라우저 fixture 검색을 계속할까요?")
    ).toBeVisible({ timeout: 12_000 })
    await expect(page.locator("body")).not.toContainText(
      "STALE_BROWSER_HISTORY_MUST_NOT_RENDER"
    )
    await expectNoBrowserErrors(page, diagnostics)
  })

  test("keeps old nested activity and errors out of a new empty thread", async ({
    page,
  }) => {
    const diagnostics = collectDiagnostics(page)
    await resetFixture(page, "stale-source")
    await page.goto("/")
    await selectFixtureThread(page)
    const composer = page.getByRole("textbox", {
      name: "AI에게 보낼 메시지",
    })
    await composer.fill("새 대화 source 격리 검증")
    await composer.press("Enter")
    await expect
      .poll(async () => (await fixtureState(page)).commands.length)
      .toBe(1)

    await page.getByRole("button", { name: "새 대화" }).click()
    await expect(
      page.getByRole("heading", {
        name: "무엇이 궁금하세요?",
      })
    ).toBeVisible()
    await expect
      .poll(async () => (await fixtureState(page)).staleSourceDeliveries)
      .toBeGreaterThanOrEqual(2)
    await page.getByRole("button", { name: "실행 상세 열기" }).click()
    await expect(
      page.getByText("중첩 작업을 실행 중입니다.")
    ).toHaveCount(0)
    await expect(
      page.getByText(
        "응답을 끝까지 만들지 못했어요."
      )
    ).toHaveCount(0)
    await expect(page.locator("body")).not.toContainText(
      "PRIVATE_STALE_SOURCE_ERROR"
    )
    await expectNoBrowserErrors(page, diagnostics)
  })

  test("keeps two consecutive search turns after reload", async ({ page }, testInfo) => {
    const diagnostics = collectDiagnostics(page)
    await resetFixture(page)
    await page.goto("/")
    await selectFixtureThread(page)
    await page.getByRole("button", { name: "모델 선택" }).click()
    await page.getByRole("menuitemradio", { name: /Terra/ }).click()
    const composer = page.getByRole("textbox", { name: "AI에게 보낼 메시지" })
    for (const turn of [1, 2]) {
      await composer.fill(`연속 검색 ${turn}`)
      if (turn === 1) await composer.press("Enter")
      else await page.getByRole("button", { name: "메시지 보내기" }).click()
      await expect(page.getByText("브라우저 fixture 응답이 완료되었습니다.", { exact: true })).toHaveCount(turn)
      await expect(page.getByRole("button", { name: "응답 중지" })).toBeHidden()
    }
    const commands = (await fixtureState(page)).commands
    expect(commands).toHaveLength(2)
    for (const command of commands) {
      expect(command).toMatchObject({ params: { config: { configurable: { model: "gpt-6.1-terra" } } } })
    }
    await page.reload()
    await selectFixtureThread(page)
    for (const turn of [1, 2]) await expect(page.getByText(`연속 검색 ${turn}`, { exact: true })).toHaveCount(1)
    await expect(page.getByText("브라우저 fixture 응답이 완료되었습니다.", { exact: true })).toHaveCount(2)
    await expectNoBrowserErrors(page, diagnostics)
    await attachEvidence(page, testInfo, "consecutive-searches")
  })

  test("blocks an over-byte composer submission before it reaches APv2", async ({
    page,
  }) => {
    const diagnostics = collectDiagnostics(page)
    await resetFixture(page)
    await page.goto("/")
    await selectFixtureThread(page)
    const composer = page.getByRole("textbox", {
      name: "AI에게 보낼 메시지",
    })
    await composer.fill("가".repeat(6_000))
    await page.getByRole("button", { name: "메시지 보내기" }).click()
    await expect(
      page.getByText("메시지가 너무 깁니다. 16KB 이하로 줄여 주세요.")
    ).toBeVisible()
    expect((await fixtureState(page)).commands).toEqual([])
    await expectNoBrowserErrors(page, diagnostics)
  })
})

test("bootstraps and resumes the public anonymous journey with the native runtime", async ({
  page,
}, testInfo) => {
  const diagnostics = collectDiagnostics(page)
  const tokenRequests: Array<{
    body: string | null
    intent: string | null
  }> = []
  await page.setViewportSize({ width: 390, height: 820 })
  await resetFixture(
    page,
    "public-root-interrupt",
    "anonymous"
  )
  page.on("request", (request) => {
    if (
      new URL(request.url()).pathname ===
      "/api/anonymous-agent-token"
    ) {
      tokenRequests.push({
        body: request.postData(),
        intent: request.headers()["x-agent-token-intent"] ?? null,
      })
    }
  })

  await page.goto("/anonymous")
  await expect(
    page.getByTestId("public-anonymous-runtime-fixture")
  ).toBeVisible()
  await expect(
    page.getByRole("textbox", { name: "AI에게 보낼 메시지" })
  ).toBeVisible({ timeout: 12_000 })
  await expect(page.getByText(/공개 체험 · Luna/)).toBeVisible()
  await expect(
    page.getByRole("button", { name: "모델 선택" })
  ).toHaveCount(0)
  expect(tokenRequests).toEqual([
    { body: null, intent: "anonymous" },
    { body: null, intent: "anonymous" },
    { body: null, intent: "anonymous" },
  ])
  await attachEvidence(page, testInfo, "public-empty")

  const composer = page.getByRole("textbox", {
    name: "AI에게 보낼 메시지",
  })
  const publicQuestion = "공개 익명 경로에서 한글 질문"
  const publicQuestionBubble = page.getByText(publicQuestion, {
    exact: true,
  })
  await composer.dispatchEvent("compositionstart")
  await composer.fill(publicQuestion)
  await composer.press("Enter")
  await expect
    .poll(async () => (await fixtureState(page)).commands.length)
    .toBe(0)
  await attachEvidence(page, testInfo, "public-composing")
  await composer.dispatchEvent("compositionend")
  await composer.press("Enter")
  await expect(
    page.getByText("공개 fixture 검색을 계속할까요?")
  ).toBeVisible({ timeout: 12_000 })
  await expect(
    page.getByRole("textbox", { name: "수정해서 재개할 응답" })
  ).toBeFocused()
  await attachEvidence(page, testInfo, "public-hitl")
  await expect(publicQuestionBubble).toHaveCount(1)
  const interruptedState = await fixtureState(page)
  expect(JSON.stringify(interruptedState.commands[0])).not.toContain(
    '"model"'
  )
  const createdThreadId = interruptedState.streamSubscriptions[0]?.threadId
  if (!createdThreadId) {
    throw new Error("fixture did not record the created public thread")
  }
  expect(createdThreadId).toMatch(/^aui-/)
  expect(interruptedState.messageIdMappings).toHaveLength(1)
  const messageIdMapping = interruptedState.messageIdMappings[0]
  expect(messageIdMapping).toBeDefined()
  if (!messageIdMapping) {
    throw new Error("fixture did not record the guest message ID mapping")
  }
  expect(messageIdMapping.projectedId).toBe(messageIdMapping.clientId)
  expect(messageIdMapping.storedId).not.toBe(messageIdMapping.clientId)
  expect(messageIdMapping.storedId).toBe(
    `guest-user:${messageIdMapping.clientId}:00000000000000000000000000000001`
  )

  await page.getByRole("button", { name: "승인", exact: true }).click()
  await expect(
    page.getByText("브라우저 fixture 응답이 완료되었습니다.")
  ).toBeVisible({ timeout: 12_000 })
  await expect(publicQuestionBubble).toHaveCount(1)
  await attachEvidence(page, testInfo, "public-completed")
  const resumedState = await fixtureState(page)
  expect(resumedState.errors).toEqual([])
  expect(resumedState.responses).toEqual([
    expect.objectContaining({
      namespace: [],
      interrupt_id: "0123456789abcdef0123456789abcdef",
      response: "approve",
    }),
  ])

  await page.reload()
  await expect(
    page.getByRole("textbox", { name: "AI에게 보낼 메시지" })
  ).toBeVisible({ timeout: 12_000 })
  await page.getByRole("button", { name: "대화 목록 열기" }).click()
  await page
    .getByRole("button", { name: new RegExp(publicQuestion) })
    .click()
  await expect(page.getByRole("dialog")).toBeHidden()
  await expect(publicQuestionBubble).toHaveCount(1)
  await expect(
    page.getByText("브라우저 fixture 응답이 완료되었습니다.")
  ).toBeVisible()
  expect(tokenRequests).toEqual([
    { body: null, intent: "anonymous" },
    { body: null, intent: "anonymous" },
    { body: null, intent: "anonymous" },
    { body: null, intent: "anonymous" },
    { body: null, intent: "anonymous" },
  ])
  await expectA11yClean(page)
  await expectNoBrowserErrors(page, diagnostics)
  await attachEvidence(page, testInfo, "public-anonymous-bootstrap")
})

test("retries the public anonymous bootstrap without a challenge", async ({
  page,
}, testInfo) => {
  const diagnostics = collectDiagnostics(page)
  const tokenRequests: Array<string | null> = []
  const externalChallengeRequests: string[] = []
  let remainingRejectedBootstraps = 2
  await page.setViewportSize({ width: 390, height: 820 })
  await resetFixture(page, "default", "anonymous")
  page.on("request", (request) => {
    if (request.url().includes("challenges.cloudflare.com")) {
      externalChallengeRequests.push(request.url())
    }
  })
  await page.route("**/api/anonymous-agent-token", async (route) => {
    tokenRequests.push(route.request().postData())
    if (remainingRejectedBootstraps > 0) {
      remainingRejectedBootstraps -= 1
      await route.fulfill({
        status: 200,
        contentType: "application/json",
        headers: { "cache-control": "no-store" },
        body: JSON.stringify({ error: "fixture unavailable" }),
      })
      return
    }
    await route.fallback()
  })

  await page.goto("/anonymous")
  await expect(
    page.getByRole("heading", {
      name: "공개 체험에 연결하지 못했어요",
    })
  ).toBeVisible()
  expect(tokenRequests).toEqual([null, null])

  await page.getByRole("button", { name: "다시 연결" }).click()
  await expect(
    page.getByRole("textbox", { name: "AI에게 보낼 메시지" })
  ).toBeVisible({ timeout: 12_000 })
  await expect.poll(() => tokenRequests.length).toBe(4)
  expect(tokenRequests).toEqual([null, null, null, null])
  expect(externalChallengeRequests).toEqual([])

  const dimensions = await page.evaluate(() => ({
    clientWidth: document.documentElement.clientWidth,
    scrollWidth: document.documentElement.scrollWidth,
  }))
  expect(dimensions.scrollWidth).toBeLessThanOrEqual(
    dimensions.clientWidth
  )
  await expectA11yClean(page)
  await expectNoBrowserErrors(page, diagnostics)
  await attachEvidence(page, testInfo, "public-anonymous-retry")
})

test("does not focus the composer on arrival at phone width", async ({ page }) => {
  // Focus opens the on-screen keyboard, which covers the welcome copy and the
  // suggestions. Desktop still autofocuses.
  await page.setViewportSize({ width: 390, height: 844 })
  await resetFixture(page)
  await page.goto("/")
  const composer = page.getByRole("textbox", { name: "AI에게 보낼 메시지" })
  await expect(composer).toBeVisible()
  await expect(composer).not.toBeFocused()

  await page.setViewportSize({ width: 1280, height: 800 })
  await page.reload()
  await expect(page.getByRole("textbox", { name: "AI에게 보낼 메시지" })).toBeFocused()
})

test("keeps the welcome input and suggestions readable on mobile and in dark mode", async ({ page }, testInfo) => {
  await resetFixture(page)
  await page.goto("/")
  const composer = page.getByRole("textbox", { name: "AI에게 보낼 메시지" })
  for (const [width, height, dark] of [[1280, 800, false], [390, 844, false], [1280, 800, true], [390, 600, true]] as const) {
    await page.setViewportSize({ width, height })
    await page.evaluate(async (enabled) => {
      document.documentElement.classList.toggle("dark", enabled)
      await Promise.all(document.getAnimations()
        .filter((animation) => animation.effect?.getComputedTiming().iterations !== Infinity)
        .map((animation) => animation.finished.catch(() => {})))
    }, dark)
    await composer.scrollIntoViewIfNeeded()
    await expect(composer).toBeInViewport({ ratio: 1 })
    const inputBox = await composer.boundingBox()
    const modelBox = await page.getByRole("button", { name: "모델 선택" }).boundingBox()
    expect(modelBox!.y).toBeGreaterThan(inputBox!.y)
    await expect(page.getByRole("button", { name: "LangGraph 글 찾기", exact: true })).toBeVisible()
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBe(true)
    await expectA11yClean(page)
    await attachEvidence(page, testInfo, `welcome-${width}-${height}-${dark ? "dark" : "light"}`)
  }
})

test("has no horizontal overflow at supported widths and honors reduced motion", async ({
  browser,
}, testInfo) => {
  test.setTimeout(60_000)
  for (const width of [320, 390, 768, 1440]) {
    const context = await browser.newContext({
      reducedMotion: "reduce",
      viewport: { width, height: 820 },
    })
    const page = await context.newPage()
    const diagnostics = collectDiagnostics(page)
    await resetFixture(page)
    await page.goto("/")
    await expect(
      page.getByTestId("production-native-runtime-fixture")
    ).toBeVisible()
    expect(await page.getByRole("button", { name: "LangGraph 글 찾기", exact: true })
      .evaluate((element) => getComputedStyle(element).animationName)).toBe("none")
    await selectFixtureThread(page)
    const composer = page.getByRole("textbox", {
      name: "AI에게 보낼 메시지",
    })
    await composer.fill(`반응형 ${width}px 검증`)
    await composer.press("Enter")
    await expect(
      page.getByText("브라우저 fixture 검색을 계속할까요?")
    ).toBeVisible()
    const dimensions = await page.evaluate(() => ({
      clientWidth: document.documentElement.clientWidth,
      scrollWidth: document.documentElement.scrollWidth,
    }))
    expect(dimensions.scrollWidth).toBeLessThanOrEqual(
      dimensions.clientWidth
    )
    const reducedMotionControl =
      width < 768
        ? page.getByRole("button", { name: "대화 목록 열기" })
        : page.getByRole("button", { name: "새 대화" })
    expect(
      await reducedMotionControl.evaluate(
        (element) => getComputedStyle(element).transitionProperty
      )
    ).toBe("none")
    await expectA11yClean(page)
    await expectNoBrowserErrors(page, diagnostics)
    await testInfo.attach(`responsive-${width}-${revision}.png`, {
      body: await page.screenshot(),
      contentType: "image/png",
    })
    await context.close()
  }
})

for (const width of [390, 1280, 2560]) {
  test(`keeps the composer anchored and scrolls long answers independently at ${width}px`, async ({ page }, testInfo) => {
    const height = width === 2560 ? 1440 : 844
    await page.setViewportSize({ width, height })
    await resetFixture(page)
    await page.goto("/")
    await expect(page.getByText("연결됨", { exact: true })).toBeVisible()
    const composer = page.getByRole("textbox", { name: "AI에게 보낼 메시지" })
    await settleChatLayout(page)
    const initialBox = (await composer.boundingBox())!
    const headingBox = (await page.getByRole("heading", { name: "무엇이 궁금하세요?" }).boundingBox())!
    expect(initialBox.y).toBeLessThan(height * 0.65)
    const suggestion = page.getByRole("button", { name: "LangGraph 글 찾기", exact: true })
    const suggestionBox = (await suggestion.boundingBox())!
    if (width < 640) {
      // The on-screen keyboard covers everything under the composer, so suggestions
      // sit between the welcome copy and the composer on touch viewports.
      expect(suggestionBox.y).toBeGreaterThan(headingBox.y + headingBox.height)
      expect(suggestionBox.y + suggestionBox.height).toBeLessThanOrEqual(initialBox.y)
      expect(suggestionBox.y - headingBox.y - headingBox.height).toBeLessThan(120)
    } else {
      expect(initialBox.y - headingBox.y - headingBox.height).toBeLessThan(120)
      expect(suggestionBox.y).toBeGreaterThan(initialBox.y + initialBox.height)
    }
    await attachEvidence(page, testInfo, "layout-empty")
    await composer.fill("연속 검색 레이아웃 검증")
    await attachEvidence(page, testInfo, "layout-input")
    await composer.press("Enter")
    await expect(page.getByText("레이아웃 답변 끝", { exact: true })).toBeInViewport()
    const viewport = page.getByLabel("대화 메시지", { exact: true })
    await settleChatLayout(page)
    const conversationY = (await composer.boundingBox())!.y
    expect(conversationY).toBeGreaterThan(initialBox.y)
    expect(await viewport.evaluate((element) => element.scrollHeight > element.clientHeight)).toBe(true)
    expect(await page.evaluate(() => window.scrollY)).toBe(0)
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBe(true)
    await attachEvidence(page, testInfo, "layout-answer-bottom")
    await viewport.hover()
    await page.mouse.wheel(0, -10_000)
    await expect(page.getByText("레이아웃 문단 1", { exact: true })).toBeInViewport()
    const scroll = page.getByRole("button", { name: "최신 메시지로 이동" })
    await expect(scroll).toBeVisible()
    const scrollTop = await viewport.evaluate((element) => element.scrollTop)
    await composer.fill("작성 중인 후속 질문")
    expect(await viewport.evaluate((element) => element.scrollTop)).toBe(scrollTop)
    expect((await composer.boundingBox())!.y).toBeCloseTo(conversationY, 0)
    await attachEvidence(page, testInfo, "layout-reading-history")
    await scroll.click()
    await expect(page.getByText("레이아웃 답변 끝", { exact: true })).toBeInViewport()
    await expect(scroll).toBeHidden()
    await expect(composer).toHaveValue("작성 중인 후속 질문")
    const table = page.getByRole("region", { name: "답변 표" })
    await table.scrollIntoViewIfNeeded()
    expect(await table.evaluate((element) => element.scrollWidth > element.clientWidth)).toBe(true)
    await table.focus()
    await table.press("ArrowRight")
    await expect.poll(() => table.evaluate((element) => element.scrollLeft)).toBeGreaterThan(0)
    expect(await page.evaluate(() => window.scrollY)).toBe(0)
    await attachEvidence(page, testInfo, "layout-table-scroll")
    await composer.fill(Array.from({ length: 20 }, (_, index) => `여러 줄 초안 ${index + 1}`).join("\n"))
    await page.setViewportSize({ width, height: 420 })
    await expect(composer).toBeInViewport({ ratio: 1 })
    await expect(page.getByRole("button", { name: "메시지 보내기" })).toBeInViewport({ ratio: 1 })
    expect(await composer.evaluate((element) => element.scrollHeight > element.clientHeight)).toBe(true)
    expect(await viewport.evaluate((element) => element.clientHeight)).toBeGreaterThan(0)
    await attachEvidence(page, testInfo, "layout-short-viewport")
    await page.setViewportSize({ width, height })
    await page.getByRole("button", { name: "새 대화", exact: true }).click()
    await expect(page.getByRole("heading", { name: "무엇이 궁금하세요?" })).toBeVisible()
    await settleChatLayout(page)
    expect((await composer.boundingBox())!.y).toBeCloseTo(initialBox.y, 0)
    await attachEvidence(page, testInfo, "layout-new-thread")
  })
}

test("keeps the empty welcome reachable when the viewport shrinks", async ({ page }, testInfo) => {
  await page.setViewportSize({ width: 844, height: 844 })
  await resetFixture(page)
  await page.goto("/")
  await expect(page.getByText("연결됨", { exact: true })).toBeVisible()
  await page.getByRole("textbox", { name: "AI에게 보낼 메시지" }).fill("작성 중인 질문")
  await page.setViewportSize({ width: 844, height: 320 })
  await settleChatLayout(page)
  const viewport = page.getByLabel("대화 메시지", { exact: true })
  await viewport.evaluate((element) => { element.scrollTop = 0 })
  const heading = page.getByRole("heading", { name: "무엇이 궁금하세요?" })
  expect((await heading.boundingBox())!.y).toBeGreaterThanOrEqual((await viewport.boundingBox())!.y)
  await heading.scrollIntoViewIfNeeded()
  await expect(heading).toBeInViewport()
  await attachEvidence(page, testInfo, "short-welcome-heading")
  const subtitle = page.getByText("기술 글과 프로젝트에 대해 물어보세요.", { exact: true })
  await subtitle.scrollIntoViewIfNeeded()
  await expect(subtitle).toBeInViewport()
  await expect(page.getByRole("textbox", { name: "AI에게 보낼 메시지" })).toHaveValue("작성 중인 질문")
  await attachEvidence(page, testInfo, "short-welcome-subtitle")
})
