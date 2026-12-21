## Outcome

<!-- What changes for a reader, visitor, operator, or contributor? -->

## Scope

<!-- Name the one coherent change in this PR and anything deliberately deferred. -->

## Validation

| Gate | Command or evidence | Result |
|---|---|---|
| Tests / contracts |  |  |
| Lint / types / build |  |  |
| UI journey (if applicable) |  |  |
| Deploy / rollback (if applicable) |  |  |

## Risk and rollback

<!-- State the failure mode and the smallest safe rollback. Use "N/A" only with a reason. -->

## Repository contract

- [ ] This PR has one coherent scope and does not include generated/build artifacts or secrets.
- [ ] Source posts (`content/**/*.md` outside `content/wiki/`) are unchanged, or this is an owner-requested `post:` PR.
- [ ] Any `content/wiki/` change was made through the wiki skill and passes the wiki contract in `ci/repo`.
- [ ] Source posts added or changed in this PR are reflected in the wiki through `wiki-curator` ingest in the same PR, or the PR body says why no wiki change is needed (or no source post changed).
- [ ] Changes under `web/`, `agent/`, or build/deploy config are on this branch only and will land through this PR.
- [ ] New or changed behavior has regression coverage, or the validation table explains why a test is not applicable.
- [ ] User-visible UI changes include browser evidence for affected desktop/mobile journeys, or explain why UI verification is not applicable.
- [ ] Deploy changes identify the target environment, rollout gate, and rollback path, or explain why deployment is not applicable.
- [ ] A structural or hard-to-reverse choice is linked to its Kaneo ADR, or no such choice was made.
- [ ] The required check `ci/check` is green before merge.
