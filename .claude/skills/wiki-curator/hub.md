# wiki-curator: hub

Weave many source posts into one topic hub, entity, or comparison page (see [conventions → Page kinds](./conventions.md#page-kinds)). Read [SKILL.md](./SKILL.md) and [conventions.md](./conventions.md) first.

ingest turns the posts of one PR into concept pages. hub works the other way: it starts from a topic and pulls in every post that covers it, including posts that went in before ingest ran on each post PR.

## When to run

- When someone asks for a hub, entity, or comparison page.
- When `coverage.ts` shows a tag or folder with many uncited posts and a clear topic.
- Never in the same PR as ingest or migrate.

## Workflow

### 1. Pick the topic and its sources

```bash
bun .claude/skills/wiki-curator/scripts/coverage.ts --uncited
```

The "Uncited posts by tag" table lists hub candidates. For the chosen topic, collect every post that covers it, cited or not: search tags, titles, and bodies, then read each candidate. Keep posts that say something about the topic; a passing mention is not a source.

A hub weaves 10-30 sources. Fewer than 10 is an ordinary concept page (ingest's job); more than 30 means the topic should split into a hub plus entity or comparison pages.

### 2. Plan the page and what it absorbs

Write the plan in the PR description before writing the page:

- The slug and kind (hub, entity, comparison).
- The source list, marking study sources (see [Source kind](./conventions.md#source-kind)).
- Existing wiki pages the hub covers. A thin page (one or two sources, nothing the hub won't say) is absorbed: its claims and sources move into the hub, its slug is renamed or redirected the way [migrate](./migrate.md) renames slugs, and every `[[old-slug]]` backlink is updated in the same PR. A page with its own depth stays and the hub links to it inline.

### 3. Write the page

Follow [conventions → Page structure](./conventions.md#page-structure). On top of that:

- Open with prose that frames the topic in the author's terms, then the main lines of thought, each linking concept pages inline where they exist.
- Use `## 생각의 변천` when the sources show the author's choice moving over time (e.g. a tool replaced by another). Order by post date.
- Use a table where the sources compared options. Every cell must trace to a footnote; leave a cell empty rather than fill it from general knowledge.
- Close with questions the sources raise but don't answer, if any. They are not claims and carry no footnote.
- Every claim in `## Key Claims` and in the prose cites a source post. Extract, don't invent.
- `status: budding` when the page weaves several sources into its own structure; `confidence` per the conventions. Never `evergreen`.

### 4. Verify and record

```bash
bun .claude/skills/wiki-curator/scripts/verify.ts
bun .claude/skills/wiki-curator/scripts/rebuild-index.ts
bun .claude/skills/wiki-curator/scripts/coverage.ts
```

Append to `content/wiki/log.md`:

```
## [YYYY-MM-DD HH:MM UTC] hub | <slug>: N sources, absorbed <slugs or none>, coverage A -> B cited
```

### 5. Commit & PR

One hub per PR, on a task branch from a fresh `origin/main`, with a `feat(wiki):` commit. The PR body carries the plan from step 2, the coverage before and after, and any claim you left out because no source backed it.

## Anti-patterns

- **Summary of summaries.** A hub that lists each post in turn is an index. Organize by the topic's questions, not by post.
- **Filling gaps from general knowledge.** If no post says it, it doesn't go in. Put it under open questions instead.
- **Absorbing pages without migrating backlinks.** The verify gate fails on broken wikilinks; fix them in the same PR.
- **Several hubs in one PR.** Review cost grows faster than page count.
