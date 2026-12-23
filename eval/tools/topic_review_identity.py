"""Identity shared by the review page and the script that applies its export."""

from __future__ import annotations

import hashlib
import json


def review_identity(review: dict) -> dict[str, str]:
    """Name the dataset and checksum its pool, leaving out the owner's decisions.

    Applying a partial export changes the manifest's decisions but not its pool, so a
    page that is still open can export again.
    """

    pool = {
        "candidate_generation": review["candidate_generation"],
        "corpus": review["corpus"],
        "dataset_id": review["dataset_id"],
        "queries": [
            {
                "candidates": [[c["blind_id"], c["doc_id"]] for c in q["candidates"]],
                "query": q["query"],
                "query_id": q["query_id"],
            }
            for q in review["queries"]
        ],
        "seed_checksum": review["seed_checksum"],
    }
    payload = json.dumps(pool, ensure_ascii=False, sort_keys=True).encode("utf-8")
    return {
        "dataset_id": review["dataset_id"],
        "pool_checksum": "sha256:" + hashlib.sha256(payload).hexdigest(),
    }
