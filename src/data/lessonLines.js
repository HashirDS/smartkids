// Every fixed line the tutors speak, in one place.
// The lessons use these helpers to build what they say, and scripts/generate_lesson_audio.py uses
// allLessonLines() to pre-generate the audio, so the two can never drift apart.
// Keep this file free of browser-only code: Node imports it (scripts/export_lesson_lines.mjs).
import { ARABIC_LETTERS, harakatFor } from './arabic.js';
import { predefinedLessons } from './classroomLessons.js';
import { TOPIC_LESSONS } from './topics.js';
import { URDU_LETTERS, urduPhrase } from './urdu.js';

export const urduPraise = (l) => `شاباش! ${urduPhrase(l)}`;
export const arabicPhrase = (l) => l.name;
export const arabicPraise = (l) => `أَحْسَنْتَ! ${l.name}`;
export const topicPraise = (item) => `Well done! You learned ${item.title}.`;

// The voice a teacher speaks with: the "male" and "rpm" teachers are men (same as /api/tts).
export const voiceForTeacher = (teacher) => (teacher === 'female' ? 'female' : 'male');

// [{ lang: 'en' | 'ur' | 'ar', voice: 'female' | 'male', text }]
export const allLessonLines = () => {
  const lines = [];
  const add = (lang, voice, text) => lines.push({ lang, voice, text });

  // 3D classroom lessons: both teacher voices (these are the lines that need lip-sync).
  Object.values(predefinedLessons).forEach((text) => {
    add('en', 'female', text);
    add('en', 'male', text);
  });
  URDU_LETTERS.forEach((l) => {
    add('ur', 'female', l.name);
    add('ur', 'female', urduPhrase(l));
    add('ur', 'female', urduPraise(l));
  });
  ARABIC_LETTERS.forEach((l) => {
    add('ar', 'female', arabicPhrase(l));
    add('ar', 'female', arabicPraise(l));
    harakatFor(l.letter).forEach((form) => add('ar', 'female', form));
  });
  Object.values(TOPIC_LESSONS).forEach((lesson) =>
    lesson.topics.forEach((topic) =>
      topic.items.forEach((item) => {
        add('en', 'female', item.say);
        add('en', 'female', topicPraise(item));
      })
    )
  );

  const seen = new Set();
  return lines.filter(({ lang, voice, text }) => {
    const id = `${lang}|${voice}|${text}`;
    if (!text || seen.has(id)) return false;
    seen.add(id);
    return true;
  });
};
