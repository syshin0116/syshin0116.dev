import { describe, expect, test } from "bun:test"
import { isAllowedMediaPath } from "./media"

describe("media path policy", () => {
  test.each([
    "images/photo.PNG",
    "attachments/report.pdf",
    "assets/diagram.svg",
  ])("allows %s", (filePath) => {
    expect(isAllowedMediaPath(filePath)).toBe(true)
  })

  test.each([
    ".hashes",
    ".obsidian/app.json",
    "assets/.private/image.png",
    "notes/post.md",
    "assets/source.excalidraw",
    "assets/no-extension",
  ])("rejects %s", (filePath) => {
    expect(isAllowedMediaPath(filePath)).toBe(false)
  })
})
