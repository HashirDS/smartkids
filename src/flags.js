import { ISLAMIC_REVIEWED } from './data/topics';

// SHOW_UNREVIEWED_CONTENT: lessons that are still waiting for an expert's review (today: Islamic
// Studies, waiting for a scholar) are hidden unless this is switched on.
//   - Local development: on, so the content can be worked on.
//   - Vercel (production and preview): off, unless the environment variable
//     SHOW_UNREVIEWED_CONTENT=true is set in the project settings and the site is redeployed.
// When a lesson has been reviewed, mark it in its data file (ISLAMIC_REVIEWED in data/topics.js)
// and it shows everywhere again without this flag.
const raw = String(import.meta.env.VITE_SHOW_UNREVIEWED_CONTENT ?? '').trim().toLowerCase();

export const SHOW_UNREVIEWED_CONTENT = raw ? ['1', 'true', 'yes', 'on'].includes(raw) : import.meta.env.DEV;

const UNREVIEWED_LESSONS = ISLAMIC_REVIEWED ? [] : ['islamic'];

export const isLessonHidden = (key) => !SHOW_UNREVIEWED_CONTENT && UNREVIEWED_LESSONS.includes(key);

// Removes hidden lessons from a list of keys or of objects with `key` / `id`.
export const visibleLessons = (list) =>
  list.filter((item) => !isLessonHidden(typeof item === 'string' ? item : item.key ?? item.id));
