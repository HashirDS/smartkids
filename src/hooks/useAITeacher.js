import { create } from 'zustand';
import { API_URL, apiFetch } from '../api';
import { predefinedLessons } from '../data/classroomLessons';
import { voiceForTeacher } from '../data/lessonLines';
import { applyPlaybackRate, findLessonAudio, loadVisemes, loudnessEnvelope } from '../lessonAudio';

const FLASK_BASE_URL = API_URL;

// --- 🛠️ Teachers list (UNCHANGED) ---
export const teachers = ["female", "male", "rpm"];

// ✅ NEW (SAFE): valid TTS voices only
const VALID_TTS_TEACHERS = ["female", "male", "rpm"];


export const useAITeacher = create((set, get) => ({
  messages: [],
  currentMessage: null,

  teacher: teachers[0],

  // 🔘 UPDATED (SAFE, MINIMAL)
  setTeacher: (teacher) => {
    const safeTeacher = VALID_TTS_TEACHERS.includes(teacher)
      ? teacher
      : "female"; // default, safe

    set(() => ({
      teacher: safeTeacher,
      messages: get().messages.map((message) => {
        message.audioPlayer = null;
        message.visemes = [];
        message.mouth = null;
        return message;
      }),
    }));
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
    set({ currentMessage: message });

    if (!message.audioPlayer) {
      set({ loading: true });

      try {
        const textToSpeak = message.answer.text
          ? message.answer.text
          : message.answer.japanese.map((word) => word.word).join(" ");

        // Fixed lesson lines: pre-generated audio with real lip-sync data, no server call.
        const cached = await findLessonAudio(textToSpeak, 'en', voiceForTeacher(get().teacher));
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
            `${FLASK_BASE_URL}/api/tts?teacher=${get().teacher}&text=${encodeURIComponent(textToSpeak)}`,
            { headers: { "Accept": "audio/mpeg" } }
          );

          if (!audioRes.ok) {
            set({ loading: false, currentMessage: null });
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

        message.visemes = visemes;
        message.mouth = mouth;
        message.audioPlayer = audioPlayer;

        audioPlayer.onended = () => set({ currentMessage: null });

        set({
          loading: false,
          messages: get().messages.map((m) => (m.id === message.id ? message : m)),
        });
      } catch {
        set({ loading: false, currentMessage: null });
      }
    }

    if (message.audioPlayer) {
      message.audioPlayer.currentTime = 0;
      message.audioPlayer.play();
    }
  },

  // ------------------------------------------------
  // 🛑 Stop Message (UNCHANGED)
  // ------------------------------------------------
  stopMessage: (message) => {
    if (message.audioPlayer) {
      message.audioPlayer.pause();
      message.audioPlayer.currentTime = 0;
    }
    set({ currentMessage: null });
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
          if (!player) {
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
