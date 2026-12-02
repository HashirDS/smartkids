// Prints every fixed lesson line as JSON. Used by scripts/generate_lesson_audio.py.
import { allLessonLines } from '../src/data/lessonLines.js';

process.stdout.write(JSON.stringify(allLessonLines()));
