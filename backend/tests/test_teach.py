"""The textbook page becomes a teacher: SLO link (/api/teach/slo/<id>) and page photo (/api/teach/page)."""
import io
import json
from types import SimpleNamespace

import pytest
import requests

import teach
from conftest import auth, backend

SLO = "AIR-05-AI-01"
AIR360_REPLY = {
    "slo": SLO, "grade": 5, "chapter": 1, "chapterTitle": "Smart Helpers Around Us",
    "title": "What is Artificial Intelligence?",
    "summary": "Smart helpers appear in phones that suggest spellings and apps that recommend videos. "
               "Students list three examples from daily life.",
}
GOOD_LESSON = {
    "explanation": "A smart helper is a **machine** that learns from examples. 🤖 Your phone uses one to guess the next word!",
    "questions": [
        {"question": "What does a smart helper learn from?", "options": ["Examples", "Rain", "Shoes"], "answer": "Examples"},
        {"question": "Which one is a smart helper?", "options": ["A spoon", "A phone keyboard", "A chair"], "answer": "a phone keyboard"},
    ],
}
JPEG = b"\xff\xd8\xff\xe0" + b"0" * 200
PNG = b"\x89PNG\r\n\x1a\n" + b"0" * 200


class FakeGroq:
    """Stands in for the Groq client: returns `reply` (text) for every call and records the calls."""

    def __init__(self, reply):
        self.reply = reply
        self.calls = []
        self.chat = SimpleNamespace(completions=SimpleNamespace(create=self._create))

    def _create(self, **kwargs):
        self.calls.append(kwargs)
        if isinstance(self.reply, Exception):
            raise self.reply
        return SimpleNamespace(choices=[SimpleNamespace(message=SimpleNamespace(content=self.reply))])


@pytest.fixture(autouse=True)
def fresh(monkeypatch):
    teach._slo_cache.clear()
    monkeypatch.setattr(backend, "GROQ_MODELS", ["openai/gpt-oss-120b"])
    monkeypatch.setattr(backend, "report_error", lambda message, exc=None: None)


@pytest.fixture
def air360(monkeypatch):
    """The AI & Robotics 360 site, faked: knows one SLO."""
    calls = []

    def fake_get(url, timeout=None, headers=None):
        calls.append(url)
        found = url.endswith("/" + SLO)
        return SimpleNamespace(status_code=200 if found else 404, json=lambda: AIR360_REPLY if found else {"error": "no"},
                               raise_for_status=lambda: None)
    monkeypatch.setattr(teach.requests, "get", fake_get)
    return calls


def use_groq(monkeypatch, reply):
    fake = FakeGroq(reply if isinstance(reply, (str, Exception)) else json.dumps(reply))
    monkeypatch.setattr(backend, "groq_client", fake)
    return fake


def has_markdown(text):
    return any(mark in text for mark in ("**", "*", "`", "#"))


# ---------- SLO link ----------

def test_slo_link_returns_a_short_clean_lesson(client, monkeypatch, air360):
    fake = use_groq(monkeypatch, GOOD_LESSON)
    r = client.get(f"/api/teach/slo/{SLO.lower()}", headers={"X-Real-Ip": "10.2.0.1"})
    assert r.status_code == 200
    body = r.get_json()
    assert body["slo"] == SLO and body["grade"] == 5 and body["source"] == "groq"
    assert body["title"] == "What is Artificial Intelligence?"
    assert not has_markdown(body["explanation"]) and "machine" in body["explanation"]
    assert len(body["explanation"].split()) <= teach.EXPLANATION_MAX_WORDS
    assert len(body["questions"]) == 2
    for q in body["questions"]:
        assert q["answer"] in q["options"]
    assert body["questions"][1]["answer"] == "A phone keyboard"          # matched to the option's own spelling
    system = fake.calls[0]["messages"][0]["content"]
    assert backend.AI_SAFETY_RULES in system and "Grade 5" in system
    assert air360 == ["https://airobotics360.com/api/curriculum/qr/" + SLO]


def test_slo_lesson_is_saved_so_a_second_scan_costs_nothing(client, db, monkeypatch, air360):
    fake = use_groq(monkeypatch, GOOD_LESSON)
    first = client.get(f"/api/teach/slo/{SLO}", headers={"X-Real-Ip": "10.2.0.2"}).get_json()
    teach._slo_cache.clear()                                  # a new server process has no memory
    second = client.get(f"/api/teach/slo/{SLO}", headers={"X-Real-Ip": "10.2.0.2"}).get_json()
    assert first == second and len(fake.calls) == 1 and len(air360) == 1
    assert db.teach_lessons.count_documents({}) == 1

    # the saved lesson still answers when the AI and the books site are both down
    monkeypatch.setattr(backend, "groq_client", None)
    monkeypatch.setattr(teach.requests, "get", lambda *a, **k: (_ for _ in ()).throw(requests.ConnectionError("down")))
    assert client.get(f"/api/teach/slo/{SLO}", headers={"X-Real-Ip": "10.2.0.2"}).get_json() == first


def test_old_saved_lessons_are_prepared_again(client, db, monkeypatch, air360):
    from datetime import datetime, timedelta
    fake = use_groq(monkeypatch, GOOD_LESSON)
    client.get(f"/api/teach/slo/{SLO}", headers={"X-Real-Ip": "10.2.0.8"})
    db.teach_lessons.update_one({"_id": SLO}, {"$set": {"saved_at": datetime.utcnow() - timedelta(days=teach.LESSON_KEEP_DAYS + 1)}})
    client.get(f"/api/teach/slo/{SLO}", headers={"X-Real-Ip": "10.2.0.8"})
    assert len(fake.calls) == 2


def test_the_book_summary_fallback_is_not_saved(client, db, monkeypatch, air360):
    monkeypatch.setattr(backend, "groq_client", None)
    client.get(f"/api/teach/slo/{SLO}", headers={"X-Real-Ip": "10.2.0.9"})
    assert db.teach_lessons.count_documents({}) == 0


def test_slo_without_ai_reads_the_books_own_summary(client, monkeypatch, air360):
    monkeypatch.setattr(backend, "groq_client", None)
    body = client.get(f"/api/teach/slo/{SLO}", headers={"X-Real-Ip": "10.2.0.3"}).get_json()
    assert body["source"] == "book_summary" and body["questions"] == []
    assert body["explanation"].startswith("Smart helpers appear in phones")


def test_bad_or_unknown_slo_codes(client, monkeypatch, air360):
    use_groq(monkeypatch, GOOD_LESSON)
    for bad in ("hello", "AIR-5-AI-1", "AIR-05-AI-01;DROP", "A" * 80):
        assert client.get(f"/api/teach/slo/{bad}", headers={"X-Real-Ip": "10.2.0.4"}).status_code == 400
    assert air360 == []                                           # never sent to the other site
    assert client.get("/api/teach/slo/AIR-09-ZZ-99", headers={"X-Real-Ip": "10.2.0.4"}).status_code == 404


def test_slo_site_unreachable_gives_a_friendly_error(client, monkeypatch):
    def down(url, timeout=None, headers=None):
        raise requests.ConnectionError("down")
    monkeypatch.setattr(teach.requests, "get", down)
    r = client.get(f"/api/teach/slo/{SLO}", headers={"X-Real-Ip": "10.2.0.5"})
    assert r.status_code == 502 and "try again" in r.get_json()["message"].lower()


def test_slo_link_is_rate_limited_per_visitor(client, monkeypatch, air360):
    use_groq(monkeypatch, GOOD_LESSON)
    codes = [client.get(f"/api/teach/slo/{SLO}", headers={"X-Real-Ip": "10.2.0.6"}).status_code for _ in range(22)]
    assert codes[:20] == [200] * 20 and codes[20:] == [429, 429]


def test_unsafe_model_output_never_reaches_the_child(client, monkeypatch, air360):
    from child_safety import is_unsafe
    word = next(w for w in ("kill", "gun", "weapon", "suicide", "sex", "drugs") if is_unsafe(w))
    use_groq(monkeypatch, {"explanation": f"This lesson is about a {word} and more things to say here.", "questions": []})
    body = client.get(f"/api/teach/slo/{SLO}", headers={"X-Real-Ip": "10.2.0.7"}).get_json()
    assert body["source"] == "book_summary" and word not in body["explanation"]
    # an unsafe question is dropped, the rest of the lesson stays
    lesson = teach.clean_lesson({**GOOD_LESSON, "questions": [
        {"question": f"What is a {word}?", "options": ["A", "B", "C"], "answer": "A"}, GOOD_LESSON["questions"][0]]})
    assert [q["question"] for q in lesson["questions"]] == ["What does a smart helper learn from?"]


def test_clean_lesson_drops_broken_questions():
    lesson = teach.clean_lesson({"explanation": "Plants need water and light to grow well.", "questions": [
        {"question": "Q1?", "options": ["A", "B", "C"], "answer": "Z"},            # answer not an option
        {"question": "Q2?", "options": ["only one"], "answer": "only one"},        # too few options
        "not a question",
        {"question": "Q3?", "options": ["Water", "Sand", "Stones"], "answer": "Water"},
    ]})
    assert lesson["questions"] == [{"question": "Q3?", "options": ["Water", "Sand", "Stones"], "answer": "Water"}]
    assert teach.clean_lesson({"explanation": ""}) is None and teach.clean_lesson("text") is None


# ---------- page photo ----------

@pytest.fixture
def child(make_user):
    return make_user("scan.kid@test.local", "child")


def upload(client, token, data=JPEG, name="page.jpg"):
    return client.post("/api/teach/page", headers=auth(token) if token else {},
                       data={"image": (io.BytesIO(data), name)}, content_type="multipart/form-data")


def test_page_photo_needs_a_login(client, monkeypatch):
    fake = use_groq(monkeypatch, {"is_textbook_page": True, "safe_for_children": True, **GOOD_LESSON})
    assert upload(client, None).status_code == 401
    assert fake.calls == []


def test_page_photo_teaches_the_page_and_is_not_stored(client, db, monkeypatch, child):
    fake = use_groq(monkeypatch, {"is_textbook_page": True, "safe_for_children": True, "topic": "Smart helpers", **GOOD_LESSON})
    def stored():       # everything except the rate-limit counters
        return {name: db[name].count_documents({}) for name in db.list_collection_names() if name != "rate_limits"}
    before = stored()
    r = upload(client, child["token"], PNG, "page.png")
    assert r.status_code == 200
    body = r.get_json()
    assert body["title"] == "Smart helpers" and len(body["questions"]) == 2
    assert not has_markdown(body["explanation"])
    call = fake.calls[0]
    assert call["model"] == teach.GROQ_VISION_MODELS[0]
    image_part = call["messages"][1]["content"][1]
    assert image_part["image_url"]["url"].startswith("data:image/png;base64,")
    assert backend.AI_SAFETY_RULES in call["messages"][0]["content"]
    # nothing new was written to any collection (sessions and users already existed)
    assert before == stored()


def test_non_textbook_or_unsafe_photos_are_refused(client, monkeypatch, child):
    for verdict in ({"is_textbook_page": False, "safe_for_children": True},
                    {"is_textbook_page": True, "safe_for_children": False},
                    {"is_textbook_page": "yes", "safe_for_children": True}):
        use_groq(monkeypatch, {**verdict, **GOOD_LESSON})
        r = upload(client, child["token"])
        assert r.status_code == 422 and "explanation" not in r.get_json()


def test_wrong_files_are_refused_before_any_ai_call(client, monkeypatch, child):
    fake = use_groq(monkeypatch, {"is_textbook_page": True, "safe_for_children": True, **GOOD_LESSON})
    assert upload(client, child["token"], b"<html>not a photo</html>", "page.jpg").status_code == 400
    assert upload(client, child["token"], b"%PDF-1.4 fake", "page.pdf").status_code == 400
    assert upload(client, child["token"], JPEG + b"0" * (teach.MAX_IMAGE_BYTES + 10)).status_code == 413
    assert client.post("/api/teach/page", headers=auth(child["token"])).status_code == 400
    assert fake.calls == []


def test_page_photo_when_the_vision_model_is_down(client, monkeypatch, child):
    use_groq(monkeypatch, RuntimeError("model down"))
    assert upload(client, child["token"]).status_code == 503
    monkeypatch.setattr(backend, "groq_client", None)
    assert upload(client, child["token"]).status_code == 503


def test_page_photo_is_rate_limited_per_user(client, monkeypatch, child):
    use_groq(monkeypatch, {"is_textbook_page": True, "safe_for_children": True, **GOOD_LESSON})
    codes = [upload(client, child["token"]).status_code for _ in range(8)]
    assert codes[:6] == [200] * 6 and codes[6:] == [429, 429]
