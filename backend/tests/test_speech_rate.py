"""The teacher speaks slowly, with a pause after each sentence, so new learners can follow."""
from types import SimpleNamespace

import pytest

import tts_voices
from conftest import backend
from tts_voices import build_ssml, sentence_pause_ms, speech_body, speech_rate


@pytest.fixture(autouse=True)
def default_settings(monkeypatch):
    monkeypatch.delenv("TTS_SPEECH_RATE", raising=False)
    monkeypatch.delenv("TTS_SENTENCE_PAUSE_MS", raising=False)


def test_default_is_slower_than_before_with_a_pause_between_sentences():
    assert speech_rate() == "-30%" and sentence_pause_ms() == 400
    ssml = build_ssml("A robot is a machine. It can help people! Do you like robots?", "en-US", "en-US-JennyNeural")
    assert '<prosody rate="-30%">' in ssml
    assert ssml.count('<break time="400ms"/>') == 2
    assert "A robot is a machine.<break" in ssml and ssml.rstrip().endswith("Do you like robots?</prosody></voice></speak>")


def test_one_sentence_and_lists_have_no_extra_breaks():
    assert speech_body("Hello children") == "Hello children"
    months = "Here they are: January, February, March!"
    assert speech_body(months) == months
    assert speech_body("") == "" and speech_body(None) == ""


def test_text_is_still_escaped_and_cannot_add_its_own_tags():
    body = speech_body('Tom & <Jerry>. <break time="9000ms"/> Hi!')
    assert "&amp;" in body and "&lt;Jerry&gt;" in body
    assert "9000ms" in body and '<break time="9000ms"/>' not in body      # the child's text stays text
    assert body.count('<break time="400ms"/>') == 1


def test_urdu_and_arabic_sentences_get_pauses_too():
    assert speech_body("شاباش! ا الف۔ ب بے") == 'شاباش!<break time="400ms"/>ا الف۔<break time="400ms"/>ب بے'
    assert speech_body("أحسنت! هل تحب القراءة؟ نعم") == 'أحسنت!<break time="400ms"/>هل تحب القراءة؟<break time="400ms"/>نعم'


def test_speed_and_pause_can_be_changed_in_the_settings(monkeypatch):
    monkeypatch.setenv("TTS_SPEECH_RATE", "-40%")
    monkeypatch.setenv("TTS_SENTENCE_PAUSE_MS", "600")
    ssml = build_ssml("One. Two.", "en-US", "en-US-JennyNeural")
    assert '<prosody rate="-40%">' in ssml and '<break time="600ms"/>' in ssml
    monkeypatch.setenv("TTS_SENTENCE_PAUSE_MS", "0")
    assert speech_body("One. Two.") == "One. Two."


@pytest.mark.parametrize("bad", ["20%", "+20%", "fast", "-90%", "-30", "", "-30%; <x>", "0.5"])
def test_bad_speed_settings_fall_back_to_the_default(monkeypatch, bad):
    monkeypatch.setenv("TTS_SPEECH_RATE", bad)
    assert speech_rate() == tts_voices.DEFAULT_SPEECH_RATE


@pytest.mark.parametrize("bad", ["-5", "abc", "99999", "1.5", "<break/>"])
def test_bad_pause_settings_fall_back_to_the_default(monkeypatch, bad):
    monkeypatch.setenv("TTS_SENTENCE_PAUSE_MS", bad)
    assert sentence_pause_ms() == tts_voices.DEFAULT_SENTENCE_PAUSE_MS


def test_zero_percent_is_allowed_as_normal_speed(monkeypatch):
    monkeypatch.setenv("TTS_SPEECH_RATE", "0%")
    assert speech_rate() == "0%"


def test_live_speech_request_uses_the_slow_voice(client, monkeypatch):
    sent = []

    def fake_post(url, headers=None, data=None, timeout=None):
        sent.append(data.decode("utf-8"))
        return SimpleNamespace(status_code=200, content=b"mp3", text="")
    monkeypatch.setattr(backend, "SPEECH_KEY", "test-key")
    monkeypatch.setattr(backend, "SPEECH_REGION", "eastus")
    monkeypatch.setattr(backend, "speechsdk", None)
    monkeypatch.setattr(backend.requests, "post", fake_post)

    r = client.get("/api/tts", query_string={"text": "A robot is a **machine**. 🤖 It helps people!"},
                   headers={"X-Real-Ip": "10.3.0.1"})
    assert r.status_code == 200 and r.data == b"mp3"
    ssml = sent[0]
    assert '<prosody rate="-30%">' in ssml and 'rate="-20' not in ssml
    assert 'A robot is a machine.<break time="400ms"/>It helps people!' in ssml
    assert "*" not in ssml and "🤖" not in ssml

    client.get("/api/tts", query_string={"text": "شاباش! ا الف", "lang": "ur"}, headers={"X-Real-Ip": "10.3.0.1"})
    assert 'xml:lang="ur-PK"' in sent[1] and "ur-PK-UzmaNeural" in sent[1] and 'rate="-30%"' in sent[1]


# ---------- fallback voice (used when the main teacher voice is unavailable) ----------

@pytest.fixture
def fallback_voice(monkeypatch):
    """Stand-in for the free Google voice, so the test needs no internet."""
    made = []

    class FakeGTTS:
        def __init__(self, text, lang, slow):
            made.append({"text": text, "lang": lang, "slow": slow})

        def write_to_fp(self, buf):
            buf.write(b"mp3")
    import gtts
    monkeypatch.setattr(gtts, "gTTS", FakeGTTS)
    return made


def test_english_fallback_voice_asks_the_page_to_play_slower(client, monkeypatch, fallback_voice):
    monkeypatch.setattr(backend, "SPEECH_KEY", None)
    r = client.get("/api/tts", query_string={"text": "Hello children"}, headers={"X-Real-Ip": "10.3.0.2"})
    assert r.status_code == 200 and r.headers["Voice-Playback-Rate"] == "0.8"
    assert fallback_voice == [{"text": "Hello children", "lang": "en", "slow": False}]


def test_urdu_fallback_voice_uses_its_own_slow_mode(client, monkeypatch, fallback_voice):
    monkeypatch.setattr(backend, "SPEECH_KEY", None)
    r = client.get("/api/tts", query_string={"text": "شاباش", "lang": "ur"}, headers={"X-Real-Ip": "10.3.0.2"})
    assert "Voice-Playback-Rate" not in r.headers and fallback_voice[0]["slow"] is True


def test_a_rejected_speech_key_falls_back_and_is_reported(client, monkeypatch, fallback_voice):
    reported = []
    monkeypatch.setattr(backend, "report_error", lambda message, exc=None: reported.append(message))
    monkeypatch.setattr(backend, "SPEECH_KEY", "wrong-key")
    monkeypatch.setattr(backend, "SPEECH_REGION", "eastus")
    monkeypatch.setattr(backend, "speechsdk", None)
    monkeypatch.setattr(backend.requests, "post",
                        lambda *a, **k: SimpleNamespace(status_code=401, content=b"", text="Access denied"))
    r = client.get("/api/tts", query_string={"text": "Hello children"}, headers={"X-Real-Ip": "10.3.0.3"})
    assert r.status_code == 200 and r.headers["Voice-Playback-Rate"] == "0.8"
    assert any("401" in message for message in reported)


# ---------- which voice each teacher speaks with ----------

def sent_voices(client, monkeypatch, queries):
    sent = []
    monkeypatch.setattr(backend, "SPEECH_KEY", "test-key")
    monkeypatch.setattr(backend, "SPEECH_REGION", "eastus")
    monkeypatch.setattr(backend, "speechsdk", None)
    monkeypatch.setattr(backend.requests, "post",
                        lambda url, headers=None, data=None, timeout=None:
                        sent.append(data.decode("utf-8")) or SimpleNamespace(status_code=200, content=b"mp3", text=""))
    for query in queries:
        assert client.get("/api/tts", query_string={"text": "Hello", **query}, headers={"X-Real-Ip": "10.3.0.9"}).status_code == 200
    return sent


def test_male_teachers_speak_with_a_male_voice(client, monkeypatch):
    sent = sent_voices(client, monkeypatch, [{"teacher": "female"}, {"teacher": "male"}, {"teacher": "rpm"}, {}])
    assert "en-US-JennyNeural" in sent[0]
    assert "en-US-GuyNeural" in sent[1] and "en-US-GuyNeural" in sent[2]
    assert "en-US-JennyNeural" in sent[3]                       # no teacher given: female, as before


def test_male_teachers_speak_urdu_and_arabic_with_a_male_voice(client, monkeypatch):
    sent = sent_voices(client, monkeypatch, [
        {"teacher": "rpm", "lang": "ur"}, {"teacher": "female", "lang": "ur"}, {"teacher": "male", "lang": "ar"}])
    assert "ur-PK-AsadNeural" in sent[0] and "ur-PK-UzmaNeural" in sent[1] and "ar-SA-HamedNeural" in sent[2]


def test_the_childs_voice_choice_wins_over_the_teacher(client, monkeypatch):
    sent = sent_voices(client, monkeypatch, [
        {"teacher": "female", "voice": "male"}, {"teacher": "rpm", "voice": "female"}, {"teacher": "male", "voice": "robot"}])
    assert "en-US-GuyNeural" in sent[0] and "en-US-JennyNeural" in sent[1]
    assert "en-US-GuyNeural" in sent[2]                         # a made-up choice is ignored


def test_voice_helpers():
    assert tts_voices.gender_for("rpm") == "male" and tts_voices.gender_for("female") == "female"
    assert tts_voices.gender_for("female", "male") == "male" and tts_voices.gender_for("unknown") == "female"
    assert tts_voices.voice_for("en", "rpm") == ("en-US", "en-US-GuyNeural")
