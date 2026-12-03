"""More languages: speech in every listed language, a safe word translator, poems in any listed language."""
import json
from types import SimpleNamespace

import pytest

import tts_voices
from conftest import auth, backend
from languages import LANGUAGES, language


class FakeGroq:
    def __init__(self, reply):
        self.reply = reply
        self.calls = []
        self.chat = SimpleNamespace(completions=SimpleNamespace(create=self._create))

    def _create(self, **kwargs):
        self.calls.append(kwargs)
        return SimpleNamespace(choices=[SimpleNamespace(message=SimpleNamespace(content=self.reply))])


def use_groq(monkeypatch, reply):
    fake = FakeGroq(reply if isinstance(reply, str) else json.dumps(reply, ensure_ascii=False))
    monkeypatch.setattr(backend, "groq_client", fake)
    monkeypatch.setattr(backend, "GROQ_MODELS", ["openai/gpt-oss-120b"])
    return fake


@pytest.fixture
def child(make_user):
    return make_user("lang.kid@test.local", "child")


@pytest.fixture
def free_voice(monkeypatch):
    """Stand-in for the free Google voice, so the test needs no internet."""
    made = []

    class FakeGTTS:
        def __init__(self, text, lang, slow):
            made.append({"text": text, "lang": lang, "slow": slow})

        def write_to_fp(self, buf):
            buf.write(b"mp3")
    import gtts
    monkeypatch.setattr(gtts, "gTTS", FakeGTTS)
    monkeypatch.setattr(backend, "SPEECH_KEY", None)
    return made


# ---------- the language table ----------

def test_every_language_has_a_free_voice_and_both_azure_voices():
    import gtts.lang
    free = gtts.lang.tts_langs()
    assert {"en", "ur", "ar", "zh", "de"} <= set(LANGUAGES)
    for code, entry in LANGUAGES.items():
        assert entry["gtts"] in free, f"{code}: the free voice has no {entry['gtts']}"
        locale, female, male = entry["azure"]
        assert female.startswith(locale) and male.startswith(locale) and female != male
        assert isinstance(entry["rtl"], bool) and entry["name"]
    assert LANGUAGES["ur"]["rtl"] and LANGUAGES["ar"]["rtl"] and not LANGUAGES["de"]["rtl"]
    assert language("de") is LANGUAGES["de"] and language("xx") is None and language(None) is None and language(["de"]) is None


def test_azure_voices_for_new_languages_keep_urdu_and_arabic_unchanged():
    assert tts_voices.voice_for("de", "female") == ("de-DE", "de-DE-KatjaNeural")
    assert tts_voices.voice_for("zh", "rpm") == ("zh-CN", "zh-CN-YunxiNeural")
    assert tts_voices.voice_for("ur", "female") == ("ur-PK", "ur-PK-UzmaNeural")
    assert tts_voices.voice_for("ar", "male") == ("ar-SA", "ar-SA-HamedNeural")
    assert tts_voices.voice_for("xx", "female") == ("en-US", "en-US-JennyNeural")


# ---------- speech ----------

def test_free_voice_speaks_each_language(client, free_voice):
    for code in ("de", "zh", "fr", "hi", "ur", "en", "xx"):
        r = client.get("/api/tts", query_string={"text": "Hallo", "lang": code}, headers={"X-Real-Ip": "10.4.0.1"})
        assert r.status_code == 200 and r.headers["Voice-Source"] == "fallback"
    assert [m["lang"] for m in free_voice] == ["de", "zh-CN", "fr", "hi", "ur", "en", "en"]
    assert [m["slow"] for m in free_voice] == [False, False, False, False, True, False, False]


def test_free_voice_is_slowed_by_the_page_except_urdu_and_arabic(client, free_voice):
    german = client.get("/api/tts", query_string={"text": "Katze", "lang": "de"}, headers={"X-Real-Ip": "10.4.0.2"})
    urdu = client.get("/api/tts", query_string={"text": "بلی", "lang": "ur"}, headers={"X-Real-Ip": "10.4.0.2"})
    assert german.headers["Voice-Playback-Rate"] == "0.8" and "Voice-Playback-Rate" not in urdu.headers


def test_azure_request_uses_the_languages_own_voice(client, monkeypatch):
    sent = []
    monkeypatch.setattr(backend, "SPEECH_KEY", "test-key")
    monkeypatch.setattr(backend, "SPEECH_REGION", "eastus")
    monkeypatch.setattr(backend, "speechsdk", None)
    monkeypatch.setattr(backend.requests, "post", lambda url, headers=None, data=None, timeout=None:
                        sent.append(data.decode("utf-8")) or SimpleNamespace(status_code=200, content=b"mp3", text=""))
    client.get("/api/tts", query_string={"text": "Katze", "lang": "de"}, headers={"X-Real-Ip": "10.4.0.3"})
    client.get("/api/tts", query_string={"text": "猫", "lang": "zh", "teacher": "male"}, headers={"X-Real-Ip": "10.4.0.3"})
    assert 'xml:lang="de-DE"' in sent[0] and "de-DE-KatjaNeural" in sent[0]
    assert 'xml:lang="zh-CN"' in sent[1] and "zh-CN-YunxiNeural" in sent[1]


# ---------- translation ----------

def translate(client, token, text, to):
    return client.post("/api/translate", json={"text": text, "to": to}, headers=auth(token) if token else {})


def test_translate_needs_a_login(client, monkeypatch):
    fake = use_groq(monkeypatch, {"translation": "Katze", "say": ""})
    assert translate(client, None, "cat", "de").status_code == 401
    assert fake.calls == []


def test_translate_a_lesson_word(client, db, monkeypatch, child):
    fake = use_groq(monkeypatch, {"translation": "**猫**", "say": "mao"})
    r = translate(client, child["token"], "cat", "zh")
    assert r.status_code == 200
    body = r.get_json()
    assert body["text"] == "猫" and body["say"] == "mao" and body["to"] == "zh" and body["rtl"] is False
    system = fake.calls[0]["messages"][0]["content"]
    assert "Chinese" in system and backend.AI_SAFETY_RULES in system
    assert fake.calls[0]["messages"][1]["content"] == "cat"


def test_translation_is_saved_so_the_next_time_is_free(client, db, monkeypatch, child):
    fake = use_groq(monkeypatch, {"translation": "Katze", "say": ""})
    first = translate(client, child["token"], "Cat", "de").get_json()
    second = translate(client, child["token"], "cat", "de").get_json()          # same word, other capitals
    assert first == second and len(fake.calls) == 1
    assert db.translations.count_documents({}) == 1
    monkeypatch.setattr(backend, "groq_client", None)                          # still answers with the AI down
    assert translate(client, child["token"], "cat", "de").get_json() == first


def test_right_to_left_languages_are_marked(client, monkeypatch, child):
    use_groq(monkeypatch, {"translation": "بلی", "say": "billi"})
    assert translate(client, child["token"], "cat", "ur").get_json()["rtl"] is True


def test_english_needs_no_ai(client, monkeypatch, child):
    fake = use_groq(monkeypatch, {"translation": "x", "say": ""})
    body = translate(client, child["token"], "cat", "en").get_json()
    assert body["text"] == "cat" and fake.calls == []


def test_bad_translate_requests_never_reach_the_ai(client, monkeypatch, child):
    from child_safety import is_unsafe
    fake = use_groq(monkeypatch, {"translation": "x", "say": ""})
    unsafe = next(w for w in ("kill", "gun", "weapon", "suicide", "sex", "drugs") if is_unsafe(w))
    assert translate(client, child["token"], "cat", "xx").status_code == 400         # unknown language
    assert translate(client, child["token"], "", "de").status_code == 400
    assert translate(client, child["token"], {"$gt": ""}, "de").status_code == 400    # not text
    assert translate(client, child["token"], unsafe, "de").status_code == 400
    assert fake.calls == []


def test_long_text_is_cut_to_a_short_phrase(client, monkeypatch, child):
    fake = use_groq(monkeypatch, {"translation": "Katze", "say": ""})
    translate(client, child["token"], "cat " * 100, "de")
    assert len(fake.calls[0]["messages"][1]["content"]) <= 80


def test_unusable_ai_answers_are_not_shown_or_saved(client, db, monkeypatch, child):
    for reply in ("not json at all", {"translation": ""}, {"translation": "x" * 500}, {"other": 1}):
        use_groq(monkeypatch, reply)
        assert translate(client, child["token"], "cat", "fr").status_code == 502
    assert db.translations.count_documents({}) == 0


def test_translate_is_rate_limited_per_user(client, monkeypatch, child):
    use_groq(monkeypatch, {"translation": "Wort", "say": ""})
    codes = [translate(client, child["token"], f"word {i}", "de").status_code for i in range(42)]
    assert codes[:40] == [200] * 40 and codes[40:] == [429, 429]


# ---------- poems ----------

def poem(client, token, **body):
    return client.post("/generate-poem", json=body, headers=auth(token))


def test_poems_are_always_written_in_english_whatever_the_page_asks(client, monkeypatch, child):
    fake = use_groq(monkeypatch, "The cat sat on the mat.")
    for value in ("english", "de", "ur", "klingon", None, 5):
        body = poem(client, child["token"], topic="cat", language=value).get_json()
        assert body["language"] == "en" and body["rtl"] is False and body["poem"] == "The cat sat on the mat."
    assert all("Write it in English" in call["messages"][0]["content"] for call in fake.calls)
    assert all(backend.AI_SAFETY_RULES in call["messages"][0]["content"] for call in fake.calls)


def test_the_english_safety_check_still_guards_generated_poems(client, monkeypatch, child):
    from child_safety import SAFE_FALLBACK
    use_groq(monkeypatch, "I hate the stupid cat.")
    assert poem(client, child["token"], topic="cat").get_json()["poem"] == SAFE_FALLBACK


# ---------- translating a whole poem ----------

POEM = "Twinkle, twinkle, little star,\nHow I wonder what you are.\nUp above the world so high,\nLike a diamond in the sky."


def translate_poem(client, token, text, to):
    return client.post("/api/translate", json={"text": text, "to": to, "kind": "poem"}, headers=auth(token))


def test_translate_a_poem_keeps_its_lines(client, db, monkeypatch, child):
    fake = use_groq(monkeypatch, {"translation": "**Funkel, funkel, kleiner Stern,**\nwas du bist, das wüsst ich gern.\n\nHoch am Himmel, hell und klar,\nwie ein Diamant, wunderbar."})
    r = translate_poem(client, child["token"], POEM, "de")
    assert r.status_code == 200
    body = r.get_json()
    assert body["text"].split("\n") == ["Funkel, funkel, kleiner Stern,", "was du bist, das wüsst ich gern.",
                                        "Hoch am Himmel, hell und klar,", "wie ein Diamant, wunderbar."]
    assert body["to"] == "de" and body["rtl"] is False
    system = fake.calls[0]["messages"][0]["content"]
    assert "children's poem" in system and "German" in system and backend.AI_SAFETY_RULES in system
    assert fake.calls[0]["messages"][1]["content"] == POEM            # the whole poem, not cut to a short phrase


def test_translated_poems_are_saved_and_kept_apart_from_words(client, db, monkeypatch, child):
    fake = use_groq(monkeypatch, {"translation": "ستارہ\nچمکتا ہے"})
    first = translate_poem(client, child["token"], POEM, "ur").get_json()
    assert first["rtl"] is True
    assert translate_poem(client, child["token"], POEM, "ur").get_json() == first and len(fake.calls) == 1
    use_groq(monkeypatch, {"translation": "Stern", "say": ""})
    assert translate(client, child["token"], "star", "ur").get_json()["text"] == "Stern"     # a word, its own entry
    assert db.translations.count_documents({}) == 2


def test_poem_translation_limits(client, monkeypatch, child):
    fake = use_groq(monkeypatch, {"translation": "x"})
    translate_poem(client, child["token"], "la " * 1000, "de")
    assert len(fake.calls[0]["messages"][1]["content"]) <= 900
    use_groq(monkeypatch, {"translation": "y" * 5000})
    assert translate_poem(client, child["token"], POEM + " again", "fr").status_code == 502
    assert client.post("/api/translate", json={"text": POEM, "to": "de", "kind": "poem"}).status_code == 401


def test_harmless_words_in_other_languages_are_not_blocked(client, monkeypatch, child):
    # "hell" is German for "bright" and "Kissen" is a pillow: the English word list must not block them.
    use_groq(monkeypatch, {"translation": "Der Stern ist hell,\nich liege auf dem Kissen."})
    r = translate_poem(client, child["token"], "The star is bright,\nI lie on my pillow.", "de")
    assert r.status_code == 200 and "hell" in r.get_json()["text"]


def test_unsafe_english_text_is_refused_before_translation(client, monkeypatch, child):
    fake = use_groq(monkeypatch, {"translation": "x"})
    assert translate_poem(client, child["token"], "I hate you, stupid star.", "de").status_code == 400
    assert fake.calls == []
