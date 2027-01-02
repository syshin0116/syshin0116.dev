import { blogPath, permalinks } from "../lib/blog-permalinks"
/**
 * Prebuild script - generates all static data at build time.
 *
 * Run with: bun scripts/prebuild.ts
 *
 * Outputs to .generated/:
 *   file-tree.json      - sidebar tree
 *   graph.json           - knowledge graph (also copied to public/)
 *   search.json          - search index (in public/)
 *   all-slugs.json       - all slugs + folder paths + alias paths
 *   tags.json            - tag → list of files
 *   sitemap-data.json    - minimal data for sitemap
 *   notes-list.json      - sorted list of notes (blog/RSS/homepage)
 *   pages/{slug}.json    - per-page data (html, toc, frontmatter, backlinks, etc.)
 *   folders/{slug}.json  - folder listing data
 *   preview-index.json   - popover previews (also in public/)
 *   wiki-hub.json        - wiki pages grouped by status
 */

import path from "node:path"
import fs from "node:fs/promises"
import { existsSync, type Dirent } from "node:fs"
import {
  getAllMarkdownFiles,
  buildFileTree,
  buildSearchIndex,
  buildBacklinkIndex,
  createNoteResolver,
  normalizeNotePath,
  noteHref,
} from "nuartz"
import { renderMarkdown } from "nuartz/markdown"
import { applyContentImageOverrides } from "../lib/content-image-overrides"
import { makeGeneratedCodeBlocksFocusable } from "../lib/focusable-code-blocks"
import { renderMermaidDiagrams } from "../lib/mermaid-diagrams"
import type { Frontmatter, TocEntry } from "nuartz"
import { isAllowedMediaPath } from "../lib/media"
import { createLinkResolver } from "../lib/note-resolver"
import { resolveContentAsset, resolveContentNote, rewriteRenderedLinks, type RenderedLinkContext } from "../lib/rendered-links"
import { findTagSpellingVariants, tagPath } from "../lib/tag"
import { wikiCitationsBySource, wikiHub, type WikiCitation, type WikiNote } from "../lib/wiki"

const ROOT = path.join(import.meta.dir, "..")
const CONTENT_DIR = path.join(ROOT, "..", "content")
const OUT_DIR = path.join(ROOT, ".generated")
const PUBLIC_DIR = path.join(ROOT, "public")

interface PageData {
  html: string
  frontmatter: Frontmatter
  toc: TocEntry[]
  tags: string[]
  links: string[]
  backlinks: { slug: string; title: string; excerpt: string }[]
  wikiCitations: WikiCitation[]
  prevNext: {
    prev: { slug: string; title: string } | null
    next: { slug: string; title: string } | null
  }
  readingTime: number
  mtime: string | null
  date: string | null
  modifiedDate: string | null
}

interface FolderData {
  files: {
    slug: string
    title: string
    description: string | null
    date: string | null
    tags: string[]
  }[]
}

interface GraphNode {
  id: string
  title: string
  tags: string[]
  type: "note" | "tag"
}

interface GraphLink {
  source: string
  target: string
}

// Whitespace-split tokens are 어절 in Korean prose, which is read at roughly
// 250-300 어절 per minute, not the 200 wpm used for English words.
const EOJEOL_PER_MINUTE = 280

function readingTime(raw: string): number {
  const body = raw.replace(/^---[\s\S]*?---\n?/, "")
  const words = body.trim().split(/\s+/).filter(Boolean).length
  return Math.max(1, Math.ceil(words / EOJEOL_PER_MINUTE))
}

async function ensureDir(dir: string) {
  await fs.mkdir(dir, { recursive: true })
}

async function writeJSON(filePath: string, data: unknown) {
  await ensureDir(path.dirname(filePath))
  await fs.writeFile(filePath, JSON.stringify(data))
}

async function copyMediaFiles() {
  let count = 0
  const imagePaths: string[] = []
  async function walk(dir: string) {
    let entries: Dirent<string>[]
    try {
      entries = await fs.readdir(dir, { withFileTypes: true })
    } catch {
      return
    }
    for (const entry of entries) {
      if (entry.name.startsWith(".")) continue
      const fullPath = path.join(dir, entry.name)
      if (entry.isDirectory()) {
        await walk(fullPath)
      } else if (entry.isFile()) {
        const relative = path.relative(CONTENT_DIR, fullPath)
        if (!isAllowedMediaPath(relative)) continue
        const dest = path.join(PUBLIC_DIR, "content", relative)
        await fs.mkdir(path.dirname(dest), { recursive: true })
        await fs.copyFile(fullPath, dest)
        count++
        if (/\.(png|jpe?g|gif|webp|svg)$/i.test(relative)) imagePaths.push(relative)
      }
    }
  }
  await fs.rm(path.join(PUBLIC_DIR, "content"), { recursive: true, force: true })
  await walk(CONTENT_DIR)
  await writeJSON(path.join(OUT_DIR, "image-paths.json"), imagePaths.sort())
  console.log(`prebuild: copied ${count} media files`)
}

async function main() {
  const start = performance.now()
  console.log("prebuild: starting...")

  // Clean output directory
  await fs.rm(OUT_DIR, { recursive: true, force: true })
  await ensureDir(OUT_DIR)

  // 1. Load all markdown files
  const files = await getAllMarkdownFiles(CONTENT_DIR)
  console.log(`prebuild: found ${files.length} markdown files`)

  const aliases: Record<string, string> = {}
  for (const file of files) {
    for (const alias of (file.frontmatter.aliases as string[] | undefined) ?? []) {
      const route = alias.replace(/^\//, "")
      if (aliases[route] && aliases[route] !== file.slug) throw new Error(`Duplicate alias: ${route}`)
      aliases[route] = file.slug
    }
  }
  permalinks.validateSources(files.map(file => file.slug), aliases)

  const filesBySlug = new Map(files.map(file => [file.slug, file]))
  const linkResolver = createLinkResolver(files)
  const resolveNote = linkResolver.resolve
  // Wikilink hrefs now carry the public slug, so dead-link detection has to compare
  // against public slugs too. Source slugs would mark every resolved link broken.
  const knownSlugs = new Set(
    [...filesBySlug.keys()].map(slug => permalinks.publicSlug(slug))
  )
  const contentLinks: Omit<RenderedLinkContext, "from"> = {
    resolveNotePath: linkResolver.resolvePath,
    notePath: blogPath,
    isPublishedMedia: contentPath =>
      isAllowedMediaPath(contentPath) && existsSync(path.join(CONTENT_DIR, contentPath)),
  }
  const noteSource = (filePath?: string) => filePath?.replace(/\.md$/i, "") ?? ""
  // nuartz hands standard Markdown links (`../AI/Post.md`) here as content paths.
  const resolveLink = (target: string, heading?: string, from?: string) => {
    const source = resolveNote(target, from) ??
      (from ? resolveContentNote(target, noteSource(from), contentLinks) : undefined)
    return noteHref(permalinks.publicSlug(source ?? normalizeNotePath(target)), heading, "/blog/")
  }

  // 3. Render all pages in parallel
  console.log("prebuild: rendering all pages...")
  const rendered = await Promise.all(
    files.map(async (file) => {
      const result = await renderMarkdown(file.raw, {
        baseUrl: "/blog/",
        resolveLink,
        knownSlugs,
        filePath: file.slug + ".md",
        resolveTag: tag => `/blog/tags/${tagPath(tag)}`,
        resolveAsset: (target, from) => resolveContentAsset(target, noteSource(from), contentLinks),
        resolveEmbed: (target, from) => {
          const source = filesBySlug.get(resolveNote(target, from) ?? "")
          return source ? { content: source.raw, filePath: source.slug + ".md" } : undefined
        },
      })
      const html = rewriteRenderedLinks(result.html, { ...contentLinks, from: file.slug })
      const declaredTags = (result.frontmatter.tags as string[] | undefined) ?? []
      const tags = [...new Set([...declaredTags, ...result.inlineTags])]
      return { file, result: { ...result, html, tags } }
    })
  )
  const resultsBySlug = new Map(rendered.map(({ file, result }) => [file.slug, result]))

  // 4. Build backlink index (reverse link map)
  console.log("prebuild: building backlink index...")
  const backlinkIndex = buildBacklinkIndex(new Map(rendered.map(({ file, result }) =>
    [file.slug, { result, raw: file.raw }])))
  // nuartz files backlinks it cannot resolve under the normalized target; move the ones
  // the fallback resolver found (undated filenames, titles) to the note they point at.
  const nuartzResolve = createNoteResolver(files)
  for (const { file, result } of rendered) {
    for (const target of result.links) {
      const resolved = resolveNote(target, file.slug)
      if (!resolved || resolved === file.slug || nuartzResolve(target, file.slug)) continue
      const unresolvedKey = normalizeNotePath(target)
      const entries = backlinkIndex.get(unresolvedKey) ?? []
      const entry = entries.find(candidate => candidate.slug === file.slug)
      if (!entry) continue
      const remaining = entries.filter(candidate => candidate !== entry)
      if (remaining.length) backlinkIndex.set(unresolvedKey, remaining)
      else backlinkIndex.delete(unresolvedKey)
      const existing = backlinkIndex.get(resolved) ?? []
      if (!existing.some(candidate => candidate.slug === file.slug)) backlinkIndex.set(resolved, [...existing, entry])
    }
  }

  // 4b. Wiki pages cite source posts through `sources:` frontmatter
  const wikiNotes: WikiNote[] = files.map(file => ({
    slug: file.slug,
    sourcePath: path.relative(path.dirname(CONTENT_DIR), path.resolve(CONTENT_DIR, file.filePath)),
    frontmatter: file.frontmatter,
  }))
  const wikiCitations = wikiCitationsBySource(wikiNotes)

  // 5. Build prev/next nav
  const filesByFolder = new Map<string, typeof files>()
  for (const file of files) {
    const parts = file.slug.split("/")
    const folder = parts.slice(0, -1).join("/")
    if (!filesByFolder.has(folder)) filesByFolder.set(folder, [])
    filesByFolder.get(folder)!.push(file)
  }
  for (const siblings of filesByFolder.values()) {
    siblings.sort((a, b) => (a.frontmatter.order ?? Infinity) - (b.frontmatter.order ?? Infinity) || a.slug.localeCompare(b.slug))
  }

  // 6. Write all outputs in parallel
  console.log("prebuild: writing output files...")

  const writes: Promise<void>[] = []

  // file-tree.json
  const fileTree = buildFileTree(files, { sortBy: "date" })
  writes.push(writeJSON(path.join(OUT_DIR, "file-tree.json"), fileTree))

  // search.json (static, because the palette downloads all of it)
  const searchIndex = buildSearchIndex(files)
  for (const entry of searchIndex) entry.tags = resultsBySlug.get(entry.slug)?.tags ?? entry.tags
  writes.push(writeJSON(path.join(PUBLIC_DIR, "search.json"), searchIndex))

  // graph.json
  const noteNodes: GraphNode[] = rendered.map(({ file, result }) => ({
    id: file.slug,
    title: String(
      file.frontmatter.title ?? file.slug.split("/").pop() ?? file.slug
    ),
    tags: result.tags,
    type: "note" as const,
  }))

  const linkSet = new Set<string>()
  const graphLinks: GraphLink[] = []
  const addLink = (source: string, target: string) => {
    const key = `${source}\u2192${target}`
    if (!linkSet.has(key)) {
      linkSet.add(key)
      graphLinks.push({ source, target })
    }
  }

  for (const { file, result } of rendered) {
    for (const linkTarget of result.links) {
      const target = resolveNote(linkTarget, file.slug)
      if (target && target !== file.slug) addLink(file.slug, target)
    }
  }

  const tagSet = new Set<string>()
  for (const node of noteNodes) {
    for (const tag of node.tags) tagSet.add(tag)
  }
  const tagNodes: GraphNode[] = [...tagSet].map((tag) => ({
    id: `tag/${tag}`,
    title: `#${tag}`,
    tags: [],
    type: "tag" as const,
  }))
  for (const note of noteNodes) {
    for (const tag of note.tags) {
      addLink(note.id, `tag/${tag}`)
    }
  }

  const graphData = { nodes: [...noteNodes, ...tagNodes], links: graphLinks }
  writes.push(writeJSON(path.join(OUT_DIR, "graph.json"), graphData))
  writes.push(writeJSON(path.join(PUBLIC_DIR, "graph.json"), graphData))

  // all-slugs.json
  const allSlugs: string[][] = files.map((f) => f.slug.split("/"))
  const folderPaths = new Set<string>()
  for (const slug of allSlugs) {
    for (let i = 1; i < slug.length; i++) {
      folderPaths.add(slug.slice(0, i).join("/"))
    }
  }

  const aliasParams: string[][] = []
  for (const file of files) {
    const aliases: string[] = (file.frontmatter.aliases as string[]) ?? []
    for (const alias of aliases) {
      const cleaned = alias.startsWith("/") ? alias.slice(1) : alias
      if (cleaned) aliasParams.push(cleaned.split("/"))
    }
  }

  const slugsData = {
    pages: allSlugs,
    folders: [...folderPaths].map((p) => p.split("/")),
    aliases: aliasParams,
  }
  writes.push(writeJSON(path.join(OUT_DIR, "all-slugs.json"), slugsData))

  // tags.json
  const tagIndex: Record<
    string,
    { slug: string; title: string; description: string | null; date: string | null }[]
  > = {}
  const filesByTag = new Map<string, string[]>()
  for (const file of files) {
    if (file.frontmatter.draft || file.frontmatter.published === false) continue
    const fileTags = resultsBySlug.get(file.slug)?.tags ?? []
    for (const tag of fileTags) {
      filesByTag.set(tag, [...(filesByTag.get(tag) ?? []), path.relative(path.dirname(CONTENT_DIR), path.resolve(CONTENT_DIR, file.filePath))])
      if (!tagIndex[tag]) tagIndex[tag] = []
      tagIndex[tag].push({
        slug: file.slug,
        title:
          (file.frontmatter.title as string) ??
          file.slug.split("/").pop() ??
          file.slug,
        description:
          (file.frontmatter.description as string) ??
          (file.frontmatter.summary as string) ??
          null,
        date: file.frontmatter.date
          ? new Date(file.frontmatter.date as string).toLocaleDateString("en-CA")
          : null,
      })
    }
  }
  const tagVariants = findTagSpellingVariants(filesByTag)
  if (tagVariants.length > 0) {
    const report = tagVariants
      .map(group => group.map(({ tag, files }) => `  "${tag}": ${files.join(", ")}`).join("\n"))
      .join("\n\n")
    throw new Error(
      `Tag spellings that differ only in case, spaces, "-", "_" or "." split one tag page; reuse one spelling:\n${report}`
    )
  }
  for (const entries of Object.values(tagIndex)) {
    entries.sort((a, b) => (b.date ?? "").localeCompare(a.date ?? ""))
  }
  writes.push(writeJSON(path.join(OUT_DIR, "tags.json"), tagIndex))

  // sitemap-data.json
  const sitemapData = files
    .filter(
      (f) =>
        !f.frontmatter.draft && f.frontmatter.published !== false
    )
    .map((f) => ({
      slug: f.slug,
      mtime: f.mtime?.toISOString() ?? null,
      date: f.frontmatter.date
        ? new Date(f.frontmatter.date as string).toISOString()
        : null,
    }))
  writes.push(writeJSON(path.join(OUT_DIR, "sitemap-data.json"), sitemapData))

  // notes-list.json
  const notesList = files
    .filter(
      (f) =>
        f.slug !== "index" &&
        !f.frontmatter.draft &&
        f.frontmatter.published !== false
    )
    .map((f) => ({
      slug: f.slug,
      title:
        (f.frontmatter.title as string) ??
        f.slug.split("/").pop() ??
        f.slug,
      description: (f.frontmatter.description as string) ?? null,
      summary: (f.frontmatter.summary as string) ?? null,
      date: f.frontmatter.date
        ? new Date(f.frontmatter.date as string).toLocaleDateString("en-CA")
        : null,
      dateRaw: f.frontmatter.date
        ? new Date(f.frontmatter.date as string).toISOString()
        : null,
      tags: resultsBySlug.get(f.slug)?.tags ?? [],
      draft: f.frontmatter.draft === true,
      category: f.slug.includes("/") ? f.slug.split("/")[0] : null,
    }))
    .sort((a, b) => (b.dateRaw ?? "").localeCompare(a.dateRaw ?? ""))
  writes.push(writeJSON(path.join(OUT_DIR, "notes-list.json"), notesList))

  // preview-index.json
  const previewIndex: Record<string, { title: string; excerpt: string }> = {}
  for (const file of files) {
    const title =
      (file.frontmatter.title as string) ??
      file.slug.split("/").pop() ??
      file.slug
    const excerpt = file.raw
      .replace(/^---[\s\S]*?---\n?/, "")
      .replace(/!\[\[.*?\]\]/g, "")
      .replace(
        /\[\[([^\]|#]+?)(?:#[^\]|]*?)?(?:\|([^\]]+?))?\]\]/g,
        (_: string, _t: string, alias: string) => alias ?? _t
      )
      .replace(/!?\[([^\]]*)\]\([^)]*\)/g, "$1")
      .replace(/[#*_~`>]/g, "")
      .replace(/\n+/g, " ")
      .trim()
      .slice(0, 350)
    previewIndex[file.slug] = { title, excerpt }
    previewIndex[permalinks.publicSlug(file.slug)] = { title, excerpt }
  }
  writes.push(
    writeJSON(path.join(PUBLIC_DIR, "preview-index.json"), previewIndex)
  )

  writes.push(writeJSON(path.join(OUT_DIR, "wiki-hub.json"), wikiHub(wikiNotes)))

  // Per-page JSON files
  for (const { file, result } of rendered) {
    const slugStr = file.slug
    const parts = slugStr.split("/")
    const folder = parts.slice(0, -1).join("/")
    const siblings = filesByFolder.get(folder) ?? []
    const idx = siblings.findIndex((f) => f.slug === slugStr)

    const prev = idx > 0 ? siblings[idx - 1] : null
    const next = idx < siblings.length - 1 ? siblings[idx + 1] : null

    const date = result.frontmatter.date
      ? new Date(result.frontmatter.date as string).toLocaleDateString("en-CA")
      : null

    const modifiedDate = file.mtime
      ? file.mtime.toLocaleDateString("en-CA")
      : null

    // Rewrite generated and retired content URLs without modifying source posts.
    const html = makeGeneratedCodeBlocksFocusable(
      renderMermaidDiagrams(
        applyContentImageOverrides(result.html)
      )
    )

    const pageData: PageData = {
      html,
      frontmatter: result.frontmatter,
      toc: result.toc,
      tags: result.tags,
      links: result.links,
      backlinks: backlinkIndex.get(slugStr) ?? [],
      wikiCitations: wikiCitations.get(slugStr) ?? [],
      prevNext: {
        prev: prev
          ? {
              slug: prev.slug,
              title:
                (prev.frontmatter.title as string) ??
                prev.slug.split("/").pop()!,
            }
          : null,
        next: next
          ? {
              slug: next.slug,
              title:
                (next.frontmatter.title as string) ??
                next.slug.split("/").pop()!,
            }
          : null,
      },
      readingTime: readingTime(file.raw),
      mtime: file.mtime?.toISOString() ?? null,
      date,
      modifiedDate,
    }

    writes.push(
      writeJSON(path.join(OUT_DIR, "pages", `${slugStr}.json`), pageData)
    )
  }

  // Folder listing JSON files
  for (const folderPath of folderPaths) {
    const prefix = folderPath + "/"
    const folderFiles = files
      .filter((f) => f.slug.startsWith(prefix))
      .sort((a, b) => {
        const da = a.frontmatter.date
          ? new Date(a.frontmatter.date as string).getTime()
          : 0
        const db = b.frontmatter.date
          ? new Date(b.frontmatter.date as string).getTime()
          : 0
        return db - da
      })

    const folderData: FolderData = {
      files: folderFiles.map((f) => ({
        slug: f.slug,
        title:
          (f.frontmatter.title as string) ??
          f.slug.split("/").pop() ??
          f.slug,
        description: (f.frontmatter.description as string) ?? null,
        date: f.frontmatter.date
          ? new Date(f.frontmatter.date as string).toLocaleDateString("en-CA")
          : null,
        tags: resultsBySlug.get(f.slug)?.tags ?? [],
      })),
    }

    writes.push(
      writeJSON(path.join(OUT_DIR, "folders", `${folderPath}.json`), folderData)
    )
  }

  await Promise.all(writes)

  // Copy media files
  await copyMediaFiles()

  const viewerDir = path.join(PUBLIC_DIR, "graph-viewer")
  const viewerSource = path.join(import.meta.dir, "../graph-viewer")
  await fs.rm(viewerDir, { recursive: true, force: true })
  await ensureDir(viewerDir)
  const viewerBuild = await Bun.build({
    entrypoints: [path.join(viewerSource, "index.ts")], outdir: viewerDir,
    target: "browser", format: "esm", splitting: true, minify: true,
  })
  if (!viewerBuild.success) throw new AggregateError(viewerBuild.logs, "Graph viewer build failed")
  await Promise.all([
    fs.copyFile(path.join(viewerSource, "index.html"), path.join(viewerDir, "index.html")),
    fs.copyFile(path.join(import.meta.dir, "../node_modules/aframe/dist/aframe-master.min.js"), path.join(viewerDir, "aframe.js")),
    fs.copyFile(path.join(import.meta.dir, "../node_modules/@ar-js-org/ar.js/aframe/build/aframe-ar.js"), path.join(viewerDir, "ar.js")),
  ])

  const elapsed = ((performance.now() - start) / 1000).toFixed(2)
  console.log(
    `prebuild: done in ${elapsed}s - ${files.length} pages, ${graphLinks.length} links, ${backlinkIndex.size} pages with backlinks`
  )
}

main().catch((err) => {
  console.error("prebuild failed:", err)
  process.exit(1)
})
