"""A student's question is answered in writing: the graph skips the video.

The backend sets `text_only` from the account (never from what was typed) and
only for an agent that declares the feature, so an older one is never asked
for something it would render anyway.
"""

import asyncio
import json

import pytest


@pytest.fixture
def intent(agent_import_path):
    from anyq.nodes import intent as module

    return module


def test_text_only_skips_the_video(intent):
    state = {"is_science": True, "user_message": "Пифагор теоремасы", "text_only": True}
    result = asyncio.run(intent.decide_video_needed(state))
    assert result["video_needed"] is False
    assert intent.route_after_video_needed({**state, **result}) == "no_video"


def test_without_it_a_science_question_still_gets_its_video(intent):
    state = {"is_science": True, "user_message": "Пифагор теоремасы"}
    result = asyncio.run(intent.decide_video_needed(state))
    assert intent.route_after_video_needed({**state, **result}) == "video"


def test_the_agent_declares_it(agent_import_path, monkeypatch):
    import agent_ws_client as client

    sent = []

    class _Socket:
        async def send(self, raw):
            sent.append(json.loads(raw))

        async def recv(self):
            return json.dumps({"type": "auth_ok"})

    monkeypatch.setattr(client, "AGENT_SECRET", "s")
    assert asyncio.run(client._authenticate(_Socket()))
    assert "text_only" in sent[0]["features"]
