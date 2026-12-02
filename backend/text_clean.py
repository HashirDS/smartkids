"""Plain text for young children: no markdown on the board, no symbols read aloud by the voice."""
import re

_CODE_FENCE = re.compile(r"```[a-zA-Z]*")
_HEADING = re.compile(r"^[ \t]*#{1,6}[ \t]*", re.MULTILINE)
_BULLET = re.compile(r"^[ \t]*(?:[-*+•–—]|>)[ \t]+", re.MULTILINE)
_HORIZONTAL_RULE = re.compile(r"^[ \t]*(?:[-*_][ \t]*){3,}$", re.MULTILINE)
_LINK = re.compile(r"\[([^\]]+)\]\([^)]*\)")
# Underscores only count as markdown when they wrap a word (_word_ or __word__), so snake_case stays.
_UNDERSCORE_EMPHASIS = re.compile(r"(?<![A-Za-z0-9])_{1,2}([^_\n]+?)_{1,2}(?![A-Za-z0-9])")
_SPACES = re.compile(r"[ \t]{2,}")
_BLANK_LINES = re.compile(r"\n{3,}")
_PAUSE_MARKS = ".!?…:;,۔؟،"
_SENTENCE_END = re.compile(r"(?<=[.!?…۔؟])\s+")

# Emoji and pictographs: fine on the board, but a voice may read them as words ("star emoji").
_EMOJI = re.compile(
    "["
    "\U0001F000-\U0001FAFF"   # emoji, pictographs, flags
    "\U00002600-\U000027BF"   # misc symbols, dingbats
    "\U00002B00-\U00002BFF"   # stars, arrows
    "\U00002190-\U000021FF"   # arrows
    "\U0000FE00-\U0000FE0F"   # variation selectors
    "\U0000200D"              # zero-width joiner
    "\U000020E3"              # keycap
    "]+"
)


def strip_markdown(text):
    """Remove markdown marks (**bold**, _italic_, # headings, - bullets, `code`) and keep the words."""
    if not text:
        return ""
    text = text.replace("\r\n", "\n")
    text = _CODE_FENCE.sub("", text)
    text = _HORIZONTAL_RULE.sub("", text)
    text = _LINK.sub(r"\1", text)
    text = _HEADING.sub("", text)
    text = _BULLET.sub("", text)
    text = _UNDERSCORE_EMPHASIS.sub(r"\1", text)
    text = text.replace("*", "").replace("`", "").replace("#", "")
    text = _SPACES.sub(" ", text)
    text = "\n".join(line.strip() for line in text.split("\n"))
    return _BLANK_LINES.sub("\n\n", text).strip()


def limit_words(text, max_words):
    """Keep whole sentences until `max_words` is reached. The first sentence is always kept,
    so a list the child asked for (months, ABC) is never cut in the middle."""
    sentences = [s for s in _SENTENCE_END.split(" ".join(text.split())) if s]
    kept, count = [], 0
    for sentence in sentences:
        words = len(sentence.split())
        if kept and count + words > max_words:
            break
        kept.append(sentence)
        count += words
    return " ".join(kept)


def speech_text(text):
    """Text for the voice: no markdown and no emoji, so nothing like "asterisk" is read aloud."""
    lines = [" ".join(line.split()) for line in _EMOJI.sub(" ", strip_markdown(text)).splitlines()]
    lines = [line for line in lines if line]
    # A list item or heading with no full stop still needs a pause before the next line.
    spoken = [line if line[-1] in _PAUSE_MARKS else line + "." for line in lines[:-1]] + lines[-1:]
    return " ".join(spoken)
