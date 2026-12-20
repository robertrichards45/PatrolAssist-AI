"""Conversational agent endpoint: tool calls pass through, one charge per question, citations never come from interpret."""
import json

from tests.test_platform import app, client, token  # noqa: F401  (pytest fixture reuse)


class FakeRaw:
    def __init__(self, replies):
        self.replies = list(replies)
        self.calls = []

    def __call__(self, payload):
        self.calls.append(payload)
        return self.replies.pop(0)


def test_agent_returns_tool_calls_then_answer(app):  # noqa: F811
    h = {"Authorization": f"Bearer {token(app)}"}
    c = client(app)
    msgs = [{"role": "user", "content": "guy pulled his arm away when I went to cuff him"}]
    assert c.post("/v1/ai/agent", json={"messages": msgs}, headers=h).status_code == 503  # no key configured
    call = {"id": "c1", "type": "function", "function": {"name": "search_law", "arguments": json.dumps({"query": "resisting arrest"})}}
    fake = FakeRaw([{"content": None, "tool_calls": [call]}, {"content": "That's resisting arrest under Tex. Penal Code § 38.03.", "tool_calls": None}])
    app.state.ai_raw_provider = fake
    r = c.post("/v1/ai/agent", json={"messages": msgs, "jurisdictions": ["US-TX", "US-FED"], "agency": "Sheriff's office"}, headers=h).json()
    assert r["tool_calls"][0]["function"]["name"] == "search_law"
    sent = fake.calls[0]
    assert "US-TX" in sent["messages"][0]["content"] and "Sheriff's office" in sent["messages"][0]["content"]
    assert any(t["function"]["name"] == "start_report" for t in sent["tools"])
    msgs += [{"role": "assistant", "content": "", "tool_calls": r["tool_calls"]},
             {"role": "tool", "tool_call_id": "c1", "content": json.dumps([{"citation": "Tex. Penal Code § 38.03"}])}]
    r2 = c.post("/v1/ai/agent", json={"messages": msgs, "jurisdictions": ["US-TX"]}, headers=h).json()
    assert "38.03" in r2["content"] and r2["tool_calls"] == []
    assert fake.calls[1]["messages"][-1]["role"] == "tool"
    me = c.get("/v1/me", headers=h).json()
    assert me["ai_used_today"] == 1  # the tool step didn't count as a second question


def test_agent_rejects_assistant_last(app):  # noqa: F811
    h = {"Authorization": f"Bearer {token(app)}"}
    app.state.ai_raw_provider = FakeRaw([])
    r = client(app).post("/v1/ai/agent", json={"messages": [{"role": "assistant", "content": "hi"}]}, headers=h)
    assert r.status_code == 400


def test_interpret_drops_citations(app):  # noqa: F811
    h = {"Authorization": f"Bearer {token(app)}"}
    app.state.ai_raw_provider = FakeRaw([{"content": json.dumps({"understood": "Took a car on a test drive and kept it.", "searches": ["unauthorized use of a motor vehicle", "Fla. Stat. § 812.014", "theft", "18 USC 2312"]})}])
    r = client(app).post("/v1/ai/interpret", json={"query": "took a car for a test drive and never came back", "jurisdictions": ["US-FL"]}, headers=h).json()
    assert r["searches"] == ["unauthorized use of a motor vehicle", "theft"]
    assert r["understood"].startswith("Took a car")
    assert client(app).get("/v1/me", headers=h).json()["ai_used_today"] == 1


def test_device_signin_is_quiet_and_tied_to_its_secret(app):  # noqa: F811
    c = client(app)
    body = {"device_id": "abcdefgh12345678", "secret": "s" * 40}
    t1 = c.post("/v1/auth/device", json=body).json()["token"]
    assert c.get("/v1/me", headers={"Authorization": f"Bearer {t1}"}).status_code == 200
    assert c.post("/v1/auth/device", json=body).status_code == 200  # same phone signs in again
    assert c.post("/v1/auth/device", json={**body, "secret": "x" * 40}).status_code == 401  # someone else's id
    for i in range(4):
        c.post("/v1/auth/device", json={"device_id": f"newdevice{i:08d}", "secret": "s" * 40})
    assert c.post("/v1/auth/device", json={"device_id": "onemoredevice000", "secret": "s" * 40}).status_code == 429


def test_responses_api_conversion_round_trip():
    from app import ai
    payload = {"messages": [{"role": "system", "content": "SYS"}, {"role": "user", "content": "hi"},
                            {"role": "assistant", "content": "", "tool_calls": [{"id": "c1", "type": "function", "function": {"name": "search_law", "arguments": "{\"query\":\"dui\"}"}}]},
                            {"role": "tool", "tool_call_id": "c1", "content": "[1]"}],
               "tools": ai.AGENT_TOOLS, "temperature": 0.2}
    req = ai.to_responses_request(payload)
    assert req["instructions"] == "SYS" and req["store"] is False and "temperature" not in req
    assert req["input"][1] == {"type": "function_call", "call_id": "c1", "name": "search_law", "arguments": "{\"query\":\"dui\"}"}
    assert req["input"][2] == {"type": "function_call_output", "call_id": "c1", "output": "[1]"}
    assert req["tools"][0]["type"] == "function" and "parameters" in req["tools"][0] and "function" not in req["tools"][0]
    out = ai.from_responses_output({"output": [{"type": "reasoning"}, {"type": "function_call", "call_id": "c2", "name": "read_law", "arguments": "{}"},
                                               {"type": "message", "content": [{"type": "output_text", "text": "ok"}]}]})
    assert out["content"] == "ok" and out["tool_calls"] == [{"id": "c2", "type": "function", "function": {"name": "read_law", "arguments": "{}"}}]
    assert out["_usage"] == {"model": "", "input_tokens": 0, "output_tokens": 0}
    assert ai.to_responses_request({"messages": [{"role": "system", "content": "x"}], "response_format": {"type": "json_object"}})["text"] == {"format": {"type": "json_object"}}


def test_system_only_request_still_has_input():
    from app import ai
    req = ai.to_responses_request({"messages": [{"role": "system", "content": "Reply with JSON"}]})
    assert req["input"] == [{"role": "user", "content": "Reply with JSON"}] and "instructions" not in req


def test_ai_spend_is_recorded_and_the_daily_budget_pauses_ai(app, monkeypatch):  # noqa: F811
    h = {"Authorization": f"Bearer {token(app)}"}
    c = client(app)
    usage = {"model": "gpt-6.2-sol", "input_tokens": 300000, "output_tokens": 50000}  # ~$1.10 at $2/$10
    app.state.ai_raw_provider = lambda payload: {"content": "ok", "tool_calls": None, "_usage": usage}
    monkeypatch.setenv("PATROLASSIST_AI_DAILY_BUDGET_USD", "2")
    assert c.post("/v1/ai/agent", json={"messages": [{"role": "user", "content": "a"}]}, headers=h).status_code == 200
    assert c.post("/v1/ai/agent", json={"messages": [{"role": "user", "content": "b"}]}, headers=h).status_code == 200
    r = c.post("/v1/ai/agent", json={"messages": [{"role": "user", "content": "c"}]}, headers=h)
    assert r.status_code == 503 and "budget" in r.json()["detail"]
    monkeypatch.setenv("PATROLASSIST_ADMIN_TOKEN", "owner-secret")
    page = c.get("/admin?token=owner-secret").text
    assert "AI spend today" in page and "$2.20" in page and "gpt-6.2-sol" in page


def test_agent_response_never_leaks_usage(app):  # noqa: F811
    h = {"Authorization": f"Bearer {token(app)}"}
    app.state.ai_raw_provider = lambda payload: {"content": "hi", "tool_calls": None, "_usage": {"model": "m", "input_tokens": 1, "output_tokens": 1}}
    r = client(app).post("/v1/ai/agent", json={"messages": [{"role": "user", "content": "a"}]}, headers=h).json()
    assert "_usage" not in r and r["content"] == "hi"
