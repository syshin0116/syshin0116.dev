import { describe, expect, test } from "bun:test"

import { computeCoverage, sourceKind } from "./coverage"
import { getList } from "./frontmatter"

const posts = [
  { path: "content/AI/rag.md", tags: ["rag", "AI"] },
  { path: "content/AI/agents.md", tags: ["AI"] },
  { path: "content/Study/sql.md", tags: ["sql"] },
  { path: "content/Study/ml.md", tags: ["AI", "ml"] },
  { path: "content/readme.md", tags: [] },
]

describe("computeCoverage", () => {
  const coverage = computeCoverage(posts, [
    "content/AI/rag.md",
    "content/Study/sql.md",
    "https://example.com/not-a-post",
  ])

  test("counts only repo posts that a wiki page cites", () => {
    expect(coverage.total).toBe(5)
    expect(coverage.cited).toBe(2)
    expect(coverage.uncited.map((p) => p.path)).toEqual([
      "content/AI/agents.md",
      "content/Study/ml.md",
      "content/readme.md",
    ])
  })

  test("groups by top folder and source kind", () => {
    expect(coverage.byFolder).toEqual([
      { folder: "(root)", total: 1, cited: 0 },
      { folder: "AI", total: 2, cited: 1 },
      { folder: "Study", total: 2, cited: 1 },
    ])
    expect(coverage.byKind).toEqual([
      { kind: "experience", total: 3, cited: 1 },
      { kind: "study", total: 2, cited: 1 },
    ])
  })

  test("ranks tags by uncited posts", () => {
    expect(coverage.uncitedByTag).toEqual([
      { tag: "AI", uncited: 2 },
      { tag: "ml", uncited: 1 },
    ])
  })
})

test("source kind comes from the path", () => {
  expect(sourceKind("content/Study/x.md")).toBe("study")
  expect(sourceKind("content/Events/x.md")).toBe("experience")
})

test("getList reads block and inline lists", () => {
  expect(getList("tags:\n  - a\n  - \"b\"\ntitle: x", "tags")).toEqual(["a", "b"])
  expect(getList("tags: [a, 'b c']\ntitle: x", "tags")).toEqual(["a", "b c"])
  expect(getList("tags:\n- a\n- b\ndraft: false", "tags")).toEqual(["a", "b"])
  expect(getList("title: x", "tags")).toEqual([])
})
