import React from 'react';
import LetterLesson from './LetterLesson';
import { URDU_LETTERS, urduPhrase } from '../../data/urdu';
import { urduPraise } from '../../data/lessonLines';
import SayInLanguage from './SayInLanguage';

// Urdu alphabet (حروفِ تہجی). Tapping a letter says only the letter ("بے"). Its picture word is
// shown underneath; tapping that says the letter with its word ("بے سے بلی").
const UrduLesson = () => (
  <LetterLesson
    category="urdu"
    titleKey="urdu.title"
    subtitleKey="urdu.subtitle"
    praiseKey="urdu.praise"
    letters={URDU_LETTERS}
    voice="ur"
    font="font-urdu"
    color="#E0F1FF"
    phrase={urduPhrase}
    sound={(l) => l.name}
    praise={urduPraise}
    renderDetail={(l, say) => (
      <div className="mt-4 rounded-2xl bg-white/80 px-4 py-3">
        <button
          type="button"
          onClick={() => say(urduPhrase(l))}
          className="mx-auto block rounded-2xl px-4 py-1 transition hover:bg-[#EEF2FF] focus:outline-none focus-visible:ring-4 focus-visible:ring-[#C9D2F0]"
          aria-label={`Hear the word: ${l.meaning}`}
        >
          <span className="block text-6xl" aria-hidden="true">{l.emoji}</span>
          <span className="font-urdu mt-1 block text-3xl leading-[2] text-[#1E2A55]" dir="rtl">{l.word}</span>
          <span className="block text-sm font-bold text-[#6B7390]">{l.meaning}</span>
          <span className="mt-1 inline-block rounded-full bg-[#EEF2FF] px-3 py-1 text-xs font-bold text-[#1E2A55]">🔊 Hear the word</span>
        </button>
        {/* Hear the same word in another language (German, Chinese, ...). */}
        <SayInLanguage english={l.meaning} />
      </div>
    )}
  />
);

export default UrduLesson;
