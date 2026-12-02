"""Pre-generate speech (MP3) and lip-sync data (viseme JSON) for every fixed lesson line.

Why: on Vercel the Azure Speech SDK is not installed, so /api/tts returns audio without visemes
and every tap on a lesson card costs a live Azure call. Fixed lines are generated once here and
served as static files; only live AI answers still call /api/tts.

Run it on your own computer (never on Vercel):

    pip install azure-cognitiveservices-speech python-dotenv
    python scripts/generate_lesson_audio.py --dry-run     # count lines and characters only
    python scripts/generate_lesson_audio.py               # generate what is missing

It needs SPEECH_KEY and SPEECH_REGION in .env (or backend/.env) and Node.js (to read the lesson
lines from src/data/lessonLines.js). Output:

    public/lesson-audio/<lang>/<key>.mp3
    public/lesson-audio/<lang>/<key>.json     [[offset_ms, azure_viseme_id], ...]
    public/lesson-audio/manifest.json

Files that already exist are skipped, so it is cheap to run again after editing a lesson.
Commit the public/lesson-audio folder afterwards.
"""
import argparse
import hashlib
import json
import os
import subprocess
import sys
from datetime import datetime, timezone

ROOT = os.path.abspath(os.path.join(os.path.dirname(__file__), ".."))
sys.path.insert(0, os.path.join(ROOT, "backend"))

from tts_voices import build_ssml, voice_for  # noqa: E402

OUT_DIR = os.path.join(ROOT, "public", "lesson-audio")
MAX_CHARS = 400_000  # safety stop: never send more than this to Azure in one run
LANGS = {"en", "ur", "ar"}
VOICES = {"female", "male"}


def line_key(lang, voice, text):
    """File name for a line. src/lessonAudio.js computes the same value in the browser."""
    return hashlib.sha256(f"{lang}|{voice}|{text}".encode("utf-8")).hexdigest()[:24]


def load_lines():
    """Every fixed lesson line, straight from the frontend data files."""
    result = subprocess.run(
        ["node", os.path.join(ROOT, "scripts", "export_lesson_lines.mjs")],
        capture_output=True, check=True, cwd=ROOT,
    )
    return validate_lines(json.loads(result.stdout.decode("utf-8")))


def validate_lines(lines):
    clean = []
    for line in lines:
        lang, voice, text = line.get("lang"), line.get("voice"), line.get("text")
        if lang not in LANGS or voice not in VOICES or not isinstance(text, str) or not text.strip():
            raise ValueError(f"Bad lesson line: {line!r}")
        clean.append({"lang": lang, "voice": voice, "text": text, "key": line_key(lang, voice, text)})
    return clean


def paths_for(line, out_dir=OUT_DIR):
    base = os.path.join(out_dir, line["lang"], line["key"])
    return base + ".mp3", base + ".json"


def is_done(line, out_dir=OUT_DIR):
    mp3, visemes = paths_for(line, out_dir)
    return os.path.isfile(mp3) and os.path.getsize(mp3) > 0 and os.path.isfile(visemes)


def billable_chars(line):
    """Azure bills the characters sent, including the SSML tags around the text."""
    return len(build_ssml(line["text"], *voice_for(line["lang"], line["voice"])))


def estimate(lines, out_dir=OUT_DIR):
    todo = [line for line in lines if not is_done(line, out_dir)]
    return todo, sum(billable_chars(line) for line in todo)


def azure_synthesizer():
    """Returns synth(ssml) -> (mp3 bytes, visemes), using the Azure Speech SDK."""
    try:
        from dotenv import load_dotenv
        load_dotenv(os.path.join(ROOT, "backend", ".env"))
        load_dotenv(os.path.join(ROOT, ".env"))
    except ImportError:
        pass
    key, region = os.getenv("SPEECH_KEY"), os.getenv("SPEECH_REGION")
    if not key or not region:
        sys.exit("SPEECH_KEY and SPEECH_REGION must be set in .env (they are never printed or saved).")
    try:
        import azure.cognitiveservices.speech as speechsdk
    except ImportError:
        sys.exit("The Azure Speech SDK is missing. Run: pip install azure-cognitiveservices-speech")

    config = speechsdk.SpeechConfig(subscription=key, region=region)
    config.set_speech_synthesis_output_format(speechsdk.SpeechSynthesisOutputFormat.Audio16Khz32KBitRateMonoMp3)

    def synth(ssml):
        synthesizer = speechsdk.SpeechSynthesizer(speech_config=config, audio_config=None)
        visemes = []
        synthesizer.viseme_received.connect(lambda evt: visemes.append([round(evt.audio_offset / 10000), evt.viseme_id]))
        result = synthesizer.speak_ssml_async(ssml).get()
        if result.reason != speechsdk.ResultReason.SynthesizingAudioCompleted:
            details = getattr(result, "cancellation_details", None)
            raise RuntimeError(f"Azure did not finish: {result.reason} {getattr(details, 'error_details', '')}")
        return result.audio_data, visemes

    return synth


def generate(lines, synth, out_dir=OUT_DIR, max_chars=MAX_CHARS, log=print):
    """Generate the missing files. Returns (made, failed). Stops before sending more than max_chars."""
    todo, chars = estimate(lines, out_dir)
    log(f"{len(lines)} lesson lines, {len(lines) - len(todo)} already generated, "
        f"{len(todo)} to do = {chars:,} characters (limit {max_chars:,}).")
    if chars > max_chars:
        raise SystemExit(f"Stopped: {chars:,} characters is above the {max_chars:,} limit. Nothing was sent to Azure.")
    made, failed = 0, []
    for i, line in enumerate(todo, 1):
        mp3_path, viseme_path = paths_for(line, out_dir)
        os.makedirs(os.path.dirname(mp3_path), exist_ok=True)
        try:
            audio, visemes = synth(build_ssml(line["text"], *voice_for(line["lang"], line["voice"])))
            if not audio:
                raise RuntimeError("empty audio")
            with open(mp3_path, "wb") as f:
                f.write(audio)
            with open(viseme_path, "w", encoding="utf-8") as f:
                json.dump(visemes, f, separators=(",", ":"))
            made += 1
            log(f"  [{i}/{len(todo)}] {line['lang']}/{line['key']}  ({len(visemes)} visemes)")
        except Exception as e:  # keep going: one bad line must not lose the rest
            failed.append(line)
            for path in (mp3_path, viseme_path):
                if os.path.exists(path):
                    os.remove(path)
            log(f"  [{i}/{len(todo)}] FAILED {line['lang']}/{line['key']}: {type(e).__name__}: {e}")
    return made, failed


def write_manifest(lines, out_dir=OUT_DIR):
    """List what is ready. The website only uses files named here."""
    items = {}
    for line in lines:
        if is_done(line, out_dir):
            items[line["key"]] = {"lang": line["lang"], "voice": line["voice"]}
    manifest = {
        "version": 1,
        "generated_at": datetime.now(timezone.utc).strftime("%Y-%m-%dT%H:%M:%SZ"),
        "count": len(items),
        "items": items,
    }
    os.makedirs(out_dir, exist_ok=True)
    with open(os.path.join(out_dir, "manifest.json"), "w", encoding="utf-8") as f:
        json.dump(manifest, f, separators=(",", ":"), sort_keys=True)
    return manifest


def main(argv=None):
    parser = argparse.ArgumentParser(description=__doc__.split("\n")[0])
    parser.add_argument("--dry-run", action="store_true", help="only count lines and characters; nothing is sent to Azure")
    parser.add_argument("--max-chars", type=int, default=MAX_CHARS, help=f"stop above this many characters (never more than {MAX_CHARS:,})")
    args = parser.parse_args(argv)
    max_chars = min(args.max_chars, MAX_CHARS)

    lines = load_lines()
    if args.dry_run:
        todo, chars = estimate(lines)
        print(f"{len(lines)} lesson lines, {len(todo)} still to generate = {chars:,} characters (limit {max_chars:,}).")
        print("Dry run: nothing was sent to Azure." + (" This is ABOVE the limit." if chars > max_chars else ""))
        return 1 if chars > max_chars else 0

    todo, chars = estimate(lines)
    if chars > max_chars:
        sys.exit(f"Stopped: {chars:,} characters is above the {max_chars:,} limit. Nothing was sent to Azure.")
    made, failed = generate(lines, azure_synthesizer(), max_chars=max_chars) if todo else (0, [])
    manifest = write_manifest(lines)
    print(f"Done: {made} new files, {len(failed)} failed, {manifest['count']} lines ready in public/lesson-audio.")
    return 1 if failed else 0


if __name__ == "__main__":
    sys.exit(main())
