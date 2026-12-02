import { useProgress } from "@react-three/drei";
import { useEffect, useState } from "react";

// Full-screen loading screen for the 3D classroom, with a progress bar.
// `ready` turns true when the scene is drawn; the screen only shows for the first load,
// later model switches happen behind the scene.
export const ClassroomLoader = ({ ready }) => {
  const { progress } = useProgress();
  const [done, setDone] = useState(false);

  useEffect(() => {
    if (!ready) return undefined;
    const id = setTimeout(() => setDone(true), 250);
    return () => clearTimeout(id);
  }, [ready]);

  if (done) return null;
  const percent = ready ? 100 : Math.min(99, Math.round(progress));

  return (
    <div
      role="status"
      aria-live="polite"
      className="fixed inset-0 z-50 flex flex-col items-center justify-center gap-5 bg-gradient-to-b from-[#4FC3FF] to-[#DDF4FF] p-6 text-center"
    >
      <div className="text-6xl animate-bounce" aria-hidden="true">🏫</div>
      <p className="text-2xl font-extrabold text-[#1E2A55]">Getting your classroom ready…</p>
      <div
        className="h-4 w-64 max-w-full overflow-hidden rounded-full bg-white/70"
        role="progressbar"
        aria-valuemin={0}
        aria-valuemax={100}
        aria-valuenow={percent}
      >
        <div className="h-full rounded-full bg-[#FF8A3D] transition-all duration-300" style={{ width: `${percent}%` }} />
      </div>
      <p className="text-lg font-bold text-[#1E2A55]">{percent}%</p>
    </div>
  );
};

export default ClassroomLoader;
