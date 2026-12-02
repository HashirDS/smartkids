import React, { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { Experience } from './Experience.jsx';
import { useAITeacher } from '../hooks/useAITeacher';
import Mithu from './landing/Mithu.jsx';
import PageLoading from './PageLoading.jsx';
import { apiFetch } from '../api';

// Free, no-login demo of the 3D classroom, limited to a few minutes per visitor.
// The limit is kept in this browser's storage, so it resets after a day.
const DEMO_SECONDS = 180;
const STORAGE_KEY = 'ai_tutor_demo_started_at';
const RESET_AFTER_MS = 24 * 60 * 60 * 1000;

const readStart = () => {
  const now = Date.now();
  try {
    const saved = Number(localStorage.getItem(STORAGE_KEY));
    if (saved && now - saved < RESET_AFTER_MS) return saved;
    localStorage.setItem(STORAGE_KEY, String(now));
  } catch {
    // Storage unavailable: the timer still works for this visit.
  }
  return now;
};

// Pitch link: /try-classroom?demo=<code>. The server checks the code against the DEMO_ACCESS_CODE
// setting; a correct code removes the timer for this browser tab. The code is never kept in the page.
const UNLIMITED_KEY = 'ai_tutor_demo_unlimited';

const hasUnlimited = () => {
  try {
    return sessionStorage.getItem(UNLIMITED_KEY) === '1';
  } catch {
    return false;
  }
};

const takeDemoCode = () => {
  const url = new URL(window.location.href);
  const code = (url.searchParams.get('demo') || '').trim();
  if (code) {
    // Remove the code from the address bar so it is not shown on a projector or in a screenshot.
    url.searchParams.delete('demo');
    window.history.replaceState(window.history.state, '', url.pathname + url.search + url.hash);
  }
  return code;
};

const checkDemoCode = async (code) => {
  try {
    const res = await apiFetch('/api/demo-access', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ code }),
    });
    if (!res.ok) return false;
    const unlimited = (await res.json()).unlimited === true;
    if (unlimited) {
      try {
        sessionStorage.setItem(UNLIMITED_KEY, '1');
      } catch {
        // Storage unavailable: the link still works for this page view.
      }
    }
    return unlimited;
  } catch {
    return false;
  }
};

const secondsLeft = (start) => Math.max(0, DEMO_SECONDS - Math.floor((Date.now() - start) / 1000));

const stopTeacher = () => {
  const { currentMessage, stopMessage } = useAITeacher.getState();
  if (currentMessage) stopMessage(currentMessage);
};

// Decides between the timed free demo and the pitch link, so the 3-minute timer only starts
// (and the "demo ended" screen only shows) for visitors without a valid code.
const ClassroomDemo = () => {
  const [code] = useState(takeDemoCode);
  const [access, setAccess] = useState(() => (hasUnlimited() ? 'unlimited' : code ? 'checking' : 'timed'));

  useEffect(() => {
    if (access !== 'checking') return undefined;
    let cancelled = false;
    checkDemoCode(code).then((ok) => {
      if (!cancelled) setAccess(ok ? 'unlimited' : 'timed');
    });
    return () => {
      cancelled = true;
    };
  }, [access, code]);

  // Stop any speech when leaving the page.
  useEffect(() => stopTeacher, []);

  if (access === 'checking') return <PageLoading />;
  if (access === 'unlimited') return <UnlimitedDemo />;
  return <TimedDemo />;
};

const UnlimitedDemo = () => (
  <div className="relative h-screen w-screen overflow-hidden">
    <title>AI Tutor | 3D classroom demo</title>
    <div className="fixed left-4 right-4 top-4 z-20 flex items-center justify-between gap-3">
      <Link to="/" className="rounded-full bg-white/90 px-3 py-1.5 text-sm font-bold text-[#1E2A55] shadow">
        ← AI Tutor
      </Link>
      <div className="rounded-full bg-[#1E2A55]/85 px-3 py-1.5 text-sm font-bold text-white shadow">
        Demo
      </div>
    </div>
    <Experience />
  </div>
);

const TimedDemo = () => {
  const [start] = useState(readStart);
  const [left, setLeft] = useState(() => secondsLeft(start));
  const ended = left <= 0;

  useEffect(() => {
    if (ended) {
      stopTeacher();
      return undefined;
    }
    const id = setInterval(() => setLeft(secondsLeft(start)), 1000);
    return () => clearInterval(id);
  }, [ended, start]);

  const mm = Math.floor(left / 60);
  const ss = String(left % 60).padStart(2, '0');

  if (ended) {
    return (
      <div className="flex min-h-screen items-center justify-center bg-gradient-to-b from-[#4FC3FF] to-[#DDF4FF] p-6">
        <title>AI Tutor | 3D classroom demo</title>
        <div className="w-full max-w-md rounded-3xl bg-white p-8 text-center shadow-[0_8px_0_rgba(30,42,85,0.18)]">
          <Mithu className="mx-auto w-32" />
          <h1 className="mt-2 text-3xl font-extrabold text-[#1E2A55]" style={{ fontFamily: "'Fredoka', 'Nunito', sans-serif" }}>
            That was fun!
          </h1>
          <p className="mt-2 font-semibold text-[#4A5578]">
            Your free 3-minute classroom demo has ended. Create an account to keep learning with your 3D teacher.
          </p>
          <div className="mt-6 flex items-center justify-center gap-3">
            <Link to="/login" className="rounded-full bg-[#2EC26A] px-4 py-1.5 text-sm font-bold text-white shadow-[0_4px_0_#1B8A4A]">
              Login / Sign up
            </Link>
            <Link to="/" className="rounded-full bg-[#EEF2FF] px-4 py-1.5 text-sm font-bold text-[#1E2A55]">
              Back to home
            </Link>
          </div>
        </div>
      </div>
    );
  }

  return (
    <div className="relative h-screen w-screen overflow-hidden">
      <title>AI Tutor | 3D classroom demo</title>
      <div className="fixed left-4 right-4 top-4 z-20 flex items-center justify-between gap-3">
        <Link to="/" className="rounded-full bg-white/90 px-3 py-1.5 text-sm font-bold text-[#1E2A55] shadow">
          ← AI Tutor
        </Link>
        <div className="rounded-full bg-[#1E2A55]/85 px-3 py-1.5 text-sm font-bold text-white shadow" aria-live="polite">
          Free demo · {mm}:{ss} left
        </div>
      </div>
      <Experience />
    </div>
  );
};

export default ClassroomDemo;
