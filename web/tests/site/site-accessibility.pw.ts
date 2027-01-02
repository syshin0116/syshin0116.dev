import AxeBuilder from "@axe-core/playwright"
import { expect, test, type Page, type TestInfo } from "@playwright/test"
import fs from "node:fs"
import path from "node:path"
import { blogPath } from "../../lib/blog-permalinks"

const REPRESENTATIVE_HREF =
  "/blog/Dev/2026-07-16-Azure B시리즈 CPU 크레딧과 CI 러너 장애"
const REPRESENTATIVE_TITLE =
  "Azure B시리즈 CPU 크레딧 고갈로 CI가 무너진 날"
const SITE_BASE_URL =
  process.env.SITE_BASE_URL?.trim() || "http://127.0.0.1:3129"
const SITE_ORIGIN = new URL(SITE_BASE_URL).origin
const EXPECTED_DEPLOYMENT_SHA = process.env.EXPECTED_DEPLOYMENT_SHA?.trim()

interface BrowserDiagnostics {
  consoleProblems: string[]
  firstPartyFailures: string[]
  requestFailures: string[]
}

const diagnosticsByPage = new WeakMap<Page, BrowserDiagnostics>()

async function stubSignedOutSession(page: Page): Promise<void> {
  await page.route("**/api/auth/session", async (route) => {
    await route.fulfill({
      status: 200,
      contentType: "application/json",
      headers: { "cache-control": "no-store" },
      body: "null",
    })
  })
}

async function expectNoHorizontalOverflow(page: Page): Promise<void> {
  const metrics = await page.evaluate(() => ({
    bodyClientWidth: document.body.clientWidth,
    bodyScrollWidth: document.body.scrollWidth,
    rootClientWidth: document.documentElement.clientWidth,
    rootScrollWidth: document.documentElement.scrollWidth,
  }))
  expect(metrics.bodyScrollWidth).toBeLessThanOrEqual(metrics.bodyClientWidth)
  expect(metrics.rootScrollWidth).toBeLessThanOrEqual(metrics.rootClientWidth)
}

async function expectA11yClean(page: Page): Promise<void> {
  const result = await new AxeBuilder({ page })
    .withTags(["wcag2a", "wcag2aa", "wcag21a", "wcag21aa"])
    .analyze()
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

async function attachScreenshot(
  page: Page,
  testInfo: TestInfo,
  name: string
): Promise<void> {
  await testInfo.attach(`${name}.png`, {
    body: await page.screenshot(),
    contentType: "image/png",
  })
}

function isGiscusDiscussionNotFound(text: string, sourceUrl: string): boolean {
  if (!sourceUrl.startsWith("https://giscus.app/")) return false
  if (text.startsWith("[giscus] Discussion not found")) return true
  return (
    sourceUrl.startsWith("https://giscus.app/api/discussions") &&
    text === "Failed to load resource: the server responded with a status of 404 ()"
  )
}

test.beforeEach(async ({ page }) => {
  const diagnostics: BrowserDiagnostics = {
    consoleProblems: [],
    firstPartyFailures: [],
    requestFailures: [],
  }
  diagnosticsByPage.set(page, diagnostics)
  page.on("pageerror", (error) => diagnostics.consoleProblems.push(error.message))
  page.on("console", (message) => {
    // Chromium readback warnings are emitted by screenshots of WebGL canvases.
    if (message.type() === "warning" && /^\[.WebGL-[^\]]+\]GL Driver Message .*GPU stall due to ReadPixels/.test(message.text())) return
    // YouTube's copy-paste embed code lists `web-share` in the iframe `allow`
    // attribute, which this Chromium build does not recognize; it is harmless.
    if (message.type() === "warning" && message.text() === "Unrecognized feature: 'web-share'.") return
    // Next.js preloads route CSS when links enter the viewport, before navigation.
    if (message.type() === "warning" && message.text().startsWith(`The resource ${SITE_ORIGIN}/_next/static/`) && message.text().includes(".css was preloaded using link preload but not used")) return
    // The giscus comments iframe sometimes logs a failed fetch to its own API.
    // Only that third-party failure is ignored; the stack must start in giscus code.
    if (message.type() === "error" && /^TypeError: Failed to fetch\n\s+at [^\n]*\(https:\/\/giscus\.app\//.test(message.text())) return
    // A post with no comments yet has no giscus discussion: giscus.app answers its
    // discussion lookup with 404 and logs that from its own frame. Both logs are
    // ignored only when Chromium attributes them to giscus.app.
    if (message.type() === "error" && isGiscusDiscussionNotFound(message.text(), message.location().url)) return
    if (message.type() === "error" || message.type() === "warning") {
      diagnostics.consoleProblems.push(`${message.type()}: ${message.text()}`)
    }
  })
  page.on("response", (response) => {
    const url = new URL(response.url())
    if (url.origin === SITE_ORIGIN && response.status() >= 400) {
      diagnostics.firstPartyFailures.push(
        `${response.status()} ${response.request().method()} ${url.pathname}`
      )
    }
  })
  page.on("requestfailed", (request) => {
    const url = new URL(request.url())
    // Next.js cancels an in-flight RSC fetch when a newer navigation supersedes it.
    const supersededRsc = request.headers()["rsc"] === "1" && request.failure()?.errorText === "net::ERR_ABORTED"
    if (url.origin === SITE_ORIGIN && !supersededRsc) {
      diagnostics.requestFailures.push(
        `${request.method()} ${url.pathname}: ${request.failure()?.errorText ?? "unknown"}`
      )
    }
  })
  await stubSignedOutSession(page)
  if (new URL(SITE_ORIGIN).hostname === "127.0.0.1") {
    for (const path of ["/_vercel/insights/script.js", "/_vercel/speed-insights/script.js"]) {
      await page.route(`${SITE_ORIGIN}${path}`, route => route.fulfill({ status: 200, contentType: "application/javascript", body: "" }))
    }
  }
})

test.afterEach(async ({ page }) => {
  const diagnostics = diagnosticsByPage.get(page)
  expect(diagnostics?.consoleProblems ?? []).toEqual([])
  expect(diagnostics?.firstPartyFailures ?? []).toEqual([])
  expect(diagnostics?.requestFailures ?? []).toEqual([])
})

test("served revision matches the requested production commit", async ({
  request,
}, testInfo) => {
  test.skip(testInfo.project.name !== "site-desktop", "single-project contract")
  test.skip(!EXPECTED_DEPLOYMENT_SHA, "production-only contract")

  const response = await request.get("/api/deployment-revision")
  expect(response.status()).toBe(200)
  expect(response.headers()["cache-control"]).toBe("no-store, max-age=0")
  const revision = await response.json()
  expect(revision).toMatchObject({
    schemaVersion: 1,
    gitSha: EXPECTED_DEPLOYMENT_SHA,
  })
  expect(revision.deploymentId).toMatch(/^dpl_[A-Za-z0-9]+$/)
  expect(revision.deploymentUrl).toMatch(/\.vercel\.app$/)
})

test("signed-out home has semantic landmarks and accessible controls", async ({
  page,
}, testInfo) => {
  await page.goto("/")

  await expect(page.locator("main")).toHaveCount(1)
  await expect(page.getByRole("heading", { name: "AI 검색 실험실" })).toBeVisible()
  await expect(
    page.getByRole("link", { name: "최근 블로그 포스트 전체 보기" })
  ).toBeVisible()
  await expect(
    page.getByRole("link", { name: "최근 프로젝트 전체 보기" })
  ).toBeVisible()
  await expect(page.getByRole("heading", { level: 3 }).first()).toBeVisible()
  await expect(
    page.getByRole("link", { name: "GitHub 프로필 열기" }).first()
  ).toBeVisible()
  if (testInfo.project.name === "site-mobile") await page.getByRole("button", { name: "메뉴 열기" }).click()
  await expect(
    page.getByRole("button", { name: /모드로 전환|테마 전환/ })
  ).toBeVisible()

  if (testInfo.project.name === "site-mobile") await page.keyboard.press("Escape")
  await expectNoHorizontalOverflow(page)
  await expectA11yClean(page)
  await attachScreenshot(page, testInfo, "signed-out-home")
  await page.getByRole("heading", { level: 3 }).nth(2).scrollIntoViewIfNeeded()
  await expectNoHorizontalOverflow(page)
  await attachScreenshot(page, testInfo, "home-recent-content")
  await page.getByRole("heading", { level: 3 }).last().scrollIntoViewIfNeeded()
  await attachScreenshot(page, testInfo, "home-projects")
})

test("login is exposed as the primary page heading", async ({ page }, testInfo) => {
  test.skip(testInfo.project.name !== "site-desktop", "desktop journey")
  await page.goto("/login")

  await expect(page.locator("main")).toHaveCount(1)
  await expect(
    page.getByRole("heading", { level: 1, name: "Welcome back" })
  ).toBeVisible()
  await expect(
    page.getByRole("button", { name: "Continue with Google" })
  ).toBeVisible()
  await expectNoHorizontalOverflow(page)
  await expectA11yClean(page)
  await attachScreenshot(page, testInfo, "login")
})

test("representative post is keyboard-labelled and WCAG clean", async ({
  page,
}, testInfo) => {
  test.skip(testInfo.project.name !== "site-desktop", "desktop journey")
  await page.goto(REPRESENTATIVE_HREF)

  await expect(
    page.getByRole("heading", { level: 1, name: REPRESENTATIVE_TITLE })
  ).toBeVisible()
  for (const name of [
    "Main",
    "블로그 탐색",
    "현재 위치",
    "이전 및 다음 글",
    "목차",
  ]) {
    await expect(page.getByRole("navigation", { name })).toHaveCount(1)
  }

  const collapsedFolder = page
    .getByRole("navigation", { name: "블로그 탐색" })
    .getByRole("button", { name: /펼치기$/ })
    .first()
  const controlledId = await collapsedFolder.getAttribute("aria-controls")
  expect(controlledId).toBeTruthy()
  await expect(page.locator(`#${controlledId}`)).toHaveAttribute("inert", "")

  const graph = page.getByRole("group", { name: "관련 콘텐츠 그래프" })
  await expect(graph).toBeVisible()
  await expect(graph.getByRole("link").first()).toBeVisible()

  await expectNoHorizontalOverflow(page)
  await expectA11yClean(page)
  await attachScreenshot(page, testInfo, "representative-post-desktop")

  await page.getByRole("button", { name: "다크 모드로 전환" }).click()
  await expect(page.locator("html")).toHaveClass(/dark/)
  await expect(
    page.getByRole("button", { name: "라이트 모드로 전환" })
  ).toBeVisible()
  await expectA11yClean(page)
  await attachScreenshot(page, testInfo, "representative-post-desktop-dark")
})

test("representative post does not overflow a mobile viewport", async ({
  page,
}, testInfo) => {
  test.skip(testInfo.project.name !== "site-mobile", "mobile journey")
  await page.goto(REPRESENTATIVE_HREF)

  await expect(
    page.getByRole("heading", { level: 1, name: REPRESENTATIVE_TITLE })
  ).toBeVisible()
  await expectNoHorizontalOverflow(page)
  await expectA11yClean(page)
  await attachScreenshot(page, testInfo, "representative-post-mobile")
})

test("plain code blocks are keyboard-scrollable in the served HTML", async ({
  page,
  request,
}, testInfo) => {
  test.skip(testInfo.project.name !== "site-mobile", "mobile journey")
  // Pick the post from the generated pages so editing one post cannot break this.
  // Posts with images are left out because image hosts refuse a localhost referrer.
  const plainBlocks = (html: string) => html.match(/<pre(?![^>]*data-language)[^>]*>/g) ?? []
  const post = generatedPages().filter(page => !page.html.includes("<img")).reduce((best, candidate) =>
    plainBlocks(candidate.html).length > plainBlocks(best.html).length ? candidate : best
  )
  const count = plainBlocks(post.html).length
  expect(count, "no post has a plain code block").toBeGreaterThan(0)

  const serverResponse = await request.get(blogPath(post.slug))
  expect(serverResponse.ok()).toBe(true)
  const serverHtml = await serverResponse.text()
  expect(serverHtml.split('<pre tabindex="0"><code>').length - 1).toBeGreaterThanOrEqual(count)

  await page.goto(blogPath(post.slug))
  const plainCodeBlocks = page.locator(".prose pre:not([data-language])")
  await expect(plainCodeBlocks).toHaveCount(count)
  for (const codeBlock of await plainCodeBlocks.all()) {
    await expect(codeBlock).toHaveAttribute("tabindex", "0")
  }
})

// Display math, video embeds, wide tables, long code, diagrams, and long
// summaries are what pushed posts past a 390px viewport before; check the post
// with the most of each so new content cannot quietly reintroduce it.
const OVERFLOW_PRONE_FEATURES: Record<string, (page: GeneratedPage) => number> = {
  "display math": page => page.html.split('class="katex-display"').length - 1,
  "video embed": page => page.html.split("youtube.com/embed").length - 1,
  "wide table": page => Math.max(0, ...[...page.html.matchAll(/<tr>([\s\S]*?)<\/tr>/g)].map(row => row[1].split("<td").length - 1)),
  "code block": page => page.html.split("<pre").length - 1,
  diagram: page => page.html.split("<svg").length - 1,
  "long summary": page => (typeof page.frontmatter.summary === "string" ? page.frontmatter.summary.length : 0),
}

interface GeneratedPage {
  slug: string
  html: string
  frontmatter: Record<string, unknown>
}

function generatedPages(): GeneratedPage[] {
  const root = path.join(process.cwd(), ".generated", "pages")
  return fs
    .readdirSync(root, { recursive: true, encoding: "utf-8" })
    .filter(file => file.endsWith(".json"))
    .sort()
    .map(file => {
      const data = JSON.parse(fs.readFileSync(path.join(root, file), "utf-8"))
      return { slug: file.replace(/\.json$/, "").split(path.sep).join("/"), html: data.html, frontmatter: data.frontmatter }
    })
    .filter(page => page.frontmatter.draft !== true && page.frontmatter.published !== false)
}

test("posts with overflow-prone content stay within a mobile viewport", async ({ page }, testInfo) => {
  test.skip(testInfo.project.name !== "site-mobile", "mobile journey")
  test.setTimeout(180_000)
  // Keep the check hermetic: image hosts such as imgur refuse a localhost
  // referrer, and embedded players only add console noise. Third-party images
  // become a 2000px-wide placeholder, so the check also proves images are
  // constrained by the page CSS.
  await page.route(url => url.origin !== SITE_ORIGIN, route => {
    const kind = route.request().resourceType()
    if (kind === "image") {
      return route.fulfill({
        contentType: "image/svg+xml",
        body: '<svg xmlns="http://www.w3.org/2000/svg" width="2000" height="200"/>',
      })
    }
    const contentType = { document: "text/html", script: "application/javascript", stylesheet: "text/css" }[kind] ?? "text/plain"
    return route.fulfill({ contentType, body: "" })
  })
  const pages = generatedPages()
  for (const [feature, score] of Object.entries(OVERFLOW_PRONE_FEATURES)) {
    const ranked = pages.map(candidate => ({ candidate, value: score(candidate) })).filter(entry => entry.value > 0)
    expect(ranked.length, `no post has ${feature}`).toBeGreaterThan(0)
    const { candidate } = ranked.reduce((best, entry) => (entry.value > best.value ? entry : best))
    await test.step(`${feature}: ${candidate.slug}`, async () => {
      await page.goto(blogPath(candidate.slug))
      await expect(page.locator("article.prose")).toBeVisible()
      await expectNoHorizontalOverflow(page)
    })
  }
})

test("mobile menu traps focus, closes with Escape, and restores focus", async ({
  page,
}, testInfo) => {
  test.skip(testInfo.project.name !== "site-mobile", "mobile journey")
  await page.goto("/")
  await expect(page.getByRole("heading", { name: "AI 검색 실험실" })).toBeVisible()

  const menuButton = page.getByRole("button", { name: "메뉴 열기" })
  await menuButton.click()
  const dialog = page.getByRole("dialog", { name: "사이트 메뉴" })
  await expect(dialog).toBeVisible()
  await expectA11yClean(page)
  await expect
    .poll(() => dialog.evaluate((element) => element.contains(document.activeElement)))
    .toBe(true)
  await page.keyboard.press("Shift+Tab")
  expect(await dialog.evaluate((element) => element.contains(document.activeElement))).toBe(true)
  await attachScreenshot(page, testInfo, "mobile-menu-open")

  await page.keyboard.press("Escape")
  await expect(dialog).toBeHidden()
  await expect(menuButton).toBeFocused()

  await menuButton.click()
  await dialog.getByRole("link", { name: "Home", exact: true }).click()
  await expect(page).toHaveURL(/\/?reset=true$/)
  await expect(dialog).toBeHidden()

  await expectNoHorizontalOverflow(page)
  await expectA11yClean(page)
  await attachScreenshot(page, testInfo, "mobile-menu-closed")
})


test("note filters survive reload and search opens a matching blog note", async ({ page }, testInfo) => {
  await page.goto("/blog")
  await page.getByRole("combobox", { name: "태그", exact: true }).selectOption("AI")
  await page.getByRole("combobox", { name: "정렬", exact: true }).selectOption("title")
  await expect(page).toHaveURL(/tag=AI&sort=title/)
  await page.reload()
  await expect(page.getByRole("combobox", { name: "태그", exact: true })).toHaveValue("AI")
  await expect(page.getByRole("combobox", { name: "정렬", exact: true })).toHaveValue("title")
  await expectA11yClean(page)
  await attachScreenshot(page, testInfo, "filtered-notes")
  await page.keyboard.press("Control+k")
  const search = page.getByRole("dialog", { name: "Search notes" })
  await search.getByRole("combobox").fill("Azure CPU")
  const match = search.getByRole("option").filter({ hasText: REPRESENTATIVE_TITLE })
  await expect(match).toBeVisible()
  await expectA11yClean(page)
  await match.click()
  await expect(page.getByRole("heading", { level: 1, name: REPRESENTATIVE_TITLE })).toBeVisible()
  await expect(search).toBeHidden()
  await expectNoHorizontalOverflow(page)
})

for (const route of ["/", "/projects", "/about"]) {
  test(`search opens from the header on ${route}`, async ({ page }) => {
    await page.goto(route)
    await page.getByRole("button", { name: /^(Search ⌘K|블로그 검색 열기)$/ }).click()
    const search = page.getByRole("dialog", { name: "Search notes" })
    await search.getByRole("combobox").fill("Azure CPU")
    await search.getByRole("option").filter({ hasText: REPRESENTATIVE_TITLE }).click()
    await expect(page.getByRole("heading", { level: 1, name: REPRESENTATIVE_TITLE })).toBeVisible()
  })
}

test("graph exploration preserves selection and keyboard navigation", async ({ page }, testInfo) => {
  await page.emulateMedia({ reducedMotion: "reduce" })
  await page.goto(REPRESENTATIVE_HREF)
  if (testInfo.project.name === "site-mobile") await page.locator(".reading-toc > summary").click()
  const inlineGraph = page.getByRole("group", { name: "관련 콘텐츠 그래프" }).locator(".graph-surface")
  await inlineGraph.scrollIntoViewIfNeeded()
  await expect(inlineGraph).toHaveAttribute("data-status", "ready")
  const explore = page.getByRole("button", { name: "Explore", exact: true })
  await explore.click()
  const dialog = page.getByRole("dialog", { name: "연결된 글 탐색" })
  const canvas = dialog.locator(".graph-canvas")
  await expect(dialog.getByRole("button", { name: "Fit graph" })).toBeEnabled()
  await expect(canvas.locator('[data-node]')).not.toHaveCount(0)
  const current = canvas.locator('[data-current="true"]')
  await current.focus()
  await current.press("ArrowRight")
  await page.keyboard.press("Enter")
  await expect(canvas.locator('[data-selected="true"]')).toHaveCount(1)
  await dialog.getByRole("button", { name: "All notes", exact: true }).click()
  await expect(dialog.getByRole("button", { name: "Fit graph" })).toBeEnabled()
  await dialog.getByRole("textbox", { name: "Find a graph node" }).fill("Azure")
  await expect(dialog.getByRole("button").filter({ hasText: REPRESENTATIVE_TITLE })).toBeVisible()
  await dialog.getByRole("button").filter({ hasText: REPRESENTATIVE_TITLE }).click()
  await expect(dialog.getByRole("link", { name: "Open note" })).toHaveAttribute("href", /\/blog\/[a-z0-9-]+$/)
  await expectA11yClean(page)
  await attachScreenshot(page, testInfo, "graph-exploration")
  await page.keyboard.press("Escape")
  await expect(explore).toBeFocused()
})


test("spatial graph loads on demand and keeps selection across view modes", async ({ page }, testInfo) => {
  await page.emulateMedia({ reducedMotion: "reduce" })
  const viewerRequests: string[] = []
  page.on("request", request => { if (request.url().includes("/graph-viewer/")) viewerRequests.push(request.url()) })
  await page.goto(REPRESENTATIVE_HREF)
  if (testInfo.project.name === "site-mobile") await page.locator(".reading-toc > summary").click()
  const inlineGraph = page.getByRole("group", { name: "관련 콘텐츠 그래프" }).locator(".graph-surface")
  await inlineGraph.scrollIntoViewIfNeeded()
  await expect(inlineGraph).toHaveAttribute("data-status", "ready")
  await page.getByRole("button", { name: "Explore", exact: true }).click()
  const dialog = page.getByRole("dialog", { name: "연결된 글 탐색" })
  await expect(dialog.getByRole("button", { name: "Fit graph" })).toBeEnabled()
  expect(viewerRequests).toEqual([])
  await dialog.getByRole("button", { name: "All notes", exact: true }).click()
  await dialog.getByRole("button", { name: "3D", exact: true }).click()
  const frame = page.frameLocator('iframe[title="3D 그래프"]')
  await expect(frame.locator("canvas")).toBeVisible({ timeout: 20000 })
  await expect(frame.locator("#graph")).toHaveAttribute("data-fitted", "true")
  await expect(dialog.getByRole("button", { name: "화면에 맞추기" })).toBeVisible()
  await dialog.getByRole("textbox", { name: "Find a graph node" }).fill("Azure")
  await dialog.getByRole("button").filter({ hasText: REPRESENTATIVE_TITLE }).click()
  await expect(frame.locator("#label")).toHaveText(REPRESENTATIVE_TITLE)
  await expect(dialog.getByRole("link", { name: "Open note" })).toHaveAttribute("href", /\/blog\/[a-z0-9-]+$/)
  await expectNoHorizontalOverflow(page)
  await attachScreenshot(page, testInfo, "graph-3d")
  for (const mode of ["VR", "AR"]) {
    await dialog.getByRole("button", { name: mode, exact: true }).click()
    await expect(dialog.locator("iframe")).toHaveCount(0)
    await expect(dialog.getByRole("button", { name: mode === "VR" ? "VR 미리보기 시작" : "AR 카메라 시작", exact: true })).toBeVisible()
    await attachScreenshot(page, testInfo, `graph-${mode.toLowerCase()}-entry`)
  }
  await dialog.getByRole("button", { name: "2D", exact: true }).click()
  await expect(dialog.getByRole("button", { name: "Fit graph" })).toBeEnabled()
  await expect(dialog.locator('[data-selected="true"]')).toHaveCount(1)
  await page.keyboard.press("Escape")
  await expect(page.locator('iframe[src*="graph-viewer"]')).toHaveCount(0)
})


test("VR preview starts explicitly and denied AR can return to 2D", async ({ page }, testInfo) => {
  test.skip(testInfo.project.name !== "site-desktop", "device-entry contract")
  await page.addInitScript(() => {
    if (navigator.mediaDevices) navigator.mediaDevices.getUserMedia = () => Promise.reject(new DOMException("Test camera denial", "NotAllowedError"))
  })
  await page.goto(REPRESENTATIVE_HREF)
  const inlineGraph = page.getByRole("group", { name: "관련 콘텐츠 그래프" }).locator(".graph-surface")
  await inlineGraph.scrollIntoViewIfNeeded()
  await expect(inlineGraph).toHaveAttribute("data-status", "ready")
  await page.getByRole("button", { name: "Explore", exact: true }).click()
  const dialog = page.getByRole("dialog", { name: "연결된 글 탐색" })
  await dialog.getByRole("button", { name: "VR", exact: true }).click()
  await dialog.getByRole("button", { name: "VR 미리보기 시작", exact: true }).click()
  await expect(page.frameLocator('iframe[title="VR 그래프"]').locator("canvas")).toBeVisible({ timeout: 20000 })
  await expect(dialog.getByRole("button", { name: "VR 종료", exact: true })).toBeVisible()
  await attachScreenshot(page, testInfo, "graph-vr-preview")
  await dialog.getByRole("button", { name: "VR 종료", exact: true }).click()
  await expect(dialog.locator("iframe")).toHaveCount(0)
  await dialog.getByRole("button", { name: "AR", exact: true }).click()
  await dialog.getByRole("button", { name: "AR 카메라 시작", exact: true }).click()
  await expect(dialog.getByRole("alert")).toContainText("카메라", { timeout: 20000 })
  await expect(dialog.locator("iframe")).toHaveCount(0)
  await attachScreenshot(page, testInfo, "graph-ar-denied")
  await dialog.getByRole("button", { name: "2D로 돌아가기", exact: true }).click()
  await expect(dialog.getByRole("button", { name: "Fit graph" })).toBeEnabled()
  const diagnostics = diagnosticsByPage.get(page)!
  const vendorWarnings = new Set([
    "warning: THREE.WARNING: Multiple instances of Three.js being imported.",
    "warning: WARNING: Multiple instances of Three.js being imported.",
    "warning: ArMarkerControls: 'markersAreaEnabled' is not a property of this material.",
  ])
  const observed = diagnostics.consoleProblems.filter(message => vendorWarnings.has(message))
  if (observed.length) testInfo.annotations.push({ type: "upstream-warning", description: [...new Set(observed)].join("; ") })
  diagnostics.consoleProblems = diagnostics.consoleProblems.filter(message => !vendorWarnings.has(message))
})

test("project summaries stay visible and cards support keyboard navigation without hover reflow", async ({ page }, testInfo) => {
  await page.goto("/projects")
  const links = page.locator('main a[href^="/projects/"]')
  expect(await links.count()).toBeGreaterThan(1)
  const first = links.first()
  const destination = await first.getAttribute("href")
  const title = await first.locator("h2").innerText()
  await expect(first.locator("p").last()).toBeVisible()
  await attachScreenshot(page, testInfo, "projects-at-rest")

  if (testInfo.project.name === "site-desktop") {
    const before = await links.nth(1).boundingBox()
    await first.hover()
    await expect.poll(async () => (await links.nth(1).boundingBox())?.y).toBe(before?.y)
    await attachScreenshot(page, testInfo, "projects-hover")
  }
  await expectNoHorizontalOverflow(page)
  await expectA11yClean(page)

  for (let step = 0; step < 20 && !(await first.evaluate(element => element === document.activeElement)); step++) {
    await page.keyboard.press("Tab")
  }
  await expect(first).toBeFocused()
  await attachScreenshot(page, testInfo, "project-keyboard-focus")
  await page.keyboard.press("Enter")
  await expect(page).toHaveURL(new RegExp(`${destination}$`))
  await expect(page.getByRole("heading", { level: 1, name: title, exact: true })).toBeVisible()
  await attachScreenshot(page, testInfo, "project-detail")
})

test("project detail leads with facts and metrics, keeps content expanded, and links neighbours", async ({ page }, testInfo) => {
  await page.goto("/projects/sk-pharmaaix")
  await expect(page.getByRole("heading", { level: 1 })).toHaveText("MR Assistant - 제약 영업 지원 AI 챗봇")

  const metrics = page.getByRole("region", { name: "핵심 지표" })
  await expect(metrics).toBeInViewport()
  await expect(metrics.getByText("평균 30초", { exact: true })).toBeVisible()
  await expect(page.getByText("83% 개선", { exact: false })).toHaveCount(1)

  const headings = await page.getByRole("heading", { level: 2 }).allInnerTexts()
  expect(headings).toEqual(["배경", "한 일", "기술 스택"])
  await expect(page.getByText("Agent 구조, init, tool까지 직접 제작하여 배포")).toBeVisible()
  await expect(page.locator('main [aria-expanded="false"]')).toHaveCount(0)
  await expect(page.getByText("백엔드", { exact: true })).toBeVisible()
  await expect(page.getByText(/^AIML$|^BACKEND$/)).toHaveCount(0)

  const neighbours = page.getByRole("navigation", { name: "다른 프로젝트" }).getByRole("link")
  await expect(neighbours).toHaveCount(2)
  await expectNoHorizontalOverflow(page)
  await expectA11yClean(page)
  await attachScreenshot(page, testInfo, "project-detail-metrics")

  await page.goto("/projects/nuartz")
  const series = page.getByRole("region", { name: "관련 글" })
  expect(await series.getByRole("link").count()).toBeGreaterThan(1)
  await expectNoHorizontalOverflow(page)
  await expectA11yClean(page)
  await attachScreenshot(page, testInfo, "project-detail-series")
})

test("blog navigation preserves selection and folder keyboard controls on desktop and mobile", async ({ page }, testInfo) => {
  await page.goto(REPRESENTATIVE_HREF)
  const mobile = testInfo.project.name === "site-mobile"
  if (mobile) await page.getByRole("button", { name: "메뉴 열기", exact: true }).click()
  const nav = page.getByRole("navigation", { name: "블로그 탐색", exact: true })
  const current = nav.locator('[aria-current="page"]')
  await expect(current).toHaveCount(1)
  await expect(current).toHaveCSS("box-shadow", "none")
  await attachScreenshot(page, testInfo, "blog-current-page")
  const folder = nav.getByRole("button", { name: "Dev 접기", exact: true })
  const bounds = await folder.boundingBox()
  expect(bounds?.width).toBeGreaterThanOrEqual(32)
  expect(bounds?.height).toBeGreaterThanOrEqual(32)
  await folder.click()
  await expect(current).toBeHidden()
  await attachScreenshot(page, testInfo, "blog-folder-collapsed")
  await page.keyboard.press("Space")
  await expect(current).toBeVisible()
  await attachScreenshot(page, testInfo, "blog-folder-reopened")
  if (mobile) await page.keyboard.press("Escape")

  const breadcrumb = page.getByRole("navigation", { name: "현재 위치", exact: true })
  await expect(breadcrumb).not.toContainText("Azure")
  await breadcrumb.getByRole("link", { name: "Dev", exact: true }).click()
  await expect(page.getByRole("heading", { level: 1, name: "Dev", exact: true })).toBeVisible()
  await expect(page.getByRole("list", { name: "글 목록", exact: true })).toBeVisible()
  await expectNoHorizontalOverflow(page)
  await attachScreenshot(page, testInfo, "blog-category-list")
})

test("legacy article URLs resolve to the canonical permalink with navigation and previews intact", async ({ page, request }) => {
  const legacy = REPRESENTATIVE_HREF
  const canonical = "/blog/azure-cpu-credits-ci-failure"
  const response = await request.get(encodeURI(legacy), { maxRedirects: 0 })
  expect(response.status()).toBe(308)
  expect(response.headers().location).toBe(canonical)
  await page.goto(encodeURI(legacy) + "#main-content")
  await expect(page).toHaveURL(new RegExp(`${canonical}#main-content$`))
  await expect(page.locator('link[rel="canonical"]')).toHaveAttribute("href", new RegExp(`${canonical}$`))
  await expect(page.locator("article")).toBeVisible()
  await expect(page.locator("giscus-widget")).toHaveAttribute("mapping", "specific")
  await expect(page.locator("giscus-widget")).toHaveAttribute("term", new URL(legacy, "http://localhost").pathname.slice(1))
  const preview = await request.get(`/blog/api/preview?slug=azure-cpu-credits-ci-failure`)
  expect(preview.ok()).toBe(true)
  expect((await preview.json()).title).toContain("Azure")
})

test("blog pages leave the full post list out of their payload", async ({ request }) => {
  // Two posts in folders that are closed here; the tree once repeated every post on every page.
  const html = await (await request.get("/blog/azure-cpu-credits-ci-failure")).text()
  expect(html).not.toContain("agent-architecture-comparison")
  expect(html).not.toContain("sesac-computer-vision-3")
})

test("post media is a static file and its former address redirects there", async ({ request }) => {
  const media = "/content/AI/assets/agent-state-sync-boundaries.svg"
  const former = await request.get(`/blog/api${media}`, { maxRedirects: 0 })
  expect(former.status()).toBe(308)
  expect(former.headers().location).toBe(media)
  const response = await request.get(media)
  expect(response.headers()["content-type"]).toContain("image/svg+xml")
  expect(response.headers()["content-security-policy"]).toContain("sandbox")
})

test("a blog slug cannot read generated files outside the pages directory", async ({ request }) => {
  // Slug segments come from the URL and are decoded before the file join, so a
  // doubly-encoded traversal used to escape .generated/pages.
  const escapes = [
    "/blog/%252e%252e/notes-list",
    "/blog/%252e%252e%252f%252e%252e%252fpackage",
    "/blog/..%2f..%2fnotes-list",
  ]
  for (const target of escapes) {
    const response = await request.get(target, { maxRedirects: 0 })
    expect(
      [301, 308, 404].includes(response.status()),
      `${target} returned ${response.status()}`
    ).toBe(true)
    if (response.status() === 200) {
      expect(await response.text()).not.toContain("\"slug\"")
    }
  }
})

test("tag pages resolve Hangul and spaced tags, redirect merged spellings, and reject unknown ones", async ({ request }) => {
  for (const tag of ["교육", "검색 노출", "rag"]) {
    const response = await request.get(`/blog/tags/${encodeURIComponent(tag)}`)
    expect(response.status(), tag).toBe(200)
    expect(await response.text()).toContain(`#${tag}`)
  }
  for (const [merged, target] of [["RAG", "/blog/tags/rag"], ["Machine Learning", "/blog/tags/machine-learning"]]) {
    const response = await request.get(`/blog/tags/${encodeURIComponent(merged)}`, { maxRedirects: 0 })
    expect(response.status(), merged).toBe(308)
    expect(response.headers().location, merged).toBe(target)
  }
  for (const target of [`/blog/tags/${encodeURIComponent("없는-태그-zz")}`, "/blog/tags/toString", "/blog/tags/constructor"]) {
    expect((await request.get(target)).status(), target).toBe(404)
  }
})

test("wiki hub groups pages by status and cited posts link back to their wiki pages", async ({ page }, testInfo) => {
  await stubSignedOutSession(page)
  await page.goto("/blog/wiki")

  await expect(page.getByRole("heading", { level: 1, name: "위키" })).toBeVisible()
  if (testInfo.project.name === "site-mobile") {
    await page.getByRole("button", { name: "메뉴 열기" }).click()
    const mobileNav = page.getByRole("navigation", { name: "모바일 주요 내비게이션" })
    await expect(mobileNav.getByRole("link", { name: "Wiki" })).toHaveAttribute("aria-current", "page")
    await expect(mobileNav.getByRole("link", { name: "Blog" })).not.toHaveAttribute("aria-current", "page")
    await page.keyboard.press("Escape")
  } else {
    await expect(page.getByRole("navigation", { name: "Main" }).getByRole("link", { name: "Wiki" })).toHaveAttribute("href", "/blog/wiki")
  }
  const statusHeadings = page.getByRole("heading", { level: 2 })
  await expect(statusHeadings.first()).toContainText(/검토 완료|정리된 주제|정리 중/)
  const docker = page.getByRole("main").getByRole("link", { name: /Docker 컨테이너 기초/ })
  await expect(docker).toContainText("Docker는 OS 커널을 공유하는")
  await expectNoHorizontalOverflow(page)
  await expectA11yClean(page)
  await attachScreenshot(page, testInfo, "wiki-hub")

  await page.goto(blogPath("Tools/Docker/2023-05-08-Docker와 VM 차이"))
  const citations = page.getByRole("region", { name: /이 글을 인용한 위키/ })
  await citations.scrollIntoViewIfNeeded()
  await expectNoHorizontalOverflow(page)
  await attachScreenshot(page, testInfo, "post-wiki-citations")
  await citations.getByRole("link", { name: /Docker 컨테이너 기초/ }).click()
  await expect(page).toHaveURL(new RegExp(`${blogPath("wiki/docker")}$`))
  await expect(page.getByRole("heading", { level: 1, name: "Docker 컨테이너 기초" })).toBeVisible()
})
