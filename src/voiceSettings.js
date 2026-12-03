// The child's own choices for the tutor's voice in the 3D classroom: speed, volume, mute and
// female / male voice. They are remembered on this device only (browser storage), never sent
// to the server as personal data.

const STORAGE_KEY = 'ai_tutor_voice_settings';

// Multiplies the speed the audio would normally play at.
export const SPEEDS = { slow: 0.85, normal: 1, fast: 1.15 };
export const VOICE_CHOICES = ['auto', 'female', 'male'];
export const DEFAULT_VOICE_SETTINGS = { speed: 'normal', volume: 1, muted: false, voice: 'auto' };

const clean = (raw) => {
  const s = raw && typeof raw === 'object' ? raw : {};
  const volume = Number(s.volume);
  return {
    speed: s.speed in SPEEDS ? s.speed : DEFAULT_VOICE_SETTINGS.speed,
    volume: volume >= 0 && volume <= 1 ? volume : DEFAULT_VOICE_SETTINGS.volume,
    muted: s.muted === true,
    voice: VOICE_CHOICES.includes(s.voice) ? s.voice : DEFAULT_VOICE_SETTINGS.voice,
  };
};

export const loadVoiceSettings = () => {
  try {
    return clean(JSON.parse(localStorage.getItem(STORAGE_KEY) || '{}'));
  } catch {
    return { ...DEFAULT_VOICE_SETTINGS };
  }
};

export const saveVoiceSettings = (settings) => {
  const next = clean(settings);
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(next));
  } catch {
    // Storage unavailable: the choice still applies until the page is closed.
  }
  return next;
};

// 'female' | 'male': the voice a teacher speaks with. "Auto" matches the teacher on screen
// (the "male" and "rpm" teachers are men). Must agree with voice_for() in backend/tts_voices.py.
export const voiceGender = (teacher, settings) => {
  if (settings?.voice === 'female' || settings?.voice === 'male') return settings.voice;
  return teacher === 'female' ? 'female' : 'male';
};

// Applies the choices to one audio element. `audio.baseRate` is the speed the server asked for
// (see applyPlaybackRate in lessonAudio.js); the child's speed choice multiplies it.
export const applyVoiceSettings = (audio, settings) => {
  if (!audio) return audio;
  const s = clean(settings);
  const base = audio.baseRate >= 0.5 && audio.baseRate <= 1 ? audio.baseRate : 1;
  const rate = Math.min(1.5, Math.max(0.5, base * SPEEDS[s.speed]));
  // The fallback voice has no male version. Letting the pitch drop with the slower playback
  // makes it deeper for the male teachers; it is not a real male voice.
  audio.preservesPitch = !(audio.isFallbackVoice && audio.voiceGender === 'male');
  audio.defaultPlaybackRate = rate;
  audio.playbackRate = rate;
  audio.volume = s.volume;
  audio.muted = s.muted;
  return audio;
};
