"""The Azure voices the tutors speak with.

Shared by the live /api/tts route (app.py) and scripts/generate_lesson_audio.py, so
pre-generated lesson audio always uses the same voice as a live answer.
"""
import os
import re
from xml.sax.saxutils import escape as xml_escape

from languages import LANGUAGES

EN_VOICES = {"female": "en-US-JennyNeural", "male": "en-US-GuyNeural"}
TTS_VOICES = {"ur": ("ur-PK", "ur-PK-UzmaNeural"), "ar": ("ar-SA", "ar-SA-ZariyahNeural")}
TTS_MALE_VOICES = {"ur": "ur-PK-AsadNeural", "ar": "ar-SA-HamedNeural"}
# How fast the teacher speaks, compared with the voice's normal speed, and how long she waits
# between sentences. New learners need slow, clearly separated sentences.
# Both can be changed in the host settings without a code change:
#   TTS_SPEECH_RATE        "-30%" means 30% slower than normal. Allowed: -60% to 0% (never faster).
#   TTS_SENTENCE_PAUSE_MS  pause after each sentence in milliseconds. Allowed: 0 to 1500.
DEFAULT_SPEECH_RATE = "-30%"
DEFAULT_SENTENCE_PAUSE_MS = 400
_RATE = re.compile(r"^-?(\d{1,2})(\.\d)?%$")
_SENTENCE_END = re.compile(r"(?<=[.!?…۔؟])\s+")


def speech_rate():
    raw = (os.getenv("TTS_SPEECH_RATE") or "").strip()
    match = _RATE.match(raw)
    if match and (raw.startswith("-") or float(raw[:-1]) == 0) and float(raw.lstrip("-")[:-1]) <= 60:
        return raw
    return DEFAULT_SPEECH_RATE


def sentence_pause_ms():
    raw = (os.getenv("TTS_SENTENCE_PAUSE_MS") or "").strip()
    if raw.isdigit() and int(raw) <= 1500:
        return int(raw)
    return DEFAULT_SENTENCE_PAUSE_MS


def speech_body(text):
    """The text as SSML: every sentence escaped, with a short pause between sentences."""
    sentences = [part for part in _SENTENCE_END.split((text or "").strip()) if part]
    pause = sentence_pause_ms()
    joiner = f'<break time="{pause}ms"/>' if pause else " "
    return joiner.join(xml_escape(sentence) for sentence in sentences)


# The teachers who are men. "rpm" is the third (male) avatar in the classroom.
MALE_TEACHERS = {"male", "rpm"}


def gender_for(teacher="female", voice=None):
    """'female' | 'male'. `voice` is the child's own choice in the classroom's voice settings;
    without one the voice matches the teacher on screen."""
    if voice in ("female", "male"):
        return voice
    return "male" if teacher in MALE_TEACHERS else "female"


def voice_for(lang, teacher="female"):
    """(ssml language, Azure voice name) for a lesson language and teacher
    ('female' | 'male' | 'rpm'; 'male' and 'rpm' are men)."""
    male = teacher in MALE_TEACHERS
    if lang in TTS_VOICES:
        ssml_lang, voice = TTS_VOICES[lang]
        return ssml_lang, (TTS_MALE_VOICES[lang] if male else voice)
    if lang in LANGUAGES and lang != "en":
        ssml_lang, female_voice, male_voice = LANGUAGES[lang]["azure"]
        return ssml_lang, (male_voice if male else female_voice)
    return "en-US", EN_VOICES["male" if male else "female"]


def build_ssml(text, ssml_lang, voice_name):
    """SSML for one line. `text` is plain text; it is escaped here."""
    return (
        '<speak version="1.0" xmlns="http://www.w3.org/2001/10/synthesis" '
        f'xml:lang="{ssml_lang}">'
        f'<voice name="{voice_name}"><prosody rate="{speech_rate()}">{speech_body(text)}</prosody></voice></speak>'
    )
