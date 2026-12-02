"""ask_llm(): Groq models in order, then the rule-based fallback. Groq is always mocked here."""
from types import SimpleNamespace

import pytest

from conftest import auth, backend


class FakeGroq:
    """Stands in for the Groq client. `answers` maps model -> text, or an Exception to raise."""

    def __init__(self, answers):
        self.answers = answers
        self.calls = []
        self.chat = SimpleNamespace(completions=SimpleNamespace(create=self._create))

    def _create(self, **kwargs):
        self.calls.append(kwargs)
        answer = self.answers.get(kwargs["model"], RuntimeError("model not available"))
        if isinstance(answer, Exception):
            raise answer
        return SimpleNamespace(choices=[SimpleNamespace(message=SimpleNamespace(content=answer))])


@pytest.fixture
def reported(monkeypatch):
    errors = []
    monkeypatch.setattr(backend, "report_error", lambda message, exc=None: errors.append((message, exc)))
    return errors


@pytest.fixture
def models(monkeypatch):
    monkeypatch.setattr(backend, "GROQ_MODELS", ["openai/gpt-oss-120b", "openai/gpt-oss-20b"])
    return backend.GROQ_MODELS


def use_groq(monkeypatch, answers):
    fake = FakeGroq(answers)
    monkeypatch.setattr(backend, "groq_client", fake)
    return fake


# ---------- no key ----------

def test_no_key_helper_returns_nothing(monkeypatch):
    monkeypatch.setattr(backend, "groq_client", None)
    assert backend.ask_llm("system", "user", 50) == (None, None)


def test_no_key_ask_the_teacher_uses_rules(client, monkeypatch):
    monkeypatch.setattr(backend, "groq_client", None)
    r = client.get("/api/ai?question=teach me 12 months")
    assert r.status_code == 200
    body = r.get_json()
    assert body["source"] == "error_fallback"
    assert "January" in body["text"] and "December" in body["text"]


def test_no_key_unknown_question_gets_default_answer(client, monkeypatch):
    monkeypatch.setattr(backend, "groq_client", None)
    body = client.get("/api/ai?question=zzz").get_json()
    assert body == {"text": backend.DEFAULT_RULE_ANSWER, "source": "error_fallback"}


# ---------- key present (mocked Groq) ----------

def test_key_present_first_model_answers(client, monkeypatch, models, reported):
    fake = use_groq(monkeypatch, {models[0]: "A is for Apple! 🍎"})
    body = client.get("/api/ai?question=what is A").get_json()
    assert body == {"text": "A is for Apple! 🍎", "source": "groq", "model": models[0]}
    assert len(fake.calls) == 1 and reported == []


def test_second_model_used_when_first_fails(client, monkeypatch, models, reported):
    fake = use_groq(monkeypatch, {models[0]: RuntimeError("decommissioned"), models[1]: "B is for Ball!"})
    body = client.get("/api/ai?question=what is B").get_json()
    assert body["source"] == "groq" and body["model"] == models[1]
    assert [c["model"] for c in fake.calls] == models
    # The real exception is reported (Sentry + stdout), not swallowed.
    assert len(reported) == 1 and str(reported[0][1]) == "decommissioned"


def test_all_models_fail_falls_back_to_rules(client, monkeypatch, models, reported):
    use_groq(monkeypatch, {})
    body = client.get("/api/ai?question=days of the week").get_json()
    assert body["source"] == "error_fallback" and "Monday" in body["text"]
    assert len(reported) == 2


def test_empty_answer_counts_as_failure(monkeypatch, models, reported):
    use_groq(monkeypatch, {models[0]: "   ", models[1]: "ok"})
    assert backend.ask_llm("s", "u", 10) == ("ok", models[1])
    assert len(reported) == 1


def test_request_shape(monkeypatch, models):
    fake = use_groq(monkeypatch, {models[0]: "{}"})
    backend.ask_llm("sys", "usr", 100, temperature=0.1, json_mode=True)
    call = fake.calls[0]
    assert call["messages"] == [{"role": "system", "content": "sys"}, {"role": "user", "content": "usr"}]
    assert call["response_format"] == {"type": "json_object"}
    assert call["reasoning_effort"] == "low" and call["max_completion_tokens"] > 100


def test_retired_models_are_not_defaults():
    import inspect
    source = inspect.getsource(backend)
    assert "llama3-8b-8192" not in source
    assert "google.generativeai" not in source and "gemini-1.5-flash" not in source
    assert "import replicate" not in source


# ---------- child safety stays in place ----------

def test_question_is_redacted_and_safety_rules_sent(client, monkeypatch, models):
    fake = use_groq(monkeypatch, {models[0]: "Let's learn!"})
    client.get("/api/ai?question=my email is kid@example.com")
    system, user = (m["content"] for m in fake.calls[0]["messages"])
    assert backend.AI_SAFETY_RULES in system
    assert "kid@example.com" not in user and "[email]" in user


def test_unsafe_ai_answer_is_replaced(client, monkeypatch, models):
    use_groq(monkeypatch, {models[0]: "You are stupid"})
    body = client.get("/api/ai?question=hello").get_json()
    assert "stupid" not in body["text"]


# ---------- other callers ----------

def test_chat_uses_ai_then_rules(client, make_user, monkeypatch, models, reported):
    token = make_user("chatkid@test.local")["token"]
    use_groq(monkeypatch, {models[0]: "Hi friend! 🌟"})
    body = client.post("/api/chat", json={"message": "hello"}, headers=auth(token)).get_json()
    assert body["reply"] == "Hi friend! 🌟" and body["source"] == "groq"

    monkeypatch.setattr(backend, "groq_client", None)
    body = client.post("/api/chat", json={"message": "can I draw?"}, headers=auth(token)).get_json()
    assert body["source"] == "offline_rules"


def test_poem_and_quiz(client, make_user, monkeypatch, models):
    kid = make_user("poemkid@test.local")["token"]
    teacher = make_user("quizteacher@test.local", "teacher")["token"]
    quiz = '{"questions": [{"question": "What color is the sun? ☀️", "options": ["Blue", "Yellow"], "answer": "Yellow", "skill": "Recognition"}]}'
    fake = use_groq(monkeypatch, {models[0]: "Roses are red"})
    r = client.post("/generate-poem", json={"topic": "flowers"}, headers=auth(kid))
    assert r.status_code == 200 and r.get_json()["poem"] == "Roses are red"

    fake.answers[models[0]] = quiz
    r = client.post("/api/generate-ai-quiz", json={"topic": "colors"}, headers=auth(teacher))
    assert r.status_code == 200 and r.get_json()["questions"][0]["answer"] == "Yellow"

    monkeypatch.setattr(backend, "groq_client", None)
    assert client.post("/generate-poem", json={"topic": "flowers"}, headers=auth(kid)).status_code == 503
    r = client.post("/api/generate-ai-quiz", json={"topic": "colors"}, headers=auth(teacher))
    assert r.status_code == 200 and r.get_json()["questions"] is None
