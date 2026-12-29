from __future__ import annotations

import asyncio
import json
from dataclasses import dataclass
from datetime import date
from pathlib import Path

import pytest
from langchain.agents import create_agent
from langchain_core.language_models import FakeMessagesListChatModel
from langchain_core.messages import AIMessage, HumanMessage, ToolMessage
from langchain_core.runnables import RunnableConfig
from langchain_core.tools import tool

from blogeval.trajectory import (
    GraphRunError,
    RunRecorder,
    TrajectoryError,
    extract_trajectory,
    load_trajectory_set,
    parse_trajectory_set,
    resolve_expected,
    run_trajectory_evaluation,
)

SEED = Path(__file__).parents[1] / "querysets" / "agent-trajectory-v1.seed.json"


@dataclass(frozen=True)
class Entry:
    doc_id: str
    category: str
    published_on: date


class FakeRuntime:
    entries = (
        Entry("Dev/new.md", "Dev", date(2026, 8, 1)),
        Entry("AI/mid.md", "AI", date(2026, 3, 10)),
        Entry("Dev/old.md", "Dev", date(2024, 1, 1)),
    )

    def filter(self, *, tags=None, category=None, date_from=None, date_to=None):
        return tuple(
            e
            for e in self.entries
            if (category is None or e.category == category)
            and (date_from is None or e.published_on >= date_from)
            and (date_to is None or e.published_on <= date_to)
        )


def url_for(doc_id: str) -> str:
    return "https://example.test/blog/" + doc_id.removesuffix(".md").replace(" ", "%20")


def _item(**overrides):
    item = {
        "query_id": "q",
        "intent": "find-post",
        "query": "질문",
        "expected": {"doc_ids": ["AI/mid.md"]},
        "label_source": "test",
        "constraints": {"max_tool_calls": 2, "forbidden_tools": ["list_posts"]},
    }
    item.update(overrides)
    return {
        "schema": "blogeval.agent-trajectory.v1",
        "dataset_id": "t",
        "label_status": "test",
        "items": [item],
    }


def test_committed_seed_set_parses_and_covers_every_intent():
    dataset = load_trajectory_set(SEED)
    assert {item.intent for item in dataset.items} == {
        "find-post",
        "survey-topic",
        "recent-activity",
        "trace-error",
        "compare-posts",
    }


@pytest.mark.parametrize(
    "override",
    [
        {"intent": "unknown"},
        {"expected": {"doc_ids": ["a.md"], "recent": {"count": 1}}},
        {"constraints": {"max_tool_calls": 0}},
    ],
)
def test_malformed_items_are_rejected(override):
    with pytest.raises(TrajectoryError):
        parse_trajectory_set(_item(**override))


def test_recent_and_filter_expectations_follow_the_served_catalog():
    runtime = FakeRuntime()
    recent = parse_trajectory_set(
        _item(expected={"recent": {"count": 1, "category": "Dev"}})
    ).items[0]
    dated = parse_trajectory_set(
        _item(expected={"filter": {"date_from": "2026-03-01", "date_to": "2026-03-31"}})
    ).items[0]
    unpublished = parse_trajectory_set(_item(expected={"doc_ids": ["gone.md"]})).items[
        0
    ]

    assert resolve_expected(recent, runtime) == ("Dev/new.md",)
    assert resolve_expected(dated, runtime) == ("AI/mid.md",)
    with pytest.raises(TrajectoryError, match="unpublished"):
        resolve_expected(unpublished, runtime)


def test_trajectory_separates_retrieved_read_and_cited_posts():
    known = frozenset({"AI/mid.md", "Dev/new.md", "Dev/old.md"})
    messages = [
        HumanMessage("질문"),
        AIMessage(
            "",
            tool_calls=[{"name": "keyword_search", "args": {"query": "x"}, "id": "1"}],
            usage_metadata={
                "input_tokens": 100,
                "output_tokens": 5,
                "total_tokens": 105,
            },
        ),
        ToolMessage('1. [AI/mid.md] "Mid"\n2. [Dev/old.md] "Old"', tool_call_id="1"),
        AIMessage(
            "",
            tool_calls=[
                {"name": "read_post", "args": {"path": "AI/mid.md"}, "id": "2"}
            ],
            usage_metadata={
                "input_tokens": 200,
                "output_tokens": 5,
                "total_tokens": 205,
            },
        ),
        ToolMessage("body", tool_call_id="2"),
        AIMessage(
            "답: [Mid](https://example.test/blog/AI/mid), "
            "https://example.test/blog/AI/ghost",
            usage_metadata={
                "input_tokens": 300,
                "output_tokens": 20,
                "total_tokens": 320,
            },
        ),
    ]
    trajectory = extract_trajectory(
        messages,
        url_to_doc_id={url_for(d): d for d in known},
        known_doc_ids=known,
    )

    assert [call.name for call in trajectory.tool_calls] == [
        "keyword_search",
        "read_post",
    ]
    assert trajectory.model_calls == 3
    assert (trajectory.input_tokens, trajectory.output_tokens) == (600, 30)
    assert trajectory.retrieved_doc_ids == {"AI/mid.md", "Dev/old.md"}
    assert trajectory.read_doc_ids == {"AI/mid.md"}
    assert trajectory.cited_doc_ids == {
        "AI/mid.md",
        "unknown:https://example.test/blog/AI/ghost",
    }


def test_run_scores_constraints_and_keeps_going_after_a_failed_item():
    payload = _item()
    payload["items"].append({**payload["items"][0], "query_id": "broken"})
    dataset = parse_trajectory_set(payload)

    async def run_graph(arm, query):
        if run_graph.calls:
            raise RuntimeError("provider down")
        run_graph.calls += 1
        return [
            AIMessage(
                "",
                tool_calls=[
                    {"name": "list_posts", "args": {}, "id": str(i)} for i in range(3)
                ],
            ),
            AIMessage("[AI/mid.md]"),
        ]

    run_graph.calls = 0
    summary, results = asyncio.run(
        run_trajectory_evaluation(
            dataset,
            arm="guest",
            runtime=FakeRuntime(),
            run_graph=run_graph,
            url_for=url_for,
        )
    )

    assert results[0].cited_recall == 1.0
    assert results[0].constraint_failures == ("tool_calls>2", "forbidden:list_posts")
    assert results[0].answer == "[AI/mid.md]"
    assert results[1].error == "RuntimeError: provider down"
    assert summary.errors == 1
    assert summary.constraint_pass_rate == 0.0
    json.dumps(summary.by_intent)


def test_failed_run_keeps_the_tools_it_reached_and_has_no_answer():
    dataset = parse_trajectory_set(_item())

    async def run_graph(arm, query):
        partial = [
            HumanMessage(query),
            AIMessage(
                "",
                tool_calls=[
                    {"name": "read_post", "args": {"path": "AI/mid.md"}, "id": "1"}
                ],
            ),
            ToolMessage("[AI/mid.md] body", tool_call_id="1"),
            AIMessage(
                "[AI/mid.md] interim",
                usage_metadata={
                    "input_tokens": 70,
                    "output_tokens": 7,
                    "total_tokens": 77,
                },
            ),
        ]
        raise GraphRunError(RuntimeError("budget exhausted"), partial)

    summary, results = asyncio.run(
        run_trajectory_evaluation(
            dataset,
            arm="guest",
            runtime=FakeRuntime(),
            run_graph=run_graph,
            url_for=url_for,
        )
    )

    assert results[0].tool_sequence == ("read_post",)
    assert results[0].read_recall == 1.0
    assert results[0].cited_recall == 0.0
    assert results[0].error == "RuntimeError: budget exhausted"
    assert summary.errors == 1
    assert (summary.total_input_tokens, summary.total_output_tokens) == (70, 7)


class ToolFakeModel(FakeMessagesListChatModel):
    def bind_tools(self, tools, **kwargs):
        return self


def _reply(content="", *, call=None, tokens):
    return AIMessage(
        content,
        tool_calls=[call] if call else [],
        usage_metadata={
            "input_tokens": tokens,
            "output_tokens": 1,
            "total_tokens": tokens + 1,
        },
    )


def test_recorder_counts_the_tools_and_tokens_of_a_delegated_agent():
    @tool
    def read_post(path: str) -> str:
        """Read a post."""
        return f"[{path}] body"

    child = create_agent(
        ToolFakeModel(
            responses=[
                _reply(
                    call={
                        "name": "read_post",
                        "args": {"path": "AI/mid.md"},
                        "id": "c1",
                    },
                    tokens=100,
                ),
                _reply("report", tokens=200),
            ]
        ),
        tools=[read_post],
    )

    @tool
    async def task(description: str, config: RunnableConfig) -> str:
        """Delegate."""
        result = await child.ainvoke({"messages": [("user", description)]}, config)
        return result["messages"][-1].text

    root = create_agent(
        ToolFakeModel(
            responses=[
                _reply(
                    call={"name": "task", "args": {"description": "x"}, "id": "r1"},
                    tokens=10,
                ),
                _reply("[AI/mid.md] answer", tokens=20),
            ]
        ),
        tools=[task],
    )
    recorder = RunRecorder()
    result = asyncio.run(
        root.ainvoke({"messages": [("user", "q")]}, {"callbacks": [recorder]})
    )
    known = frozenset({"AI/mid.md"})
    trajectory = extract_trajectory(
        recorder.messages, url_to_doc_id={}, known_doc_ids=known
    )

    assert "read_post" not in str(result["messages"])
    assert [call.name for call in trajectory.tool_calls] == ["task", "read_post"]
    assert trajectory.model_calls == 4
    assert trajectory.input_tokens == 330
    assert trajectory.read_doc_ids == known
    assert trajectory.final_text == "[AI/mid.md] answer"


def test_a_failed_read_is_not_credited():
    known = frozenset({"AI/mid.md", "Dev/old.md"})
    messages = [
        AIMessage(
            "",
            tool_calls=[
                {"name": "read_post", "args": {"path": "AI/mid.md"}, "id": "1"},
                {"name": "read_post", "args": {"path": "Dev/old.md"}, "id": "2"},
            ],
        ),
        ToolMessage("invalid offset", tool_call_id="1", status="error"),
    ]

    trajectory = extract_trajectory(messages, url_to_doc_id={}, known_doc_ids=known)

    assert len(trajectory.tool_calls) == 2
    assert trajectory.read_doc_ids == frozenset()
    assert trajectory.retrieved_doc_ids == frozenset()


@pytest.mark.parametrize("limit", [0, -1])
def test_a_nonpositive_limit_stops_before_any_run(limit):
    async def run_graph(arm, query):
        raise AssertionError("no paid run may start")

    with pytest.raises(TrajectoryError, match="limit"):
        asyncio.run(
            run_trajectory_evaluation(
                parse_trajectory_set(_item()),
                arm="guest",
                runtime=FakeRuntime(),
                run_graph=run_graph,
                url_for=url_for,
                limit=limit,
            )
        )
