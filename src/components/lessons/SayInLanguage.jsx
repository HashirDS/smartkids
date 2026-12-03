import { useEffect, useId, useRef, useState } from 'react';
import { apiFetch } from '../../api';
import { HELPER_LANGUAGES, helperLanguage, useHelperLang } from '../../i18n/helperLanguages';
import { speak } from '../../i18n/speak';

// "Say it in German": shows a lesson word in the language the child picks and speaks it in that
// language's voice. `english` is the word's meaning in English (for example "cat"); the server
// translates it once and remembers the answer.
const SayInLanguage = ({ english }) => {
  const helperLang = useHelperLang((s) => s.helperLang);
  const setHelperLang = useHelperLang((s) => s.setHelperLang);
  const [result, setResult] = useState(null);       // { text, say, rtl, to, for }
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const request = useRef(0);
  const pickerId = useId();
  const loggedIn = Boolean(localStorage.getItem('token'));

  // A new word or language starts fresh.
  useEffect(() => {
    request.current += 1;
    setResult(null);
    setError('');
    setBusy(false);
  }, [english, helperLang]);

  if (!english) return null;
  const language = helperLanguage(helperLang);

  const sayIt = async () => {
    if (result) {
      speak(result.text, helperLang);
      return;
    }
    if (helperLang === 'en') {
      setResult({ text: english, say: '', rtl: false });
      speak(english, 'en');
      return;
    }
    const mine = ++request.current;
    setBusy(true);
    setError('');
    try {
      const res = await apiFetch('/api/translate', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ text: english, to: helperLang }),
      });
      const body = await res.json().catch(() => ({}));
      if (mine !== request.current) return;           // the child already moved on
      if (!res.ok || !body.text) {
        setError(body.message || 'That could not be translated right now. Please try again.');
        return;
      }
      setResult(body);
      speak(body.text, helperLang);
    } catch {
      if (mine === request.current) setError('Please check the internet and try again.');
    } finally {
      if (mine === request.current) setBusy(false);
    }
  };

  return (
    <div className="mt-3 rounded-2xl bg-white/80 px-4 py-3">
      <div className="flex flex-wrap items-center justify-center gap-2">
        <label className="text-sm font-bold text-[#6B7390]" htmlFor={pickerId}>Say it in</label>
        <select
          id={pickerId}
          value={helperLang}
          onChange={(e) => setHelperLang(e.target.value)}
          className="rounded-full border-2 border-[#C9D2F0] bg-white px-3 py-1.5 text-sm font-bold text-[#1E2A55]"
        >
          {HELPER_LANGUAGES.map((l) => (
            <option key={l.code} value={l.code}>{l.label} ({l.name})</option>
          ))}
        </select>
        <button
          type="button"
          onClick={sayIt}
          disabled={busy || !loggedIn}
          className="rounded-full bg-[#3B82F6] px-4 py-1.5 text-sm font-extrabold text-white shadow-[0_3px_0_#1D4ED8] disabled:opacity-60"
        >
          {busy ? '…' : '🔊 Say it'}
        </button>
      </div>
      {!loggedIn && <p className="mt-2 text-xs font-bold text-[#8A5A00]">Log in to hear this word in other languages.</p>}
      {result && (
        <div className="mt-2" aria-live="polite">
          <p className="text-3xl font-extrabold leading-[1.6] text-[#1E2A55]" dir={result.rtl ? 'rtl' : 'ltr'} lang={helperLang}>
            {result.text}
          </p>
          {result.say && <p className="text-sm font-bold text-[#6B7390]">{result.say}</p>}
          <p className="text-xs font-bold text-[#6B7390]">“{english}” in {language.name}</p>
        </div>
      )}
      {error && <p className="mt-2 text-sm font-bold text-[#B42318]" role="alert">{error}</p>}
    </div>
  );
};

export default SayInLanguage;
