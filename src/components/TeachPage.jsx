import { useCallback, useEffect, useRef, useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import { Experience } from './Experience.jsx';
import { useAITeacher } from '../hooks/useAITeacher';
import { apiFetch } from '../api';

// "The textbook page becomes a teacher."
//   /teach?slo=AIR-05-AI-01   opened by a QR code in a book: the 3D teacher explains that learning
//                             outcome in two or three sentences, then asks two easy questions.
//   /teach                    logged-in users can take a photo of a textbook page instead.
// The lesson text comes from the server (/api/teach/...), already cleaned and safety-checked.

const SLO_PATTERN = /^[A-Za-z]{2,5}-\d{2}-[A-Za-z]{2,8}-\d{2}$/;
const MAX_PHOTO_SIDE = 1600;
// On a weak connection a request can hang. After this long the page says so and offers "Try again".
const LESSON_TIMEOUT_MS = 30000;
const SCAN_TIMEOUT_MS = 45000;

const fetchWithTimeout = async (path, options, ms) => {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), ms);
  try {
    return await apiFetch(path, { ...options, signal: controller.signal });
  } finally {
    clearTimeout(timer);
  }
};

const isLoggedIn = () => {
  try {
    return Boolean(localStorage.getItem('token') && localStorage.getItem('user'));
  } catch {
    return false;
  }
};

// The pitch link (/try-classroom?demo=<code>) marks this browser tab; see ClassroomDemo.jsx.
const hasDemoAccess = () => {
  try {
    return sessionStorage.getItem('ai_tutor_demo_unlimited') === '1';
  } catch {
    return false;
  }
};

// Phone photos are several megabytes. Shrink them in the browser so the upload is quick.
const shrinkPhoto = (file) =>
  new Promise((resolve, reject) => {
    const url = URL.createObjectURL(file);
    const img = new Image();
    img.onload = () => {
      const scale = Math.min(1, MAX_PHOTO_SIDE / Math.max(img.width, img.height));
      const canvas = document.createElement('canvas');
      canvas.width = Math.round(img.width * scale);
      canvas.height = Math.round(img.height * scale);
      canvas.getContext('2d').drawImage(img, 0, 0, canvas.width, canvas.height);
      URL.revokeObjectURL(url);
      canvas.toBlob((blob) => (blob ? resolve(blob) : reject(new Error('photo'))), 'image/jpeg', 0.82);
    };
    img.onerror = () => {
      URL.revokeObjectURL(url);
      reject(new Error('photo'));
    };
    img.src = url;
  });

const readMessage = async (res, fallback) => {
  try {
    return (await res.json()).message || fallback;
  } catch {
    return fallback;
  }
};

// Labels drawn inside the 3D scene sit on very high layers, so the lesson card and top bar go above them.
// On wide screens the card sits at the right edge, clear of the teacher photos and classroom
// buttons on the board. On a phone there is no free corner, so it can be made small (–) or closed (✕).
const CARD_PLACE = 'fixed left-3 right-3 top-16 z-[16777300] mx-auto max-w-md md:left-auto md:right-4 md:mx-0 md:w-[22rem]';

const Card = ({ label, onMinimise, onClose, children }) => (
  <div className={`${CARD_PLACE} rounded-3xl bg-white/95 p-4 pt-2 text-center shadow-[0_6px_0_rgba(30,42,85,0.18)]`}>
    <div className="mb-1 flex items-center justify-between gap-2">
      <span className="truncate text-xs font-bold uppercase tracking-wide text-[#4A5578]">{label}</span>
      <span className="flex shrink-0 gap-1">
        <button
          type="button"
          onClick={onMinimise}
          aria-label="Make this card small"
          title="Make small"
          className="h-8 w-8 rounded-full bg-[#EEF2FF] text-lg font-extrabold leading-none text-[#1E2A55] hover:bg-[#DDE4FF]"
        >
          –
        </button>
        <button
          type="button"
          onClick={onClose}
          aria-label="Close"
          title="Close"
          className="h-8 w-8 rounded-full bg-[#EEF2FF] text-base font-extrabold leading-none text-[#1E2A55] hover:bg-[#FFD9D9]"
        >
          ✕
        </button>
      </span>
    </div>
    {children}
  </div>
);

// The card made small: one pill in the corner that opens it again.
const CardPill = ({ label, onOpen }) => (
  <button
    type="button"
    onClick={onOpen}
    className="fixed right-3 top-16 z-[16777300] rounded-full bg-white/95 px-4 py-2 text-sm font-extrabold text-[#1E2A55] shadow-[0_4px_0_rgba(30,42,85,0.18)]"
  >
    {label}
  </button>
);

const BigButton = ({ children, className = '', ...props }) => (
  <button
    type="button"
    className={`rounded-full bg-[#2EC26A] px-5 py-2.5 text-base font-extrabold text-white shadow-[0_4px_0_#1B8A4A] disabled:opacity-60 ${className}`}
    {...props}
  >
    {children}
  </button>
);

const TeachPage = () => {
  const [params] = useSearchParams();
  const sloCode = (params.get('slo') || '').trim();
  const say = useAITeacher((state) => state.say);

  // phase: scan | loading | ready | explaining | question | done | error
  const [phase, setPhase] = useState(sloCode ? 'loading' : 'scan');
  const [lesson, setLesson] = useState(null);
  const [error, setError] = useState('');
  const [questionIndex, setQuestionIndex] = useState(0);
  const [picked, setPicked] = useState(null);
  const [score, setScore] = useState(0);
  const fileInput = useRef(null);
  const [cardOpen, setCardOpen] = useState(true);
  const phaseRef = useRef(phase);
  phaseRef.current = phase;
  const alive = useRef(true);

  const stopTeacher = () => {
    const { currentMessage, stopMessage } = useAITeacher.getState();
    if (currentMessage) stopMessage(currentMessage);
  };

  useEffect(() => {
    alive.current = true;
    return () => {
      alive.current = false;
      stopTeacher();
    };
  }, []);

  const showLesson = (data) => {
    setLesson(data);
    setQuestionIndex(0);
    setPicked(null);
    setScore(0);
    setPhase('ready');
  };

  const fail = (message) => {
    setError(message);
    setPhase('error');
  };

  const loadSlo = useCallback(async () => {
    if (!SLO_PATTERN.test(sloCode)) {
      fail('That lesson code does not look right. Please scan the QR code in your book again.');
      return;
    }
    setPhase('loading');
    try {
      const res = await fetchWithTimeout(`/api/teach/slo/${encodeURIComponent(sloCode.toUpperCase())}`, {}, LESSON_TIMEOUT_MS);
      if (!alive.current) return;
      if (!res.ok) {
        fail(await readMessage(res, 'The lesson could not be loaded right now. Please try again.'));
        return;
      }
      showLesson(await res.json());
    } catch {
      if (alive.current) fail('The lesson is taking too long to load. Please check the internet and try again.');
    }
  }, [sloCode]);

  useEffect(() => {
    if (sloCode) loadSlo();
  }, [sloCode, loadSlo]);

  const scanPhoto = async (file) => {
    if (!file) return;
    setPhase('loading');
    try {
      const photo = await shrinkPhoto(file);
      const body = new FormData();
      body.append('image', photo, 'page.jpg');
      const res = await fetchWithTimeout('/api/teach/page', { method: 'POST', body }, SCAN_TIMEOUT_MS);
      if (!alive.current) return;
      if (!res.ok) {
        fail(await readMessage(res, 'I could not read that page. Please try another photo.'));
        return;
      }
      showLesson(await res.json());
    } catch {
      if (alive.current) fail('I could not read that photo. Please try again.');
    }
  };

  const questions = lesson?.questions || [];
  const question = questions[questionIndex];

  const askQuestion = (index) => {
    setQuestionIndex(index);
    setPicked(null);
    setPhase('question');
    phaseRef.current = 'question';
    say(questions[index].question);
  };

  // Started by a tap, because phones only allow sound after the visitor touches the page.
  const startLesson = async () => {
    setPhase('explaining');
    phaseRef.current = 'explaining';
    await say(lesson.explanation);
    // Move on only if the child is still listening to the explanation. If they already pressed
    // "Go to the questions", or closed the card, the lesson has moved on and must not start a
    // second voice.
    if (!alive.current || phaseRef.current !== 'explaining') return;
    if (questions.length) askQuestion(0);
    else setPhase('done');
  };

  // ✕ : stop the teacher and put the lesson back to its start. The pill opens it again.
  const closeCard = () => {
    stopTeacher();
    setPicked(null);
    setQuestionIndex(0);
    setScore(0);
    const back = lesson ? 'ready' : sloCode ? phase : 'scan';
    setPhase(back);
    phaseRef.current = back;
    setCardOpen(false);
  };

  const pick = (option) => {
    if (picked) return;
    setPicked(option);
    const right = option === question.answer;
    if (right) setScore((s) => s + 1);
    say(right ? `Well done! ${question.answer} is right.` : `Good try! The answer is ${question.answer}.`);
  };

  const next = () => {
    stopTeacher();
    if (questionIndex + 1 < questions.length) askQuestion(questionIndex + 1);
    else setPhase('done');
  };

  const loggedIn = isLoggedIn();
  const pillLabel = lesson || sloCode ? '📖 Lesson' : '📷 Scan a page';
  // The lesson's name is shown in the card itself. A separate title in the top bar used to
  // cover the teacher photos on short, wide screens.
  const cardLabel = lesson?.title
    ? `📖 ${lesson.grade ? `Grade ${lesson.grade} · ` : ''}${lesson.title}`
    : pillLabel;

  return (
    <div className="relative h-screen w-screen overflow-hidden">
      <title>AI Tutor | Learn with your 3D teacher</title>
      {/* Only as wide as the link, so it never blocks clicks on the teacher photos behind it. */}
      <div className="fixed left-4 top-4 z-[16777300]">
        <Link to="/" className="rounded-full bg-white/90 px-3 py-1.5 text-sm font-bold text-[#1E2A55] shadow">
          ← AI Tutor
        </Link>
      </div>

      {cardOpen ? (
      <Card label={cardLabel} onMinimise={() => setCardOpen(false)} onClose={closeCard}>
        {phase === 'scan' && (loggedIn ? (
          <>
            <p className="text-lg font-extrabold text-[#1E2A55]">📖 Scan a textbook page</p>
            <p className="mt-1 text-sm font-semibold text-[#4A5578]">
              Take a clear photo of one page. Your teacher will explain it. The photo is not saved.
            </p>
            <input
              ref={fileInput}
              type="file"
              accept="image/*"
              capture="environment"
              className="hidden"
              onChange={(e) => {
                scanPhoto(e.target.files?.[0]);
                e.target.value = '';
              }}
            />
            <BigButton className="mt-3" onClick={() => fileInput.current?.click()}>📷 Take a photo</BigButton>
          </>
        ) : (
          <>
            <p className="text-lg font-extrabold text-[#1E2A55]">📖 Learn from your book</p>
            <p className="mt-1 text-sm font-semibold text-[#4A5578]">
              Scan the QR code on a page of your book, or log in to take a photo of a page.
            </p>
            <Link to="/login" className="mt-3 inline-block rounded-full bg-[#2EC26A] px-5 py-2.5 text-base font-extrabold text-white shadow-[0_4px_0_#1B8A4A]">
              Login / Sign up
            </Link>
          </>
        ))}

        {phase === 'loading' && (
          <p className="text-lg font-extrabold text-[#1E2A55]" role="status">⏳ Getting your lesson ready…</p>
        )}

        {phase === 'error' && (
          <div role="alert">
            <p className="text-base font-bold text-[#1E2A55]">{error}</p>
            <BigButton className="mt-3" onClick={() => (sloCode ? loadSlo() : setPhase('scan'))}>Try again</BigButton>
          </div>
        )}

        {phase === 'ready' && (
          <>
            <p className="text-lg font-extrabold text-[#1E2A55]">Your teacher is ready! 🌟</p>
            <BigButton className="mt-3" onClick={startLesson}>▶ Start lesson</BigButton>
          </>
        )}

        {phase === 'explaining' && (
          <>
            <p className="text-base font-bold leading-snug text-[#1E2A55]">{lesson.explanation}</p>
            <button
              type="button"
              className="mt-2 text-sm font-bold text-[#4A5578] underline"
              onClick={() => (questions.length ? askQuestion(0) : setPhase('done'))}
            >
              {questions.length ? 'Go to the questions' : 'Finish'}
            </button>
          </>
        )}

        {phase === 'question' && question && (
          <>
            <p className="text-xs font-bold uppercase tracking-wide text-[#4A5578]">
              Question {questionIndex + 1} of {questions.length}
            </p>
            <p className="mt-1 text-base font-extrabold text-[#1E2A55]">{question.question}</p>
            <div className="mt-3 grid gap-2">
              {question.options.map((option) => {
                const isAnswer = option === question.answer;
                const tone = !picked
                  ? 'bg-[#EEF2FF] text-[#1E2A55]'
                  : isAnswer
                    ? 'bg-[#2EC26A] text-white'
                    : option === picked
                      ? 'bg-[#FFB4B4] text-[#1E2A55]'
                      : 'bg-[#EEF2FF] text-[#1E2A55] opacity-60';
                return (
                  <button
                    key={option}
                    type="button"
                    disabled={Boolean(picked)}
                    onClick={() => pick(option)}
                    className={`rounded-2xl px-4 py-2.5 text-base font-bold ${tone}`}
                  >
                    {option}{picked && isAnswer ? ' ✓' : ''}
                  </button>
                );
              })}
            </div>
            {picked && (
              <BigButton className="mt-3" onClick={next}>
                {questionIndex + 1 < questions.length ? 'Next question' : 'Finish'}
              </BigButton>
            )}
          </>
        )}

        {phase === 'done' && (
          <>
            <p className="text-lg font-extrabold text-[#1E2A55]">🌟 Great learning!</p>
            {questions.length > 0 && (
              <p className="mt-1 text-sm font-semibold text-[#4A5578]">
                You got {score} of {questions.length} right.
              </p>
            )}
            <div className="mt-3 flex flex-wrap items-center justify-center gap-2">
              <BigButton onClick={() => showLesson(lesson)}>Learn it again</BigButton>
              {loggedIn && !sloCode && (
                <button type="button" className="rounded-full bg-[#EEF2FF] px-4 py-2.5 text-sm font-bold text-[#1E2A55]" onClick={() => setPhase('scan')}>
                  Scan another page
                </button>
              )}
            </div>
          </>
        )}
      </Card>
      ) : (
        <CardPill label={pillLabel} onOpen={() => setCardOpen(true)} />
      )}

      {/* Visitors who are not logged in get the lesson only; asking free questions stays in the timed demo. */}
      <Experience showTypingBox={loggedIn || hasDemoAccess()} />
    </div>
  );
};

export default TeachPage;
