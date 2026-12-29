"""Agent-level trajectory evaluation: which tools ran, and whether that path found the posts.

The retriever harness scores ranked lists. This module scores the agent's path instead:
it runs the compiled production graph once per item on a fresh thread and records the
tool calls, model calls, tokens, and which expected posts were retrieved, read, and cited.
"""

from __future__ import annotations

import json
import re
import time
import uuid
from collections.abc import Callable, Mapping, Sequence
from dataclasses import asdict, dataclass, field, replace
from datetime import date
from pathlib import Path
from typing import Any
from urllib.parse import unquote

from langchain_core.callbacks import BaseCallbackHandler
from langchain_core.messages import AIMessage, BaseMessage, ToolMessage
from langchain_core.outputs import LLMResult

SCHEMA = "blogeval.agent-trajectory.v1"
RESULT_SCHEMA = "blogeval.agent-trajectory-result.v1"
INTENTS = frozenset(
    {"find-post", "survey-topic", "recent-activity", "trace-error", "compare-posts"}
)
ARMS = frozenset({"guest", "owner"})
_TOOL_DOC_ID = re.compile(r"\[([^\[\]\n]+?\.md)\]")
_POST_URL = re.compile(r"https?://[^\s)\]>\"']+/blog/[^\s)\]>\"']+")


class TrajectoryError(ValueError):
    """The query set or a run result breaks the trajectory contract."""


class GraphRunError(Exception):
    """A graph run raised after producing some messages, kept for diagnosis."""

    def __init__(self, cause: BaseException, messages: Sequence[BaseMessage]):
        super().__init__(str(cause))
        self.cause = cause
        self.messages = tuple(messages)


class RunRecorder(BaseCallbackHandler):
    """Collect model and tool messages of one run, including its subagents.

    A subagent's messages never reach the root state, so reading that state alone
    would hide the searches and tokens a delegated run spent.
    """

    run_inline = True

    def __init__(self) -> None:
        self.messages: list[BaseMessage] = []

    def on_llm_end(self, response: LLMResult, **_: Any) -> None:
        for generations in response.generations:
            for generation in generations:
                message = getattr(generation, "message", None)
                if isinstance(message, BaseMessage):
                    self.messages.append(message)

    def on_tool_end(self, output: Any, **_: Any) -> None:
        update = getattr(output, "update", None)
        messages = update.get("messages") if isinstance(update, Mapping) else [output]
        self.messages.extend(m for m in messages or () if isinstance(m, ToolMessage))


@dataclass(frozen=True, slots=True)
class TrajectoryItem:
    query_id: str
    intent: str
    query: str
    expected: Mapping[str, Any]
    label_source: str
    max_tool_calls: int
    required_any_tools: tuple[str, ...] = ()
    forbidden_tools: tuple[str, ...] = ()


@dataclass(frozen=True, slots=True)
class TrajectorySet:
    dataset_id: str
    label_status: str
    items: tuple[TrajectoryItem, ...]


@dataclass(frozen=True, slots=True)
class ToolCall:
    name: str
    args: Mapping[str, Any]


@dataclass(frozen=True, slots=True)
class Trajectory:
    """What one graph run did, subagents included."""

    tool_calls: tuple[ToolCall, ...]
    model_calls: int
    input_tokens: int
    output_tokens: int
    retrieved_doc_ids: frozenset[str]
    read_doc_ids: frozenset[str]
    cited_doc_ids: frozenset[str]
    final_text: str


@dataclass(frozen=True, slots=True)
class ItemResult:
    query_id: str
    intent: str
    expected_doc_ids: tuple[str, ...]
    tool_sequence: tuple[str, ...]
    tool_calls: int
    model_calls: int
    input_tokens: int
    output_tokens: int
    wall_seconds: float
    retrieved_recall: float
    read_recall: float
    cited_recall: float
    unknown_citations: tuple[str, ...]
    constraint_failures: tuple[str, ...]
    error: str | None = None
    # The visitor-facing answer, kept so a reviewer can tell a missed post from a
    # post that was found but never linked.
    answer: str = ""

    def as_dict(self) -> dict[str, Any]:
        return asdict(self)


@dataclass(frozen=True, slots=True)
class RunSummary:
    arm: str
    items: int
    errors: int
    mean_cited_recall: float
    mean_retrieved_recall: float
    constraint_pass_rate: float
    mean_tool_calls: float
    total_input_tokens: int
    total_output_tokens: int
    by_intent: Mapping[str, Mapping[str, float]] = field(default_factory=dict)


def _strings(value: object, *, location: str) -> tuple[str, ...]:
    if value is None:
        return ()
    if not isinstance(value, list) or not all(isinstance(v, str) for v in value):
        raise TrajectoryError(f"{location} must be a list of strings")
    return tuple(value)


def parse_trajectory_set(payload: Mapping[str, Any]) -> TrajectorySet:
    if payload.get("schema") != SCHEMA:
        raise TrajectoryError(f"schema must be {SCHEMA}")
    raw_items = payload.get("items")
    if not isinstance(raw_items, list) or not raw_items:
        raise TrajectoryError("items must be a non-empty list")
    items: list[TrajectoryItem] = []
    seen: set[str] = set()
    for index, raw in enumerate(raw_items):
        where = f"items[{index}]"
        if not isinstance(raw, Mapping):
            raise TrajectoryError(f"{where} must be an object")
        query_id = raw.get("query_id")
        if not isinstance(query_id, str) or not query_id or query_id in seen:
            raise TrajectoryError(f"{where}.query_id must be a unique string")
        seen.add(query_id)
        intent = raw.get("intent")
        if intent not in INTENTS:
            raise TrajectoryError(f"{where}.intent must be one of {sorted(INTENTS)}")
        query = raw.get("query")
        if not isinstance(query, str) or not query.strip():
            raise TrajectoryError(f"{where}.query must be text")
        expected = raw.get("expected")
        if not isinstance(expected, Mapping) or len(expected) != 1:
            raise TrajectoryError(f"{where}.expected must name exactly one source")
        if not ({"doc_ids", "recent", "filter"} >= expected.keys()):
            raise TrajectoryError(f"{where}.expected must be doc_ids, recent or filter")
        constraints = raw.get("constraints")
        if not isinstance(constraints, Mapping):
            raise TrajectoryError(f"{where}.constraints must be an object")
        max_calls = constraints.get("max_tool_calls")
        if (
            isinstance(max_calls, bool)
            or not isinstance(max_calls, int)
            or max_calls < 1
        ):
            raise TrajectoryError(
                f"{where}.constraints.max_tool_calls must be positive"
            )
        label_source = raw.get("label_source")
        if not isinstance(label_source, str) or not label_source:
            raise TrajectoryError(f"{where}.label_source must be text")
        items.append(
            TrajectoryItem(
                query_id=query_id,
                intent=intent,
                query=query,
                expected=dict(expected),
                label_source=label_source,
                max_tool_calls=max_calls,
                required_any_tools=_strings(
                    constraints.get("required_any_tools"),
                    location=f"{where}.constraints.required_any_tools",
                ),
                forbidden_tools=_strings(
                    constraints.get("forbidden_tools"),
                    location=f"{where}.constraints.forbidden_tools",
                ),
            )
        )
    dataset_id = payload.get("dataset_id")
    label_status = payload.get("label_status")
    if not isinstance(dataset_id, str) or not isinstance(label_status, str):
        raise TrajectoryError("dataset_id and label_status must be text")
    return TrajectorySet(dataset_id, label_status, tuple(items))


def load_trajectory_set(path: Path) -> TrajectorySet:
    return parse_trajectory_set(json.loads(path.read_text(encoding="utf-8")))


def _date(value: object, *, location: str) -> date | None:
    if value is None:
        return None
    if not isinstance(value, str):
        raise TrajectoryError(f"{location} must be YYYY-MM-DD")
    try:
        return date.fromisoformat(value)
    except ValueError as exc:
        raise TrajectoryError(f"{location} must be YYYY-MM-DD") from exc


def published_doc_ids(runtime: Any) -> frozenset[str]:
    return frozenset(str(entry.doc_id) for entry in runtime.entries)


def resolve_expected(item: TrajectoryItem, runtime: Any) -> tuple[str, ...]:
    """Turn an item's expectation into doc ids against the served catalog.

    Recent and filter items are resolved at run time so they follow new posts instead
    of going stale with every publish.
    """

    expected = item.expected
    if "doc_ids" in expected:
        doc_ids = _strings(expected["doc_ids"], location=f"{item.query_id}.doc_ids")
        published = published_doc_ids(runtime)
        missing = [d for d in doc_ids if d not in published]
        if missing:
            raise TrajectoryError(
                f"{item.query_id} expects unpublished posts: {missing}"
            )
        return doc_ids
    if "recent" in expected:
        spec = expected["recent"]
        count = spec.get("count") if isinstance(spec, Mapping) else None
        if isinstance(count, bool) or not isinstance(count, int) or count < 1:
            raise TrajectoryError(f"{item.query_id}.recent.count must be positive")
        entries = runtime.filter(category=spec.get("category"))
        return tuple(str(entry.doc_id) for entry in entries[:count])
    spec = expected["filter"]
    if not isinstance(spec, Mapping):
        raise TrajectoryError(f"{item.query_id}.filter must be an object")
    entries = runtime.filter(
        tags=_strings(spec.get("tags"), location=f"{item.query_id}.filter.tags")
        or None,
        category=spec.get("category"),
        date_from=_date(spec.get("date_from"), location=f"{item.query_id}.date_from"),
        date_to=_date(spec.get("date_to"), location=f"{item.query_id}.date_to"),
    )
    if not entries:
        raise TrajectoryError(f"{item.query_id} filter matches no published post")
    return tuple(str(entry.doc_id) for entry in entries)


def _text(message: BaseMessage) -> str:
    content = message.content
    if isinstance(content, str):
        return content
    parts: list[str] = []
    for block in content if isinstance(content, list) else ():
        if isinstance(block, str):
            parts.append(block)
        elif isinstance(block, Mapping) and isinstance(block.get("text"), str):
            parts.append(block["text"])
    return "".join(parts)


def _url_key(url: str) -> str:
    return unquote(url).rstrip("/.,;:")


def extract_trajectory(
    messages: Sequence[BaseMessage],
    *,
    url_to_doc_id: Mapping[str, str],
    known_doc_ids: frozenset[str],
) -> Trajectory:
    """Read the path of one run from its messages in the order they finished."""

    tool_calls: list[ToolCall] = []
    model_calls = 0
    input_tokens = 0
    output_tokens = 0
    retrieved: set[str] = set()
    read: set[str] = set()
    completed = {
        message.tool_call_id
        for message in messages
        if isinstance(message, ToolMessage) and message.status != "error"
    }
    for message in messages:
        if isinstance(message, AIMessage):
            model_calls += 1
            usage = message.usage_metadata or {}
            input_tokens += int(usage.get("input_tokens", 0) or 0)
            output_tokens += int(usage.get("output_tokens", 0) or 0)
            for call in message.tool_calls:
                args = call.get("args") or {}
                tool_calls.append(ToolCall(name=call["name"], args=args))
                path = args.get("path")
                if (
                    call["name"] == "read_post"
                    and call["id"] in completed
                    and path in known_doc_ids
                ):
                    read.add(path)
        elif isinstance(message, ToolMessage):
            retrieved.update(
                doc_id
                for doc_id in _TOOL_DOC_ID.findall(_text(message))
                if doc_id in known_doc_ids
            )
    final_text = ""
    for message in reversed(messages):
        if isinstance(message, AIMessage) and not message.tool_calls:
            final_text = _text(message)
            break
    cited: set[str] = set()
    for url in _POST_URL.findall(final_text):
        doc_id = url_to_doc_id.get(_url_key(url))
        cited.add(doc_id if doc_id is not None else f"unknown:{_url_key(url)}")
    cited.update(doc_id for doc_id in known_doc_ids if doc_id in final_text)
    return Trajectory(
        tool_calls=tuple(tool_calls),
        model_calls=model_calls,
        input_tokens=input_tokens,
        output_tokens=output_tokens,
        retrieved_doc_ids=frozenset(retrieved | read),
        read_doc_ids=frozenset(read),
        cited_doc_ids=frozenset(cited),
        final_text=final_text,
    )


def _recall(found: frozenset[str], expected: tuple[str, ...]) -> float:
    if not expected:
        return 0.0
    return sum(1 for doc_id in expected if doc_id in found) / len(expected)


def score_item(
    item: TrajectoryItem,
    expected_doc_ids: tuple[str, ...],
    trajectory: Trajectory,
    *,
    wall_seconds: float,
) -> ItemResult:
    names = tuple(call.name for call in trajectory.tool_calls)
    failures: list[str] = []
    if len(names) > item.max_tool_calls:
        failures.append(f"tool_calls>{item.max_tool_calls}")
    if item.required_any_tools and not set(item.required_any_tools) & set(names):
        failures.append("missing:" + "|".join(item.required_any_tools))
    failures.extend(
        f"forbidden:{name}" for name in item.forbidden_tools if name in names
    )
    return ItemResult(
        query_id=item.query_id,
        intent=item.intent,
        expected_doc_ids=expected_doc_ids,
        tool_sequence=names,
        tool_calls=len(names),
        model_calls=trajectory.model_calls,
        input_tokens=trajectory.input_tokens,
        output_tokens=trajectory.output_tokens,
        wall_seconds=round(wall_seconds, 3),
        retrieved_recall=_recall(trajectory.retrieved_doc_ids, expected_doc_ids),
        read_recall=_recall(trajectory.read_doc_ids, expected_doc_ids),
        cited_recall=_recall(trajectory.cited_doc_ids, expected_doc_ids),
        unknown_citations=tuple(
            sorted(d for d in trajectory.cited_doc_ids if d.startswith("unknown:"))
        ),
        constraint_failures=tuple(failures),
        answer=trajectory.final_text,
    )


def _mean(values: Sequence[float]) -> float:
    return round(sum(values) / len(values), 4) if values else 0.0


def summarize(arm: str, results: Sequence[ItemResult]) -> RunSummary:
    scored = [r for r in results if r.error is None]
    by_intent: dict[str, dict[str, float]] = {}
    for intent in sorted({r.intent for r in scored}):
        group = [r for r in scored if r.intent == intent]
        by_intent[intent] = {
            "items": len(group),
            "cited_recall": _mean([r.cited_recall for r in group]),
            "retrieved_recall": _mean([r.retrieved_recall for r in group]),
            "mean_tool_calls": _mean([r.tool_calls for r in group]),
        }
    return RunSummary(
        arm=arm,
        items=len(results),
        errors=len(results) - len(scored),
        mean_cited_recall=_mean([r.cited_recall for r in scored]),
        mean_retrieved_recall=_mean([r.retrieved_recall for r in scored]),
        constraint_pass_rate=_mean(
            [0.0 if r.constraint_failures else 1.0 for r in scored]
        ),
        mean_tool_calls=_mean([r.tool_calls for r in scored]),
        total_input_tokens=sum(r.input_tokens for r in results),
        total_output_tokens=sum(r.output_tokens for r in results),
        by_intent=by_intent,
    )


GraphRunner = Callable[[str, str], Any]
"""Async callable ``(arm, query) -> list[BaseMessage]`` that runs one fresh thread."""


async def run_trajectory_evaluation(
    dataset: TrajectorySet,
    *,
    arm: str,
    runtime: Any,
    run_graph: GraphRunner,
    url_for: Callable[[str], str],
    limit: int | None = None,
    clock: Callable[[], float] = time.monotonic,
) -> tuple[RunSummary, tuple[ItemResult, ...]]:
    if arm not in ARMS:
        raise TrajectoryError(f"arm must be one of {sorted(ARMS)}")
    if limit is not None and limit < 1:
        raise TrajectoryError("limit must be positive")
    known = published_doc_ids(runtime)
    url_to_doc_id = {_url_key(url_for(doc_id)): doc_id for doc_id in known}
    items = dataset.items[:limit]
    expected_by_item = {
        item.query_id: resolve_expected(item, runtime) for item in items
    }
    results: list[ItemResult] = []
    for item in items:
        expected = expected_by_item[item.query_id]
        started = clock()
        try:
            messages = await run_graph(arm, item.query)
        except GraphRunError as failed:
            # Keep the tools the run reached before failing; it has no answer.
            trajectory = extract_trajectory(
                failed.messages, url_to_doc_id=url_to_doc_id, known_doc_ids=known
            )
            scored = score_item(
                item, expected, trajectory, wall_seconds=clock() - started
            )
            cause = failed.cause
            results.append(
                replace(
                    scored,
                    cited_recall=0.0,
                    unknown_citations=(),
                    error=f"{type(cause).__name__}: {str(cause)[:200]}",
                )
            )
            continue
        except Exception as exc:  # one failed item must not hide the others
            results.append(
                ItemResult(
                    query_id=item.query_id,
                    intent=item.intent,
                    expected_doc_ids=expected,
                    tool_sequence=(),
                    tool_calls=0,
                    model_calls=0,
                    input_tokens=0,
                    output_tokens=0,
                    wall_seconds=round(clock() - started, 3),
                    retrieved_recall=0.0,
                    read_recall=0.0,
                    cited_recall=0.0,
                    unknown_citations=(),
                    constraint_failures=(),
                    error=f"{type(exc).__name__}: {str(exc)[:200]}",
                )
            )
            continue
        trajectory = extract_trajectory(
            messages, url_to_doc_id=url_to_doc_id, known_doc_ids=known
        )
        results.append(
            score_item(item, expected, trajectory, wall_seconds=clock() - started)
        )
    return summarize(arm, results), tuple(results)


def result_document(
    dataset: TrajectorySet,
    summary: RunSummary,
    results: Sequence[ItemResult],
    *,
    method_id: str,
    corpus_fingerprint: str,
) -> dict[str, Any]:
    return {
        "schema": RESULT_SCHEMA,
        "dataset_id": dataset.dataset_id,
        "label_status": dataset.label_status,
        "arm": summary.arm,
        "retriever_method": method_id,
        "corpus_fingerprint": corpus_fingerprint,
        "summary": asdict(summary),
        "items": [result.as_dict() for result in results],
    }


def production_graph_runner() -> GraphRunner:
    """Run the production graph exactly as a guest or the owner would reach it.

    The guest arm uses the anonymous identity and permission, so it gets the guest
    model, budget, prompt, and tool allowlist. The owner arm has the site
    owner's permissions, so it gets memory, file tools, and subagents. Each item runs on a fresh in-memory thread and store.
    """

    import os
    from types import SimpleNamespace

    from aegra_api.services.graph_factory import build_server_runtime
    from agent.capabilities.quickjs import BoundedQuickJSMiddleware
    from agent.capabilities.subagents import dynamic_subagents_allowed
    from agent.graph import OPENAI_GUEST_MODEL_SPEC, create_graph
    from agent.identity import ANONYMOUS_PERMISSION
    from langgraph.checkpoint.memory import InMemorySaver
    from langgraph.store.memory import InMemoryStore

    # The server refuses runs without explicit models. Both arms use the one model the
    # guest contract allows, so the arms differ only in prompt and tools.
    os.environ.setdefault("GUEST_MODEL", OPENAI_GUEST_MODEL_SPEC)
    os.environ.setdefault("MODEL", OPENAI_GUEST_MODEL_SPEC)

    async def run(arm: str, query: str) -> list[BaseMessage]:
        store = InMemoryStore()
        if arm == "guest":
            user = SimpleNamespace(
                identity=f"anon:{uuid.uuid4()}",
                display_name="trajectory-eval-guest",
                is_authenticated=True,
                permissions=[ANONYMOUS_PERMISSION],
            )
        else:
            user = SimpleNamespace(
                identity="trajectory-eval-owner",
                display_name="trajectory-eval-owner",
                is_authenticated=True,
                permissions=["admin", "model:select"],
            )
        runtime = build_server_runtime(
            access_context="threads.create_run", store=store, user=user, context={}
        )
        recorder = RunRecorder()
        config = {
            "configurable": {
                "thread_id": str(uuid.uuid4()),
                # The memory backend scopes files by this identity.
                "langgraph_auth_user": user,
            },
            "callbacks": [recorder],
        }
        delegates = arm == "guest" or dynamic_subagents_allowed(runtime)
        quickjs = BoundedQuickJSMiddleware(enabled=delegates, subagents=delegates)
        try:
            graph = create_graph(
                runtime=runtime, config=config, quickjs_middleware=quickjs
            ).copy(update={"checkpointer": InMemorySaver(), "store": store})
            await graph.ainvoke(
                {"messages": [{"role": "user", "content": query}]}, config
            )
        except Exception as exc:
            raise GraphRunError(exc, recorder.messages) from exc
        finally:
            await quickjs.aclose()
        return recorder.messages

    return run
