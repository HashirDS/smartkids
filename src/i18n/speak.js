import { apiFetch } from '../api';
import { applyPlaybackRate, findLessonAudio } from '../lessonAudio';
import { helperLanguage } from './helperLanguages';

// Speaks a line in any language from helperLanguages.js, with the best voice that is free:
//   1. a pre-generated lesson file (/lesson-audio), when one exists;
//   2. the server's voice. With an Azure speech key that is a natural voice. Without one the
//      server answers with a free, plainer voice and says so ("Voice-Source: fallback");
//   3. once we know the server is on the free voice, a natural voice that the device itself has
//      (many phones and browsers ship good ones) is used first when there is one;
//   4. the device's default voice, if the server cannot be reached at all.
let current = null;

// Remembered for this browser tab only, so a fixed speech key is noticed on the next visit.
const FALLBACK_FLAG = 'ai_tutor_server_voice_is_fallback';
const serverVoiceIsFallback = () => {
  try {
    return sessionStorage.getItem(FALLBACK_FLAG) === '1';
  } catch {
    return false;
  }
};
const rememberServerVoice = (response) => {
  try {
    if (response.headers.get('Voice-Source') === 'fallback') sessionStorage.setItem(FALLBACK_FLAG, '1');
    else sessionStorage.removeItem(FALLBACK_FLAG);
  } catch {
    // Not remembered: the server is simply asked again next time.
  }
};

export const stopSpeaking = () => {
  if (current) {
    current.pause();
    current = null;
  }
  if ('speechSynthesis' in window) window.speechSynthesis.cancel();
};

// How natural a device voice is likely to sound, from its name. 0 means "ordinary".
const voiceScore = (voice) => {
  const name = voice.name || '';
  if (/natural|neural/i.test(name)) return 3;       // Microsoft Edge "Online (Natural)" voices
  if (/google|siri|enhanced|premium/i.test(name)) return 2;
  return voice.localService === false ? 1 : 0;
};

// The device's voices for a language, best first. Empty when it has none.
export const deviceVoices = (lang) => {
  if (!('speechSynthesis' in window)) return [];
  const { speech } = helperLanguage(lang);
  const prefix = speech.split('-')[0].toLowerCase();
  return window.speechSynthesis
    .getVoices()
    .filter((v) => (v.lang || '').toLowerCase().replace('_', '-').startsWith(prefix))
    .sort((a, b) => voiceScore(b) - voiceScore(a) || Number(b.lang === speech) - Number(a.lang === speech));
};

const goodDeviceVoice = (lang) => deviceVoices(lang).find((v) => voiceScore(v) >= 2) || null;

const deviceSpeak = (text, lang, voice, onEnd) => {
  if (!('speechSynthesis' in window)) {
    onEnd?.();
    return;
  }
  const utterance = new SpeechSynthesisUtterance(text);
  utterance.lang = voice?.lang || helperLanguage(lang).speech;
  if (voice) utterance.voice = voice;
  utterance.rate = 0.8;                              // a little slower, for young learners
  utterance.onend = () => onEnd?.();
  utterance.onerror = () => onEnd?.();
  window.speechSynthesis.speak(utterance);
};

export const speak = async (text, lang = 'en', { onStart, onEnd } = {}) => {
  stopSpeaking();
  if (!text) {
    onEnd?.();
    return;
  }
  onStart?.();
  try {
    const cached = await findLessonAudio(text, lang, 'female');
    let url = cached?.url;
    let speechResponse = null;
    if (!url) {
      const natural = serverVoiceIsFallback() ? goodDeviceVoice(lang) : null;
      if (natural) {
        deviceSpeak(text, lang, natural, onEnd);
        return;
      }
      const res = await apiFetch(`/api/tts?lang=${lang}&text=${encodeURIComponent(text)}`);
      if (!res.ok) throw new Error('tts');
      rememberServerVoice(res);
      speechResponse = res;
      url = URL.createObjectURL(await res.blob());
    }
    const audio = applyPlaybackRate(new Audio(url), speechResponse);
    current = audio;
    audio.onended = () => {
      if (!cached) URL.revokeObjectURL(url);
      if (current === audio) current = null;
      onEnd?.();
    };
    await audio.play();
  } catch {
    deviceSpeak(text, lang, deviceVoices(lang)[0] || null, onEnd);
  }
};
