"""Merge exported judging decisions back into the pending review manifest.

Only `judgement`, `additional_relevant_doc_ids`, and `candidate_pool_complete` are
written. Everything the seal checksums - candidate generation, corpus, seed checksum,
blind IDs, query text, labels - is left byte-identical, and the file is re-serialized
in the exact form `generate-topic-review` emits.

The export must name the same dataset and candidate pool as the manifest. An export that
would clear decisions already saved is refused unless `--allow-clearing` is given.
"""

from __future__ import annotations

import json
import os
import sys
from pathlib import Path

from topic_review_identity import review_identity

VALID = {"relevant", "not-relevant"}

arguments = [value for value in sys.argv[1:] if value != "--allow-clearing"]
allow_clearing = len(arguments) != len(sys.argv) - 1
decisions_path = Path(arguments[0])
worktree = Path(arguments[1]) if len(arguments) > 1 else Path.cwd()
dataset = os.environ.get("TOPIC_DATASET", "topic-smoke-v1")
review_path = worktree / f"eval/querysets/{dataset}.review.json"

decisions = json.loads(decisions_path.read_text(encoding="utf-8"))
review = json.loads(review_path.read_text(encoding="utf-8"))

if decisions.get("review") != review_identity(review):
    raise SystemExit(
        "refusing to apply: the export belongs to a different topic review than "
        f"{review_path}; rebuild the page from this manifest"
    )
judgements = decisions["judgements"]
additions = decisions["additions"]
complete = decisions["complete"]

pooled = {
    q["query_id"]: {c["doc_id"] for c in q["candidates"]} for q in review["queries"]
}
known_blind = {c["blind_id"] for q in review["queries"] for c in q["candidates"]}
corpus_ids = {
    entry["doc_id"]
    for entry in json.loads(
        (worktree / "agent/.index/catalog.json").read_text(encoding="utf-8")
    )["documents"]
}

errors: list[str] = []
for blind_id, value in judgements.items():
    if blind_id not in known_blind:
        errors.append(f"unknown blind id {blind_id}")
    if value not in VALID:
        errors.append(f"illegal judgement {value!r} for {blind_id}")
for query_id, doc_ids in additions.items():
    if query_id not in pooled:
        errors.append(f"unknown query id {query_id}")
        continue
    for doc_id in doc_ids:
        if doc_id in pooled[query_id]:
            errors.append(f"{query_id}: {doc_id} is already a pooled candidate")
        elif doc_id not in corpus_ids:
            errors.append(f"{query_id}: {doc_id} is not in the published mirror")
cleared = sum(
    sum(
        candidate["judgement"] != "pending" and candidate["blind_id"] not in judgements
        for candidate in query["candidates"]
    )
    + len(
        set(query["additional_relevant_doc_ids"])
        - set(additions.get(query["query_id"], []))
    )
    + (query["candidate_pool_complete"] and not complete.get(query["query_id"], False))
    for query in review["queries"]
)
if cleared and not allow_clearing:
    errors.append(
        f"{cleared} saved decision(s) are missing from the export and would be "
        "cleared; pass --allow-clearing if that is intended"
    )
if errors:
    raise SystemExit("refusing to apply:\n  " + "\n  ".join(errors))

pending = 0
for query in review["queries"]:
    for candidate in query["candidates"]:
        value = judgements.get(candidate["blind_id"])
        candidate["judgement"] = value if value else "pending"
        pending += value is None
    query["additional_relevant_doc_ids"] = sorted(
        set(additions.get(query["query_id"], []))
    )
    query["candidate_pool_complete"] = bool(complete.get(query["query_id"], False))

review_path.write_text(
    json.dumps(review, indent=2, sort_keys=True, ensure_ascii=False) + "\n",
    encoding="utf-8",
)

incomplete = sum(not q["candidate_pool_complete"] for q in review["queries"])
print(
    json.dumps(
        {
            "written": str(review_path),
            "pending_judgement_count": pending,
            "incomplete_pool_count": incomplete,
            "relevant_label_count": sum(v == "relevant" for v in judgements.values()),
        }
    )
)
