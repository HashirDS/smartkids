import { useState } from 'react';
import { useAITeacher } from '../hooks/useAITeacher';

// Small voice controls for the 3D classroom: speed, volume / mute and female / male voice.
// The choices are kept on this device (see voiceSettings.js).

const SPEED_LABELS = [
  ['slow', '🐢 Slow'],
  ['normal', 'Normal'],
  ['fast', '🐇 Fast'],
];
const VOICE_LABELS = [
  ['auto', 'Match teacher'],
  ['female', 'Woman'],
  ['male', 'Man'],
];

const Choice = ({ active, children, ...props }) => (
  <button
    type="button"
    aria-pressed={active}
    className={`rounded-full px-3 py-1.5 text-sm font-bold ${active ? 'bg-[#1E2A55] text-white' : 'bg-[#EEF2FF] text-[#1E2A55]'}`}
    {...props}
  >
    {children}
  </button>
);

export const VoiceSettings = () => {
  const voice = useAITeacher((state) => state.voice);
  const setVoice = useAITeacher((state) => state.setVoice);
  const [open, setOpen] = useState(false);

  return (
    // On the top row, beside the back link, so the lesson card never covers it. Its layer is above
    // the labels drawn inside the 3D scene and above the lesson card, so the open panel is usable.
    <div className="fixed left-[7.75rem] top-4 z-[16777310]">
      <button
        type="button"
        onClick={() => setOpen((o) => !o)}
        aria-expanded={open}
        aria-label="Voice settings"
        title="Voice settings"
        className="rounded-full bg-white/90 px-3 py-1.5 text-sm font-bold text-[#1E2A55] shadow"
      >
        {voice.muted ? '🔇' : '🔊'} Voice
      </button>

      {open && (
        <div className="fixed left-4 top-14 w-64 max-w-[calc(100vw-2rem)] rounded-3xl bg-white/95 p-4 text-left shadow-[0_6px_0_rgba(30,42,85,0.18)]">
          <p className="mb-1 text-xs font-bold uppercase tracking-wide text-[#4A5578]">Speed</p>
          <div className="mb-3 flex flex-wrap gap-1.5">
            {SPEED_LABELS.map(([key, label]) => (
              <Choice key={key} active={voice.speed === key} onClick={() => setVoice({ speed: key })}>{label}</Choice>
            ))}
          </div>

          <p className="mb-1 text-xs font-bold uppercase tracking-wide text-[#4A5578]">Volume</p>
          <div className="mb-3 flex items-center gap-2">
            <Choice active={voice.muted} onClick={() => setVoice({ muted: !voice.muted })}>
              {voice.muted ? '🔇 Muted' : '🔊 On'}
            </Choice>
            <input
              type="range"
              min="0"
              max="1"
              step="0.1"
              value={voice.volume}
              aria-label="Volume"
              onChange={(e) => setVoice({ volume: Number(e.target.value), muted: false })}
              className="min-w-0 flex-1"
            />
          </div>

          <p className="mb-1 text-xs font-bold uppercase tracking-wide text-[#4A5578]">Voice</p>
          <div className="flex flex-wrap gap-1.5">
            {VOICE_LABELS.map(([key, label]) => (
              <Choice key={key} active={voice.voice === key} onClick={() => setVoice({ voice: key })}>{label}</Choice>
            ))}
          </div>

          <button type="button" onClick={() => setOpen(false)} className="mt-3 w-full rounded-full bg-[#EEF2FF] py-1.5 text-sm font-bold text-[#1E2A55]">
            Done
          </button>
        </div>
      )}
    </div>
  );
};

export default VoiceSettings;
