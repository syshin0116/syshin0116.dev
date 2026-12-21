#!/usr/bin/env bun
/**
 * Coverage map: which source posts the wiki cites, and where the gaps are.
 *
 * A source post is any .md under content/ outside content/wiki/. A post is
 * cited when a wiki page lists its repo-relative path in `sources:`. Source
 * kind comes from the post's path (STUDY_FOLDERS), never from the post itself,
 * because posts are immutable.
 *
 * Run via:
 *   bun .claude/skills/wiki-curator/scripts/coverage.ts [--root <repo>] [--uncited]
 *
 * Read-only. Prints a markdown report; `--uncited` also lists every uncited
 * post by folder, which is the work list for hub synthesis (see hub.md).
 */
import fs from "node:fs/promises"
import path from "node:path"

import { getList, splitFrontmatter } from "./frontmatter"

export const STUDY_FOLDERS = new Set(["Study"])

export type SourceKind = "experience" | "study"

export interface SourcePost {
  path: string
  tags: string[]
}

export interface Coverage {
  total: number
  cited: number
  byFolder: { folder: string; total: number; cited: number }[]
  byKind: { kind: SourceKind; total: number; cited: number }[]
  uncitedByTag: { tag: string; uncited: number }[]
  uncited: SourcePost[]
}

export function topFolder(postPath: string): string {
  const parts = postPath.split("/")
  return parts.length > 2 ? parts[1] : "(root)"
}

export function sourceKind(postPath: string): SourceKind {
  return STUDY_FOLDERS.has(topFolder(postPath)) ? "study" : "experience"
}

function tally<K>(keys: K[], posts: SourcePost[], cited: Set<string>, keyOf: (p: SourcePost) => K) {
  return keys.map((key) => {
    const group = posts.filter((p) => keyOf(p) === key)
    return { key, total: group.length, cited: group.filter((p) => cited.has(p.path)).length }
  })
}

export function computeCoverage(posts: SourcePost[], citedSources: Iterable<string>): Coverage {
  const cited = new Set(citedSources)
  const uncited = posts.filter((p) => !cited.has(p.path)).sort((a, b) => (a.path < b.path ? -1 : a.path > b.path ? 1 : 0))

  const folders = [...new Set(posts.map((p) => topFolder(p.path)))].sort()
  const kinds: SourceKind[] = ["experience", "study"]

  const tagCounts = new Map<string, number>()
  for (const post of uncited) {
    for (const tag of new Set(post.tags)) tagCounts.set(tag, (tagCounts.get(tag) ?? 0) + 1)
  }

  return {
    total: posts.length,
    cited: posts.filter((p) => cited.has(p.path)).length,
    byFolder: tally(folders, posts, cited, (p) => topFolder(p.path)).map(({ key, ...rest }) => ({ folder: key, ...rest })),
    byKind: tally(kinds, posts, cited, (p) => sourceKind(p.path)).map(({ key, ...rest }) => ({ kind: key, ...rest })),
    uncitedByTag: [...tagCounts]
      .map(([tag, count]) => ({ tag, uncited: count }))
      .sort((a, b) => b.uncited - a.uncited || a.tag.localeCompare(b.tag)),
    uncited,
  }
}

function percent(part: number, whole: number): string {
  return whole === 0 ? "0%" : `${Math.round((part / whole) * 100)}%`
}

export function renderCoverage(coverage: Coverage, options: { uncited?: boolean; topTags?: number } = {}): string {
  const lines: string[] = []
  lines.push("# Wiki coverage")
  lines.push("")
  lines.push(`Cited source posts: ${coverage.cited} / ${coverage.total} (${percent(coverage.cited, coverage.total)})`)
  lines.push("")
  lines.push("## By folder")
  lines.push("")
  lines.push("| Folder | Posts | Cited | Uncited |")
  lines.push("|--------|-------|-------|---------|")
  for (const row of coverage.byFolder) {
    lines.push(`| ${row.folder} | ${row.total} | ${row.cited} | ${row.total - row.cited} |`)
  }
  lines.push("")
  lines.push("## By source kind")
  lines.push("")
  lines.push("| Kind | Posts | Cited | Uncited |")
  lines.push("|------|-------|-------|---------|")
  for (const row of coverage.byKind) {
    lines.push(`| ${row.kind} | ${row.total} | ${row.cited} | ${row.total - row.cited} |`)
  }
  lines.push("")
  lines.push("## Uncited posts by tag (hub candidates)")
  lines.push("")
  lines.push("| Tag | Uncited posts |")
  lines.push("|-----|---------------|")
  for (const row of coverage.uncitedByTag.slice(0, options.topTags ?? 30)) {
    lines.push(`| ${row.tag} | ${row.uncited} |`)
  }
  if (options.uncited) {
    lines.push("")
    lines.push("## Uncited posts")
    let folder = ""
    for (const post of coverage.uncited) {
      const current = topFolder(post.path)
      if (current !== folder) {
        folder = current
        lines.push("")
        lines.push(`### ${folder}`)
        lines.push("")
      }
      lines.push(`- ${post.path}`)
    }
  }
  lines.push("")
  return lines.join("\n")
}

async function* walk(dir: string): AsyncGenerator<string> {
  let entries: { name: string; isDirectory(): boolean }[]
  try {
    entries = (await fs.readdir(dir, { withFileTypes: true })) as any
  } catch {
    return
  }
  for (const entry of entries) {
    const full = path.join(dir, entry.name)
    if (entry.isDirectory()) {
      if (entry.name.startsWith(".")) continue
      yield* walk(full)
    } else if (entry.name.endsWith(".md")) {
      yield full
    }
  }
}

async function readTags(file: string): Promise<string[]> {
  const split = splitFrontmatter(await fs.readFile(file, "utf8"))
  return split ? getList(split.fm, "tags") : []
}

export async function loadCoverage(root: string): Promise<Coverage> {
  const contentRoot = path.join(root, "content")
  const wikiRoot = path.join(contentRoot, "wiki")
  const posts: SourcePost[] = []
  const cited: string[] = []
  for await (const file of walk(contentRoot)) {
    const rel = path.relative(root, file).split(path.sep).join("/")
    if (file.startsWith(wikiRoot + path.sep)) {
      const split = splitFrontmatter(await fs.readFile(file, "utf8"))
      if (split) cited.push(...getList(split.fm, "sources"))
    } else {
      posts.push({ path: rel, tags: await readTags(file) })
    }
  }
  return computeCoverage(posts, cited)
}

if (import.meta.main) {
  const args = process.argv.slice(2)
  const rootArg = args.indexOf("--root")
  const root = rootArg !== -1 && args[rootArg + 1] ? path.resolve(args[rootArg + 1]) : process.cwd()
  const coverage = await loadCoverage(root)
  console.log(renderCoverage(coverage, { uncited: args.includes("--uncited") }))
}
