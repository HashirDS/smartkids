"""Teacher answers for ages 3-6: no markdown on the board, nothing odd read aloud, short answers."""
from types import SimpleNamespace

import pytest

from conftest import backend
from text_clean import limit_words, speech_text, strip_markdown

MARKDOWN_ANSWER = (
    "## What is a robot?\n"
    "A robot is a **machine** that can _move_ by itself! 🤖\n"
    "- It has a **body** (like a toy)\n"
    "- It follows `instructions`\n"
    "* It can help people"
)


class FakeGroq:
    def __init__(self, text):
        self.calls = []
        self.text = text
        self.chat = SimpleNamespace(completions=SimpleNamespace(create=self._create))

    def _create(self, **kwargs):
        self.calls.append(kwargs)
        return SimpleNamespace(choices=[SimpleNamespace(message=SimpleNamespace(content=self.text))])


def use_groq(monkeypatch, text):
    fake = FakeGroq(text)
    monkeypatch.setattr(backend, "groq_client", fake)
    monkeypatch.setattr(backend, "GROQ_MODELS", ["openai/gpt-oss-120b"])
    return fake


def has_markdown(text):
    return any(mark in text for mark in ("**", "*", "`", "#", "_")) or any(
        line.lstrip().startswith(("- ", "* ", "+ ")) for line in text.split("\n"))


# ---------- the cleaner ----------

def test_strip_markdown_keeps_the_words_and_emoji():
    clean = strip_markdown(MARKDOWN_ANSWER)
    assert not has_markdown(clean)
    for word in ("What is a robot?", "machine", "move", "body (like a toy)", "instructions", "It can help people", "🤖"):
        assert word in clean


def test_strip_markdown_leaves_plain_text_alone():
    plain = "A is for Apple 🍎. B is for Ball 🏀. 2 + 2 = 4, and my_name stays."
    assert strip_markdown(plain) == plain
    assert strip_markdown("") == "" and strip_markdown(None) == ""


def test_strip_markdown_keeps_urdu_and_arabic():
    assert strip_markdown("**شاباش!** ا الف") == "شاباش! ا الف"
    assert strip_markdown("- أَحْسَنْتَ! ب") == "أَحْسَنْتَ! ب"


def test_speech_text_has_no_symbols_or_emoji():
    spoken = speech_text(MARKDOWN_ANSWER)
    assert not has_markdown(spoken)
    assert "🤖" not in spoken and "\n" not in spoken
    assert "It has a body (like a toy). It follows instructions." in spoken
    assert speech_text("Hello children") == "Hello children"
    assert speech_text("Great job! 🌟🎉") == "Great job!"


def test_limit_words_keeps_whole_sentences():
    text = "A robot is a machine. It can move and help people! It has many parts inside."
    assert limit_words(text, 12) == "A robot is a machine. It can move and help people!"
    # The first sentence is never cut, so a full list survives.
    months = "Here they are: January, February, March, April, May, June, July, August, September, October, November, December!"
    assert limit_words(months + " Which month is your birthday?", 5) == months


# ---------- /api/ai ----------

def test_ask_the_teacher_returns_clean_text(client, monkeypatch):
    use_groq(monkeypatch, MARKDOWN_ANSWER)
    body = client.get("/api/ai?question=What is a robot?").get_json()
    assert body["source"] == "groq"
    assert not has_markdown(body["text"])
    assert "machine" in body["text"] and "🤖" in body["text"]


def test_ask_the_teacher_trims_long_answers(client, monkeypatch):
    long_answer = " ".join(f"Sentence number {i} has exactly seven words." for i in range(1, 31))
    use_groq(monkeypatch, long_answer)
    text = client.get("/api/ai?question=Tell me about robots").get_json()["text"]
    assert len(text.split()) <= backend.AI_ANSWER_MAX_WORDS
    assert text.endswith(".")


def test_ask_the_teacher_asks_for_short_plain_answers(client, monkeypatch):
    fake = use_groq(monkeypatch, "A robot is a machine that helps people. 🤖")
    client.get("/api/ai?question=What is a robot?")
    call = fake.calls[0]
    system = call["messages"][0]["content"]
    assert "NO markdown" in system and "TWO or THREE short sentences" in system
    assert backend.AI_SAFETY_RULES in system                      # safety rules still sent
    assert backend.AI_ANSWER_MAX_TOKENS <= 150
    assert call["max_completion_tokens"] == backend.AI_ANSWER_MAX_TOKENS + 600   # reasoning model headroom


def test_fallback_answers_are_unchanged(client, monkeypatch):
    monkeypatch.setattr(backend, "groq_client", None)
    body = client.get("/api/ai?question=teach me 12 months").get_json()
    assert body["source"] == "error_fallback"
    assert body["text"] == backend.rule_based_answer("teach me 12 months")
    body = client.get("/api/ai?question=zzz qqq").get_json()
    assert body == {"text": backend.DEFAULT_RULE_ANSWER, "source": "error_fallback"}


def test_safety_filter_still_runs_on_cleaned_answers(client, monkeypatch):
    # redact_for_ai() still runs on the question before it reaches the model.
    fake = use_groq(monkeypatch, "Hello! **Let's learn.**")
    client.get("/api/ai?question=my email is kid@example.com what is a robot")
    assert "kid@example.com" not in fake.calls[0]["messages"][1]["content"]


# ---------- /api/tts ----------

@pytest.fixture
def spoken(monkeypatch):
    """No Azure key: the route hands the text to the free voice. Capture what it would say."""
    said = []
    monkeypatch.setattr(backend, "SPEECH_KEY", None)
    monkeypatch.setattr(backend, "_gtts_audio",
                        lambda text, lang: said.append(text) or backend.Response(b"mp3", mimetype="audio/mpeg"))
    return said


def test_tts_does_not_read_markdown_or_emoji(client, spoken):
    r = client.get("/api/tts", query_string={"text": "It has a **body** 🤖\n- It can *move*"})
    assert r.status_code == 200
    assert spoken == ["It has a body. It can move"]


def test_tts_keeps_plain_and_urdu_text(client, spoken):
    client.get("/api/tts", query_string={"text": "Hello children"})
    client.get("/api/tts", query_string={"text": "شاباش! ا الف", "lang": "ur"})
    client.get("/api/tts", query_string={"text": "🌟"})          # emoji only: nothing to clean away
    assert spoken == ["Hello children", "شاباش! ا الف", "🌟"]
