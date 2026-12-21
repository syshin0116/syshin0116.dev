/**
 * Minimal frontmatter readers shared by the wiki-curator scripts.
 *
 * They read the subset of YAML the wiki and source posts use: scalar fields
 * (quoted, plain, or `|`/`>` blocks) and lists (block `- item` or inline
 * `[a, b]`). verify.ts keeps its own parser because scripts/verify-wiki.py
 * mirrors it line for line.
 */

export function splitFrontmatter(raw: string): { fm: string; body: string } | null {
  if (!raw.startsWith("---\n")) return null
  const end = raw.indexOf("\n---\n", 4)
  if (end === -1) return null
  return { fm: raw.slice(4, end), body: raw.slice(end + 5) }
}

export function getScalar(fm: string, key: string): string | null {
  const lines = fm.split("\n")
  for (let i = 0; i < lines.length; i++) {
    const m = lines[i].match(new RegExp(`^${key}:\\s*(.*)$`))
    if (!m) continue
    const inline = m[1].trim()
    if (inline === "|" || inline === ">" || inline === "|-" || inline === ">-") {
      const collected: string[] = []
      let j = i + 1
      while (j < lines.length && (/^\s+/.test(lines[j]) || lines[j] === "")) {
        if (lines[j] !== "") collected.push(lines[j].trim())
        j++
      }
      return collected.join(inline.startsWith(">") ? " " : "\n").trim()
    }
    let v = inline
    if ((v.startsWith('"') && v.endsWith('"')) || (v.startsWith("'") && v.endsWith("'"))) {
      v = v.slice(1, -1)
    }
    return v
  }
  return null
}

function unquote(value: string): string {
  return value.trim().replace(/^["']|["']$/g, "")
}

export function getList(fm: string, key: string): string[] {
  const lines = fm.split("\n")
  const out: string[] = []
  let inside = false
  for (const line of lines) {
    const head = line.match(new RegExp(`^${key}:\\s*(.*)$`))
    if (head) {
      const inline = head[1].trim()
      if (inline.startsWith("[") && inline.endsWith("]")) {
        return inline
          .slice(1, -1)
          .split(",")
          .map(unquote)
          .filter((item) => item !== "")
      }
      inside = true
      continue
    }
    if (inside) {
      const m = line.match(/^\s*-\s+(.*)$/)
      if (m) {
        out.push(unquote(m[1]))
      } else if (/^\S/.test(line)) {
        break
      }
    }
  }
  return out
}
