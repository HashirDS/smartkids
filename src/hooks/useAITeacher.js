import { create } from 'zustand';
import { API_URL, apiFetch } from '../api';
import { predefinedLessons } from '../data/classroomLessons';
import { applyPlaybackRate, findLessonAudio, loadVisemes, loudnessEnvelope } from '../lessonAudio';
import { applyVoiceSettings, loadVoiceSettings, saveVoiceSettings, voiceGender } from '../voiceSettings';

const FLASK_BASE_URL = API_URL;

// --- 🛠️ Teachers list (UNCHANGED) ---
export const teachers = ["female", "male", "rpm"];

// ✅ NEW (SAFE): valid TTS voices only
const VALID_TTS_TEACHERS = ["female", "male", "rpm"];


// Only one voice at a time. Every new speech (and every stop) gets a new number; speech that was
// still being prepared when a newer one started is dropped instead of playing on top of it.
let speechTurn = 0;
let activePlayer = null;

const silence = () => {
  if (activePlayer) {
    activePlayer.pause();
    activePlayer.currentTime = 0;
    activePlayer = null;
  }
};

export const useAITeacher = create((set, get) => ({
  messages: [],
  currentMessage: null,

  teacher: teachers[0],

  // 🔘 UPDATED (SAFE, MINIMAL)
  setTeacher: (teacher) => {
    const safeTeacher = VALID_TTS_TEACHERS.includes(teacher)
      ? teacher
      : "female"; // default, safe

    speechTurn += 1;
    silence();
    set(() => ({
      teacher: safeTeacher,
      currentMessage: null,
      loading: false,
      messages: get().messages.map((message) => {
        message.audioPlayer = null;
        message.visemes = [];
        message.mouth = null;
        return message;
      }),
    }));
  },

  // Voice choices (speed, volume, mute, female / male), remembered on this device.
  voice: loadVoiceSettings(),
  setVoice: (patch) => {
    const previous = get().voice;
    const next = saveVoiceSettings({ ...previous, ...patch });
    if (next.voice !== previous.voice) {
      // A different voice needs new audio: stop, and forget the audio prepared so far.
      speechTurn += 1;
      silence();
      set({
        voice: next,
        currentMessage: null,
        loading: false,
        messages: get().messages.map((message) => {
          message.audioPlayer = null;
          message.visemes = [];
          message.mouth = null;
          return message;
        }),
      });
      return;
    }
    set({ voice: next });
    applyVoiceSettings(activePlayer, next);
  },

  classroom: "default",
  setClassroom: (classroom) => set({ classroom }),

  loading: false,
  furigana: false,
  setFurigana: (furigana) => set({ furigana }),

  english: true,
  setEnglish: (english) => set({ english }),

  speech: "simple",
  setSpeech: (speech) => set({ speech }),

  // ------------------------------------------------
  // 🚀 Ask AI (UNCHANGED)
  // ------------------------------------------------
  askAI: async (question) => {
    if (!question) return;

    const message = { question, id: get().messages.length };
    set({ loading: true });

    try {
      const speechLevel = get().speech;

      const res = await apiFetch(
        `${FLASK_BASE_URL}/api/ai?question=${encodeURIComponent(question)}&speech=${speechLevel}`,
        { headers: { "Accept": "application/json" } }
      );

      if (!res.ok) {
        message.answer = { text: "Sorry, I had a problem thinking. Please try again!" };
        set({ loading: false, currentMessage: message, messages: [...get().messages, message] });
        get().playMessage(message);
        return;
      }

      const data = await res.json();
      message.answer = data;
      message.speech = speechLevel;

      set({
        currentMessage: message,
        messages: [...get().messages, message],
        loading: false,
      });

      get().playMessage(message);
    } catch (err) {
      console.error("AI Request Error:", err);
      set({ loading: false });
    }
  },

  // ------------------------------------------------
  // 🗣️ Play Message (UNCHANGED)
  // ------------------------------------------------
  playMessage: async (message) => {
    const turn = ++speechTurn;
    silence();
    set({ currentMessage: message });

    if (!message.audioPlayer) {
      set({ loading: true });

      try {
        const textToSpeak = message.answer.text
          ? message.answer.text
          : message.answer.japanese.map((word) => word.word).join(" ");
        const gender = voiceGender(get().teacher, get().voice);

        // Fixed lesson lines: pre-generated audio with real lip-sync data, no server call.
        const cached = await findLessonAudio(textToSpeak, 'en', gender);
        let audioUrl;
        let visemes = [];
        let mouth = null;
        let speechResponse = null;

        if (cached) {
          audioUrl = cached.url;
          visemes = await loadVisemes(cached.visemesUrl);
        } else {
          // Live AI answers: ask the server for speech.
          const audioRes = await apiFetch(
            `${FLASK_BASE_URL}/api/tts?teacher=${get().teacher}&voice=${gender}&text=${encodeURIComponent(textToSpeak)}`,
            { headers: { "Accept": "audio/mpeg" } }
          );

          if (!audioRes.ok) {
            if (turn === speechTurn) set({ loading: false, currentMessage: null });
            return;
          }
          speechResponse = audioRes;

          try {
            visemes = JSON.parse(audioRes.headers.get("Visemes") || "[]");
          } catch {
            visemes = [];
          }

          const audioBlob = await audioRes.blob();
          audioUrl = URL.createObjectURL(audioBlob);
          // No lip-sync data from the server (Vercel): move the mouth with the loudness of the voice.
          if (!visemes.length) mouth = await loudnessEnvelope(audioBlob);
        }

        const audioPlayer = applyPlaybackRate(new Audio(audioUrl), speechResponse);
        audioPlayer.voiceGender = gender;

        message.visemes = visemes;
        message.mouth = mouth;
        message.audioPlayer = audioPlayer;

        audioPlayer.onended = () => {
          if (activePlayer === audioPlayer) activePlayer = null;
          if (get().currentMessage === message) set({ currentMessage: null });
        };

        // Something newer started (or Stop was pressed) while this was being prepared: keep the
        // audio for later, but do not play it now.
        if (turn !== speechTurn) return;

        set({
          loading: false,
          messages: get().messages.map((m) => (m.id === message.id ? message : m)),
        });
      } catch {
        if (turn === speechTurn) set({ loading: false, currentMessage: null });
        return;
      }
    }

    if (message.audioPlayer && turn === speechTurn) {
      silence();
      activePlayer = applyVoiceSettings(message.audioPlayer, get().voice);
      message.audioPlayer.currentTime = 0;
      message.audioPlayer.play()?.catch?.(() => {
        if (turn === speechTurn) set({ currentMessage: null });
      });
    }
  },

  // ------------------------------------------------
  // 🛑 Stop Message
  // ------------------------------------------------
  stopMessage: (message) => {
    speechTurn += 1;
    silence();
    if (message?.audioPlayer) {
      message.audioPlayer.pause();
      message.audioPlayer.currentTime = 0;
    }
    set({ currentMessage: null, loading: false });
  },

  // ------------------------------------------------
  // 🗣️ Say a given text aloud (used by the /teach page)
  // Resolves when the teacher has finished speaking, or was stopped, or speech failed.
  // ------------------------------------------------
  say: (text) =>
    new Promise((resolve) => {
      if (!text) {
        resolve(false);
        return;
      }
      if (get().currentMessage) {
        get().stopMessage(get().currentMessage);
      }
      const message = {
        id: `say-${Date.now()}`,
        question: "",
        answer: { text, japanese: [{ word: text, reading: "" }], grammarBreakdown: [] },
        speech: "simple",
        audioPlayer: null,
        visemes: [],
      };
      let settled = false;
      const finish = (spoken) => {
        if (settled) return;
        settled = true;
        resolve(spoken);
      };
      // Never leave the lesson waiting if the sound cannot play.
      setTimeout(() => finish(false), 45000);
      get()
        .playMessage(message)
        .then(() => {
          const player = message.audioPlayer;
          // No audio, or something newer took over before this one could start.
          if (!player || get().currentMessage !== message) {
            finish(false);
            return;
          }
          player.addEventListener("ended", () => finish(true), { once: true });
          player.addEventListener("pause", () => finish(false), { once: true });
          player.addEventListener("error", () => finish(false), { once: true });
        })
        .catch(() => finish(false));
    }),

  // ------------------------------------------------
  // 📚 Play Predefined Lesson (UNCHANGED)
  // ------------------------------------------------
  playPredefinedLesson: (lessonKey) => {
    const text = predefinedLessons[lessonKey];
    if (!text) return;

    if (get().currentMessage) {
      get().stopMessage(get().currentMessage);
    }

    const message = {
      id: lessonKey + Date.now(),
      question: `Play lesson: ${lessonKey}`,
      answer: {
        text,
        japanese: [{ word: text, reading: "" }],
        grammarBreakdown: [],
      },
      speech: "simple",
      audioPlayer: null,
      visemes: [],
    };

    get().playMessage(message);
  },
}));
