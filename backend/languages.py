"""The languages a child can hear a word or a poem in.

One table for the whole server: the speech route, the translation route and the poem route all
read it, so a language is either supported everywhere or nowhere.

  name    English name, used when asking the AI to write or translate
  gtts    code of the free voice (gTTS) for this language
  azure   (locale, female voice, male voice) for Azure, used only when a working SPEECH_KEY is set.
          The names are from Microsoft's language-support page; if one is wrong Azure refuses it
          and the free voice answers instead.
  rtl     written right to left

Not here because no free voice exists for them: Persian, Pashto, Sindhi, Balochi, Kashmiri.
"""

LANGUAGES = {
    "en": {"name": "English", "gtts": "en", "azure": ("en-US", "en-US-JennyNeural", "en-US-GuyNeural"), "rtl": False},
    "ur": {"name": "Urdu", "gtts": "ur", "azure": ("ur-PK", "ur-PK-UzmaNeural", "ur-PK-AsadNeural"), "rtl": True},
    "ar": {"name": "Arabic", "gtts": "ar", "azure": ("ar-SA", "ar-SA-ZariyahNeural", "ar-SA-HamedNeural"), "rtl": True},
    "zh": {"name": "Chinese (Mandarin, simplified characters)", "gtts": "zh-CN",
           "azure": ("zh-CN", "zh-CN-XiaoxiaoNeural", "zh-CN-YunxiNeural"), "rtl": False},
    "de": {"name": "German", "gtts": "de", "azure": ("de-DE", "de-DE-KatjaNeural", "de-DE-ConradNeural"), "rtl": False},
    "fr": {"name": "French", "gtts": "fr", "azure": ("fr-FR", "fr-FR-DeniseNeural", "fr-FR-HenriNeural"), "rtl": False},
    "es": {"name": "Spanish", "gtts": "es", "azure": ("es-ES", "es-ES-ElviraNeural", "es-ES-AlvaroNeural"), "rtl": False},
    "tr": {"name": "Turkish", "gtts": "tr", "azure": ("tr-TR", "tr-TR-EmelNeural", "tr-TR-AhmetNeural"), "rtl": False},
    "hi": {"name": "Hindi", "gtts": "hi", "azure": ("hi-IN", "hi-IN-SwaraNeural", "hi-IN-MadhurNeural"), "rtl": False},
    "bn": {"name": "Bangla", "gtts": "bn", "azure": ("bn-BD", "bn-BD-NabanitaNeural", "bn-BD-PradeepNeural"), "rtl": False},
    "pa": {"name": "Punjabi (Gurmukhi script)", "gtts": "pa", "azure": ("pa-IN", "pa-IN-VaaniNeural", "pa-IN-OjasNeural"), "rtl": False},
    "id": {"name": "Indonesian", "gtts": "id", "azure": ("id-ID", "id-ID-GadisNeural", "id-ID-ArdiNeural"), "rtl": False},
    "ms": {"name": "Malay", "gtts": "ms", "azure": ("ms-MY", "ms-MY-YasminNeural", "ms-MY-OsmanNeural"), "rtl": False},
    "ru": {"name": "Russian", "gtts": "ru", "azure": ("ru-RU", "ru-RU-SvetlanaNeural", "ru-RU-DmitryNeural"), "rtl": False},
    "ja": {"name": "Japanese", "gtts": "ja", "azure": ("ja-JP", "ja-JP-NanamiNeural", "ja-JP-KeitaNeural"), "rtl": False},
    "ko": {"name": "Korean", "gtts": "ko", "azure": ("ko-KR", "ko-KR-SunHiNeural", "ko-KR-InJoonNeural"), "rtl": False},
    "it": {"name": "Italian", "gtts": "it", "azure": ("it-IT", "it-IT-ElsaNeural", "it-IT-DiegoNeural"), "rtl": False},
    "pt": {"name": "Portuguese", "gtts": "pt", "azure": ("pt-BR", "pt-BR-FranciscaNeural", "pt-BR-AntonioNeural"), "rtl": False},
}


def language(code):
    """The table entry for a language code, or None. Codes are short lower-case strings like 'de'."""
    return LANGUAGES.get(code) if isinstance(code, str) else None
