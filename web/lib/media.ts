import path from "node:path"

const MEDIA_EXTENSIONS = new Set([
  ".png", ".jpg", ".jpeg", ".gif", ".webp", ".svg", ".pdf", ".mp4", ".mp3",
])

export function isAllowedMediaPath(filePath: string): boolean {
  const segments = filePath.split(/[\\/]/)
  if (
    segments.length === 0 ||
    segments.some((segment) => !segment || segment.startsWith("."))
  ) {
    return false
  }

  return MEDIA_EXTENSIONS.has(path.extname(filePath).toLowerCase())
}
