"""scripts/generate_lesson_audio.py: keys, cost estimate, the 400,000-character stop and the manifest.

Azure is never called here: the synthesizer is a fake.
"""
import hashlib
import json
import os
import shutil
import sys

import pytest

sys.path.insert(0, os.path.abspath(os.path.join(os.path.dirname(__file__), "..", "..", "scripts")))

import generate_lesson_audio as gen  # noqa: E402
from conftest import backend  # noqa: E402
from tts_voices import TTS_MALE_VOICES, TTS_VOICES, build_ssml, voice_for  # noqa: E402

LINES = [
    {"lang": "en", "voice": "female", "text": "Eyes. We see with our eyes."},
    {"lang": "en", "voice": "male", "text": "Let's learn our ABCs!"},
    {"lang": "ur", "voice": "female", "text": "بے سے بلی"},
    {"lang": "ar", "voice": "female", "text": "بَاء"},
]


def fake_synth(calls):
    def synth(ssml):
        calls.append(ssml)
        return b"ID3-fake-mp3", [[0, 0], [120, 3]]
    return synth


def test_key_is_stable_and_matches_the_browser():
    # src/lessonAudio.js computes sha256("lang|voice|text") and keeps 24 hex characters.
    assert gen.line_key("en", "female", "Hello") == hashlib.sha256(b"en|female|Hello").hexdigest()[:24]
    assert len(gen.line_key("ur", "female", "بے سے بلی")) == 24
    assert gen.line_key("en", "female", "Hello") != gen.line_key("en", "male", "Hello")


def test_voices_are_the_backend_voices():
    assert backend.TTS_VOICES is TTS_VOICES and backend.TTS_MALE_VOICES is TTS_MALE_VOICES
    assert voice_for("en", "female") == ("en-US", "en-US-JennyNeural")
    assert voice_for("en", "male") == ("en-US", "en-US-GuyNeural")
    assert voice_for("ur", "female") == ("ur-PK", "ur-PK-UzmaNeural")
    assert voice_for("ur", "male") == ("ur-PK", "ur-PK-AsadNeural")
    assert voice_for("ar", "female") == ("ar-SA", "ar-SA-ZariyahNeural")


def test_ssml_escapes_text():
    ssml = build_ssml("Tom & <Jerry>", "en-US", "en-US-JennyNeural")
    assert "Tom &amp; &lt;Jerry&gt;" in ssml and "<Jerry>" not in ssml


def test_bad_lines_are_rejected():
    with pytest.raises(ValueError):
        gen.validate_lines([{"lang": "fr", "voice": "female", "text": "Bonjour"}])
    with pytest.raises(ValueError):
        gen.validate_lines([{"lang": "en", "voice": "female", "text": "  "}])


def test_generate_writes_files_and_manifest_then_skips(tmp_path):
    lines = gen.validate_lines(LINES)
    calls, out = [], str(tmp_path)
    made, failed = gen.generate(lines, fake_synth(calls), out_dir=out, log=lambda *_: None)
    assert (made, failed) == (4, []) and len(calls) == 4
    assert "ur-PK-UzmaNeural" in calls[2] and "en-US-GuyNeural" in calls[1]

    first = lines[0]
    mp3, visemes = gen.paths_for(first, out)
    assert open(mp3, "rb").read() == b"ID3-fake-mp3"
    assert json.load(open(visemes, encoding="utf-8")) == [[0, 0], [120, 3]]

    manifest = gen.write_manifest(lines, out)
    assert manifest["count"] == 4 and manifest["items"][first["key"]] == {"lang": "en", "voice": "female"}
    assert json.load(open(os.path.join(out, "manifest.json"), encoding="utf-8"))["count"] == 4

    # A second run sends nothing to Azure.
    todo, chars = gen.estimate(lines, out)
    assert todo == [] and chars == 0
    assert gen.generate(lines, fake_synth(calls), out_dir=out, log=lambda *_: None) == (0, [])
    assert len(calls) == 4


def test_stops_above_the_character_limit(tmp_path):
    lines = gen.validate_lines(LINES)
    calls = []
    with pytest.raises(SystemExit):
        gen.generate(lines, fake_synth(calls), out_dir=str(tmp_path), max_chars=100, log=lambda *_: None)
    assert calls == [] and not os.listdir(tmp_path)
    assert gen.MAX_CHARS == 400_000


def test_failed_line_is_not_listed(tmp_path):
    lines = gen.validate_lines(LINES)

    def flaky(ssml):
        if "ar-SA" in ssml:
            raise RuntimeError("Azure said no")
        return b"mp3", []

    made, failed = gen.generate(lines, flaky, out_dir=str(tmp_path), log=lambda *_: None)
    assert made == 3 and [f["lang"] for f in failed] == ["ar"]
    manifest = gen.write_manifest(lines, str(tmp_path))
    assert manifest["count"] == 3 and failed[0]["key"] not in manifest["items"]


@pytest.mark.skipif(shutil.which("node") is None, reason="Node.js is needed to read the lesson data")
def test_real_lesson_lines_fit_the_limit():
    lines = gen.load_lines()
    assert len(lines) > 300
    assert {line["lang"] for line in lines} == {"en", "ur", "ar"}
    assert len({line["key"] for line in lines}) == len(lines)
    _todo, chars = gen.estimate(lines, out_dir=os.path.join(gen.ROOT, "does-not-exist"))
    assert 0 < chars < gen.MAX_CHARS
