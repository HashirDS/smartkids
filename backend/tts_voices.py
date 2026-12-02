"""The Azure voices the tutors speak with.

Shared by the live /api/tts route (app.py) and scripts/generate_lesson_audio.py, so
pre-generated lesson audio always uses the same voice as a live answer.
"""
from xml.sax.saxutils import escape as xml_escape

EN_VOICES = {"female": "en-US-JennyNeural", "male": "en-US-GuyNeural"}
TTS_VOICES = {"ur": ("ur-PK", "ur-PK-UzmaNeural"), "ar": ("ar-SA", "ar-SA-ZariyahNeural")}
TTS_MALE_VOICES = {"ur": "ur-PK-AsadNeural", "ar": "ar-SA-HamedNeural"}
SPEECH_RATE = "-20.0%"  # a little slower, for young children


def voice_for(lang, teacher="female"):
    """(ssml language, Azure voice name) for a lesson language and teacher ('female' | 'male')."""
    male = teacher == "male"
    if lang in TTS_VOICES:
        ssml_lang, voice = TTS_VOICES[lang]
        return ssml_lang, (TTS_MALE_VOICES[lang] if male else voice)
    return "en-US", EN_VOICES["male" if male else "female"]


def build_ssml(text, ssml_lang, voice_name):
    """SSML for one line. `text` is plain text; it is escaped here."""
    return (
        '<speak version="1.0" xmlns="http://www.w3.org/2001/10/synthesis" '
        f'xml:lang="{ssml_lang}">'
        f'<voice name="{voice_name}"><prosody rate="{SPEECH_RATE}">{xml_escape(text)}</prosody></voice></speak>'
    )
