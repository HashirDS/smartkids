import { create } from 'zustand';

// The languages a child can hear a lesson word or a poem in. The codes must match
// backend/languages.py. `speech` is the language tag the browser's own voices use.
export const HELPER_LANGUAGES = [
  { code: 'en', label: 'English', name: 'English', speech: 'en-US', dir: 'ltr' },
  { code: 'ur', label: 'اردو', name: 'Urdu', speech: 'ur-PK', dir: 'rtl' },
  { code: 'ar', label: 'العربية', name: 'Arabic', speech: 'ar-SA', dir: 'rtl' },
  { code: 'zh', label: '中文', name: 'Chinese', speech: 'zh-CN', dir: 'ltr' },
  { code: 'de', label: 'Deutsch', name: 'German', speech: 'de-DE', dir: 'ltr' },
  { code: 'fr', label: 'Français', name: 'French', speech: 'fr-FR', dir: 'ltr' },
  { code: 'es', label: 'Español', name: 'Spanish', speech: 'es-ES', dir: 'ltr' },
  { code: 'tr', label: 'Türkçe', name: 'Turkish', speech: 'tr-TR', dir: 'ltr' },
  { code: 'hi', label: 'हिन्दी', name: 'Hindi', speech: 'hi-IN', dir: 'ltr' },
  { code: 'bn', label: 'বাংলা', name: 'Bangla', speech: 'bn-BD', dir: 'ltr' },
  { code: 'pa', label: 'ਪੰਜਾਬੀ', name: 'Punjabi', speech: 'pa-IN', dir: 'ltr' },
  { code: 'id', label: 'Bahasa Indonesia', name: 'Indonesian', speech: 'id-ID', dir: 'ltr' },
  { code: 'ms', label: 'Bahasa Melayu', name: 'Malay', speech: 'ms-MY', dir: 'ltr' },
  { code: 'ru', label: 'Русский', name: 'Russian', speech: 'ru-RU', dir: 'ltr' },
  { code: 'ja', label: '日本語', name: 'Japanese', speech: 'ja-JP', dir: 'ltr' },
  { code: 'ko', label: '한국어', name: 'Korean', speech: 'ko-KR', dir: 'ltr' },
  { code: 'it', label: 'Italiano', name: 'Italian', speech: 'it-IT', dir: 'ltr' },
  { code: 'pt', label: 'Português', name: 'Portuguese', speech: 'pt-BR', dir: 'ltr' },
];

const CODES = HELPER_LANGUAGES.map((l) => l.code);
const STORAGE_KEY = 'helper_lang';

export const helperLanguage = (code) => HELPER_LANGUAGES.find((l) => l.code === code) || HELPER_LANGUAGES[0];

const readSaved = (fallback) => {
  try {
    const saved = localStorage.getItem(STORAGE_KEY);
    return CODES.includes(saved) ? saved : fallback;
  } catch {
    return fallback;
  }
};

// The child's chosen "other language", remembered on this device. German to start with, so the
// button shows something new the first time (English is what the lessons already show).
export const useHelperLang = create((set) => ({
  helperLang: readSaved('de'),
  setHelperLang: (code) => {
    if (!CODES.includes(code)) return;
    try {
      localStorage.setItem(STORAGE_KEY, code);
    } catch {
      // The choice still applies for this visit.
    }
    set({ helperLang: code });
  },
}));
