import { useRef, useState } from 'react';
import { apiFetch } from '../api';
import { speak, stopSpeaking } from '../i18n/speak';
import SayInLanguage from './lessons/SayInLanguage';

// "Make it a picture": the child's rough drawing is sent to the server, which says what it is
// (from a fixed list) and returns a clean picture for it. The child can hear the word, hear it
// in another language, and put the clean picture on the board in place of the drawing.
// The drawing is not saved anywhere.

const MAX_SIDE = 768;

// The drawing on a white background, small enough to send quickly. Null when nothing is drawn.
const exportDrawing = (canvas) =>
  new Promise((resolve) => {
    const scale = Math.min(1, MAX_SIDE / Math.max(canvas.width, canvas.height));
    const copy = document.createElement('canvas');
    copy.width = Math.max(1, Math.round(canvas.width * scale));
    copy.height = Math.max(1, Math.round(canvas.height * scale));
    const ctx = copy.getContext('2d');
    ctx.drawImage(canvas, 0, 0, copy.width, copy.height);
    // Count the painted pixels before the white background goes in (white eraser strokes do not count).
    const { data } = ctx.getImageData(0, 0, copy.width, copy.height);
    let painted = 0;
    for (let i = 0; i < data.length; i += 16) {
      if (data[i + 3] > 20 && !(data[i] > 245 && data[i + 1] > 245 && data[i + 2] > 245)) painted += 1;
    }
    if (painted < 25) {
      resolve(null);
      return;
    }
    ctx.globalCompositeOperation = 'destination-over';
    ctx.fillStyle = '#FFFFFF';
    ctx.fillRect(0, 0, copy.width, copy.height);
    copy.toBlob((blob) => resolve(blob), 'image/jpeg', 0.85);
  });

const article = (word) => (/^[aeiou]/i.test(word) ? 'an' : 'a');

const DrawingToPicture = ({ canvasRef, onUsePicture }) => {
  const [busy, setBusy] = useState(false);
  const [guesses, setGuesses] = useState(null);     // null = card closed
  const [chosen, setChosen] = useState(0);
  const [note, setNote] = useState('');
  const request = useRef(0);

  const close = () => {
    request.current += 1;
    stopSpeaking();
    setGuesses(null);
    setNote('');
    setBusy(false);
  };

  const say = (label) => speak(`You drew ${article(label)} ${label}!`, 'en');

  const look = async () => {
    const canvas = canvasRef.current;
    if (!canvas || busy) return;
    const mine = ++request.current;
    setNote('');
    setGuesses([]);
    setChosen(0);
    setBusy(true);
    try {
      const drawing = await exportDrawing(canvas);
      if (mine !== request.current) return;
      if (!drawing) {
        setNote('Draw something first, then press the button again.');
        return;
      }
      const body = new FormData();
      body.append('image', drawing, 'drawing.jpg');
      const res = await apiFetch('/api/draw/recognise', { method: 'POST', body });
      const data = await res.json().catch(() => ({}));
      if (mine !== request.current) return;
      if (!res.ok) {
        setNote(data.message || 'I cannot look at drawings right now. Please try again.');
        return;
      }
      if (!data.guesses?.length) {
        setNote('I am not sure what this is. Try drawing it a little bigger, or draw something else!');
        return;
      }
      setGuesses(data.guesses);
      say(data.guesses[0].label);
    } catch {
      if (mine === request.current) setNote('Please check the internet and try again.');
    } finally {
      if (mine === request.current) setBusy(false);
    }
  };

  const pick = (index) => {
    setChosen(index);
    say(guesses[index].label);
  };

  const guess = guesses?.[chosen];

  return (
    <>
      <button
        type="button"
        onClick={look}
        disabled={busy}
        title="Turn my drawing into a picture"
        className="fixed right-3 top-3 z-40 rounded-full bg-gradient-to-r from-purple-500 to-pink-500 px-4 py-2.5 text-sm font-extrabold text-white shadow-lg disabled:opacity-70"
      >
        {busy ? '👀 Looking…' : '✨ Make it a picture'}
      </button>

      {guesses !== null && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/40 p-4" role="dialog" aria-modal="true" aria-label="Your picture">
          <div className="max-h-full w-full max-w-sm overflow-y-auto rounded-3xl bg-white p-5 text-center shadow-2xl">
            {busy && <p className="py-8 text-xl font-extrabold text-[#1E2A55]" role="status">👀 Looking at your drawing…</p>}

            {!busy && note && <p className="py-4 text-lg font-bold text-[#1E2A55]" role="alert">{note}</p>}

            {!busy && guess && (
              <>
                <div className="text-[8rem] leading-none" aria-hidden="true">{guess.picture}</div>
                <p className="mt-2 text-2xl font-extrabold capitalize text-[#1E2A55]">{guess.label}</p>
                <p className="text-sm font-bold text-[#6B7390]">You drew {article(guess.label)} {guess.label}!</p>

                <div className="mt-3 flex flex-wrap justify-center gap-2">
                  <button type="button" onClick={() => say(guess.label)} className="rounded-full bg-[#EEF2FF] px-4 py-2 text-sm font-bold text-[#1E2A55]">
                    🔊 Hear it
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      onUsePicture(guess.picture);
                      close();
                    }}
                    className="rounded-full bg-[#2EC26A] px-4 py-2 text-sm font-extrabold text-white shadow-[0_3px_0_#1B8A4A]"
                  >
                    🖼️ Put it on my board
                  </button>
                </div>

                <SayInLanguage english={guess.label} />

                {guesses.length > 1 && (
                  <div className="mt-3">
                    <p className="text-xs font-bold uppercase tracking-wide text-[#6B7390]">Not right? Is it…</p>
                    <div className="mt-1 flex flex-wrap justify-center gap-2">
                      {guesses.map((g, i) => i !== chosen && (
                        <button key={g.label} type="button" onClick={() => pick(i)} className="rounded-full bg-[#FFF1C7] px-3 py-1.5 text-sm font-bold capitalize text-[#1E2A55]">
                          {g.picture} {g.label}
                        </button>
                      ))}
                    </div>
                  </div>
                )}
              </>
            )}

            {!busy && (
              <button type="button" onClick={close} className="mt-4 w-full rounded-full bg-[#EEF2FF] py-2 text-sm font-bold text-[#1E2A55]">
                Keep drawing
              </button>
            )}
          </div>
        </div>
      )}
    </>
  );
};

export default DrawingToPicture;
