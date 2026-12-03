// Pre-generated lesson speech (see scripts/generate_lesson_audio.py).
//
// Fixed lesson lines are served as static files from /lesson-audio, with lip-sync data, so they
// play instantly and cost nothing. Anything not in the manifest (live AI answers, new lines that
// have not been generated yet) returns null and the caller uses /api/tts as before.

let manifestPromise = null;

const loadManifest = () => {
  if (!manifestPromise) {
    manifestPromise = fetch('/lesson-audio/manifest.json')
      .then((res) => (res.ok ? res.json() : null))
      .then((data) => (data && typeof data.items === 'object' ? data.items : {}))
      .catch(() => ({}));
  }
  return manifestPromise;
};

// Same value as line_key() in scripts/generate_lesson_audio.py.
export const lessonLineKey = async (lang, voice, text) => {
  const bytes = new TextEncoder().encode(`${lang}|${voice}|${text}`);
  const digest = await crypto.subtle.digest('SHA-256', bytes);
  return [...new Uint8Array(digest)].map((b) => b.toString(16).padStart(2, '0')).join('').slice(0, 24);
};

// { url, visemesUrl } when this exact line has been pre-generated, otherwise null.
export const findLessonAudio = async (text, lang = 'en', voice = 'female') => {
  try {
    if (!text || !globalThis.crypto?.subtle) return null;
    const items = await loadManifest();
    const key = await lessonLineKey(lang, voice, text);
    if (!items[key]) return null;
    const base = `/lesson-audio/${lang}/${key}`;
    return { url: `${base}.mp3`, visemesUrl: `${base}.json` };
  } catch {
    return null;
  }
};

export const loadVisemes = async (visemesUrl) => {
  try {
    const res = await fetch(visemesUrl);
    const data = res.ok ? await res.json() : [];
    return Array.isArray(data) ? data : [];
  } catch {
    return [];
  }
};

// --- Mouth movement for live answers -------------------------------------------------------
// Live /api/tts audio has no lip-sync data on Vercel, so the mouth follows the loudness of the
// voice instead. This uses the browser's own Web Audio API (no extra library). The audio is only
// decoded and measured here; playback still goes through a normal <audio> element, so a blocked
// or suspended AudioContext can never silence the teacher.
export const ENVELOPE_STEP_MS = 40;

// Float32Array of loudness (0..1) per ENVELOPE_STEP_MS of audio, or null when it can't be measured.
export const loudnessEnvelope = async (blob) => {
  const AudioCtx = globalThis.AudioContext || globalThis.webkitAudioContext;
  if (!AudioCtx || !blob) return null;
  let ctx;
  try {
    ctx = new AudioCtx();
    const audio = await ctx.decodeAudioData(await blob.arrayBuffer());
    const samples = audio.getChannelData(0);
    const step = Math.max(1, Math.floor((audio.sampleRate * ENVELOPE_STEP_MS) / 1000));
    const envelope = new Float32Array(Math.ceil(samples.length / step));
    let peak = 0;
    for (let i = 0; i < envelope.length; i++) {
      let sum = 0;
      const end = Math.min(samples.length, (i + 1) * step);
      for (let j = i * step; j < end; j++) sum += samples[j] * samples[j];
      envelope[i] = Math.sqrt(sum / (end - i * step || 1));
      if (envelope[i] > peak) peak = envelope[i];
    }
    if (peak <= 0) return null;
    for (let i = 0; i < envelope.length; i++) envelope[i] = Math.min(1, envelope[i] / peak);
    return envelope;
  } catch {
    return null;
  } finally {
    ctx?.close?.().catch(() => {});
  }
};

// How open the mouth should be (0..1) at this moment of the audio.
export const mouthOpenAt = (envelope, seconds) => {
  if (!envelope?.length) return 0;
  const value = envelope[Math.floor((seconds * 1000) / ENVELOPE_STEP_MS)] || 0;
  return value < 0.08 ? 0 : Math.min(1, value * 1.4);
};

// When the main teacher voice is unavailable the server sends a fallback voice that only has
// one, fast speed, and asks the page to play it slower with this response header.
export const applyPlaybackRate = (audio, response) => {
  const rate = Number(response?.headers?.get?.("Voice-Playback-Rate"));
  if (rate >= 0.5 && rate <= 1) {
    audio.preservesPitch = true;
    audio.defaultPlaybackRate = rate;
    audio.playbackRate = rate;
    audio.baseRate = rate;           // voiceSettings.js multiplies this by the child's speed choice
    audio.isFallbackVoice = true;    // only the fallback voice sends this header
  }
  return audio;
};
