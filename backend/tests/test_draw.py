"""Drawing board: a rough drawing becomes a clean picture from a fixed, safe list."""
import io
import json
from types import SimpleNamespace

import pytest

import draw
from conftest import auth, backend

PNG = b"\x89PNG\r\n\x1a\n" + b"0" * 200
JPEG = b"\xff\xd8\xff\xe0" + b"0" * 200


class FakeGroq:
    def __init__(self, reply):
        self.reply = reply
        self.calls = []
        self.chat = SimpleNamespace(completions=SimpleNamespace(create=self._create))

    def _create(self, **kwargs):
        self.calls.append(kwargs)
        if isinstance(self.reply, Exception):
            raise self.reply
        return SimpleNamespace(choices=[SimpleNamespace(message=SimpleNamespace(content=self.reply))])


def use_groq(monkeypatch, reply):
    fake = FakeGroq(reply if isinstance(reply, (str, Exception)) else json.dumps(reply))
    monkeypatch.setattr(backend, "groq_client", fake)
    monkeypatch.setattr(backend, "report_error", lambda message, exc=None: None)
    return fake


@pytest.fixture
def child(make_user):
    return make_user("draw.kid@test.local", "child")


def send(client, token, data=PNG, name="drawing.png"):
    return client.post("/api/draw/recognise", headers=auth(token) if token else {},
                       data={"image": (io.BytesIO(data), name)}, content_type="multipart/form-data")


def test_a_drawing_becomes_a_clean_picture(client, db, monkeypatch, child):
    fake = use_groq(monkeypatch, {"guesses": ["Cat", "dog", "lion"]})
    stored_before = {n: db[n].count_documents({}) for n in db.list_collection_names() if n != "rate_limits"}
    r = send(client, child["token"])
    assert r.status_code == 200
    assert r.get_json() == {"guesses": [{"label": "cat", "picture": "🐱"}, {"label": "dog", "picture": "🐶"},
                                        {"label": "lion", "picture": "🦁"}]}
    call = fake.calls[0]
    assert call["messages"][1]["content"][1]["image_url"]["url"].startswith("data:image/png;base64,")
    system = call["messages"][0]["content"]
    assert backend.AI_SAFETY_RULES in system and "copied EXACTLY from this list" in system and "rickshaw" in system
    # the drawing is not saved anywhere
    assert stored_before == {n: db[n].count_documents({}) for n in db.list_collection_names() if n != "rate_limits"}


def test_only_pictures_from_the_list_can_ever_be_shown(client, monkeypatch, child):
    use_groq(monkeypatch, {"guesses": ["gun", "a scary monster", "cat", "cat", 7, None, "ICE  CREAM", "dog", "sun"]})
    labels = [g["label"] for g in send(client, child["token"]).get_json()["guesses"]]
    assert labels == ["cat", "ice cream", "dog"]              # unknown words dropped, no repeats, at most three


def test_nothing_recognised_gives_an_empty_answer_not_an_error(client, monkeypatch, child):
    for reply in ({"guesses": []}, {"guesses": ["unicorn castle"]}, {"other": 1}, {"guesses": "cat"}):
        use_groq(monkeypatch, reply)
        r = send(client, child["token"])
        assert r.status_code == 200 and r.get_json() == {"guesses": []}


def test_needs_a_login_and_a_real_picture(client, monkeypatch, child):
    fake = use_groq(monkeypatch, {"guesses": ["cat"]})
    assert send(client, None).status_code == 401
    assert send(client, child["token"], b"<svg>not a picture</svg>").status_code == 400
    assert send(client, child["token"], JPEG + b"0" * (draw.MAX_IMAGE_BYTES + 10)).status_code == 413
    assert client.post("/api/draw/recognise", headers=auth(child["token"])).status_code == 400
    assert fake.calls == []


def test_when_the_vision_model_is_down(client, monkeypatch, child):
    use_groq(monkeypatch, RuntimeError("down"))
    assert send(client, child["token"]).status_code == 503
    monkeypatch.setattr(backend, "groq_client", None)
    assert send(client, child["token"], JPEG, "d.jpg").status_code == 503


def test_rate_limited_per_user(client, monkeypatch, child):
    use_groq(monkeypatch, {"guesses": ["cat"]})
    codes = [send(client, child["token"]).status_code for _ in range(17)]
    assert codes[:15] == [200] * 15 and codes[15:] == [429, 429]


def test_the_picture_list_is_clean():
    from child_safety import is_unsafe
    assert len(draw.PICTURES) >= 100
    for label, picture in draw.PICTURES.items():
        assert label == label.lower().strip() and not is_unsafe(label), label
        assert picture and not picture.isascii(), label      # a real picture, not text
    assert draw.pick_guesses(None) == [] and draw.pick_guesses({"guesses": ["CAT "]}) == [{"label": "cat", "picture": "🐱"}]


class RateLimitError(Exception):
    """Same name and status as the AI service's own "too many requests" error."""
    status_code = 429


def test_a_busy_ai_service_gets_a_friendly_try_again_message(client, monkeypatch, child):
    import io as _io
    use_groq(monkeypatch, RateLimitError("Rate limit reached for model"))
    r = send(client, child["token"])
    assert r.status_code == 429 and "try again in one minute" in r.get_json()["message"]
    page = client.post("/api/teach/page", headers=auth(child["token"]),
                       data={"image": (_io.BytesIO(PNG), "page.png")}, content_type="multipart/form-data")
    assert page.status_code == 429 and "try again in one minute" in page.get_json()["message"]
    use_groq(monkeypatch, RuntimeError("some other failure"))             # other failures keep their own message
    assert send(client, child["token"]).status_code == 503
