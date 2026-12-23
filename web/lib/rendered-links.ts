import path from "node:path"

export interface RenderedLinkContext {
  /** Source path of the rendered note, without `.md` (e.g. `AI/Some Post`). */
  from: string
  /** Exact content-root note lookup; returns the note's source slug. */
  resolveNotePath(contentPath: string): string | undefined
  /** Public href for a note source slug. */
  notePath(source: string): string
  /** Whether a publishable media file exists at this content-root path. */
  isPublishedMedia(contentPath: string): boolean
}

const TOKEN = /<(\/?)(a|img)\b((?:[^>"']|"[^"]*"|'[^']*')*)>/gi
const ATTRIBUTE = (name: string) => new RegExp(`(\\s${name}=")([^"]*)(")`, "i")
const EXTERNAL = /^(?:[a-z][a-z0-9+.-]*:|\/\/|#|\/blog\/|\/api\/|\/_next\/)/i

function decodeAttribute(value: string): string {
  return value.replace(/&amp;/g, "&").replace(/&quot;/g, '"').replace(/&#x27;|&#39;/g, "'")
}

function encodeAttribute(value: string): string {
  return value.replace(/&/g, "&amp;").replace(/"/g, "&quot;")
}

function safeDecode(value: string): string {
  try {
    return decodeURIComponent(value)
  } catch {
    return value
  }
}

/** Content-root path of a URL written in the note at `from`, or undefined outside the content tree. */
function contentPathOf(pathname: string, from: string): string | undefined {
  const contentPath = pathname.startsWith("/")
    ? path.posix.normalize(pathname.slice(1))
    : path.posix.join(path.posix.dirname(from), pathname)
  return contentPath.startsWith("..") ? undefined : contentPath
}

function mediaUrl(contentPath: string): string {
  return `/blog/api/content/${contentPath.split("/").map(encodeURIComponent).join("/")}`
}

/**
 * Note source slug for a link written as a content path (`../AI/Post`, `/Dev/Post`)
 * in the note at `from`, or undefined when no note lives there.
 */
export function resolveContentNote(
  target: string,
  from: string,
  context: Pick<RenderedLinkContext, "resolveNotePath">,
): string | undefined {
  const contentPath = contentPathOf(target, from)
  return contentPath ? context.resolveNotePath(contentPath.replace(/\.md$/i, "")) : undefined
}

/**
 * Public URL for an attachment written in the note at `from`: next to the note first,
 * then from the content root as Obsidian also accepts. Undefined when neither exists.
 */
export function resolveContentAsset(
  target: string,
  from: string,
  context: Pick<RenderedLinkContext, "isPublishedMedia">,
): string | undefined {
  const candidates = target.startsWith("/") ? [target] : [target, `/${target}`]
  for (const candidate of candidates) {
    const contentPath = contentPathOf(candidate, from)
    if (contentPath && context.isPublishedMedia(contentPath)) return mediaUrl(contentPath)
  }
  return undefined
}

/**
 * Point a root-relative link or image (`/Dev/Post`), which nuartz leaves alone, at its
 * published location. Anything else is returned unchanged.
 */
function rewriteContentUrl(url: string, context: RenderedLinkContext, kind: "a" | "img"): string {
  if (EXTERNAL.test(url)) return url
  const match = /^([^?#]*)([?#].*)?$/.exec(url)
  const pathname = safeDecode(match?.[1] ?? "")
  const suffix = match?.[2] ?? ""
  if (!pathname) return url

  const contentPath = contentPathOf(pathname, context.from)
  if (!contentPath) return url
  if (kind === "a") {
    const note = context.resolveNotePath(contentPath.replace(/\.md$/i, ""))
    if (note) return context.notePath(note) + suffix
  }
  return context.isPublishedMedia(contentPath) ? mediaUrl(contentPath) + suffix : url
}

/**
 * Post-process nuartz HTML so every internal link it emits points at a page that exists:
 * - unresolved wikilinks and note links become plain text, as Obsidian shows them,
 *   instead of 404 links
 * - root-relative links to notes and media resolve to their public URLs
 */
export function rewriteRenderedLinks(html: string, context: RenderedLinkContext): string {
  // Closing markup for each open `<a>`, since broken wikilinks close as `</span>`.
  const open: string[] = []
  return html.replace(TOKEN, (raw, closing: string, name: string, attributes: string) => {
    if (name.toLowerCase() === "img") {
      return raw.replace(ATTRIBUTE("src"), (_, before, value, after) =>
        before + encodeAttribute(rewriteContentUrl(decodeAttribute(value), context, "img")) + after)
    }
    if (closing) return open.pop() ?? raw

    const classes = new Set((ATTRIBUTE("class").exec(attributes)?.[2] ?? "").split(/\s+/))
    if (classes.has("broken") && (classes.has("wikilink") || classes.has("internal"))) {
      open.push("</span>")
      return `<span${attributes.replace(ATTRIBUTE("href"), "")}>`
    }
    open.push("</a>")
    return raw.replace(ATTRIBUTE("href"), (_, before, value, after) =>
      before + encodeAttribute(rewriteContentUrl(decodeAttribute(value), context, "a")) + after)
  })
}
