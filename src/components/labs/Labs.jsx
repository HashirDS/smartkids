import { useNavigate } from 'react-router-dom';
import AILab from './AILab.jsx';
import RoboticsLab from './RoboticsLab.jsx';

// Hands-on labs brought over from the AI & Robotics 360 site. They run fully in the browser:
// nothing is sent to the server and nothing is saved.

const HOME_BY_ROLE = {
  child: '/child-dashboard',
  teacher: '/teacher-dashboard',
  principal: '/school',
  admin: '/admin-dashboard',
};

const LABS = [
  {
    to: '/labs/arena',
    icon: '🕹️',
    title: '3D Robot Arena',
    text: 'Drive a 3D robot to the star, then write a program of blocks and watch the robot run it.',
    color: 'from-orange-500 to-pink-500',
  },
  {
    to: '/labs/robotics',
    icon: '🤖',
    title: 'Robotics Lab',
    text: 'Read a block program, drive a robot around a grid, and find the shortest road between cities.',
    color: 'from-emerald-500 to-sky-500',
  },
  {
    to: '/labs/ai',
    icon: '🧪',
    title: 'AI Lab',
    text: 'Teach a computer to tell cats, dogs and robots apart, explore data and language, and watch a neural network work.',
    color: 'from-indigo-600 to-fuchsia-600',
  },
];

// The lab pages were written for a site with its own navigation and sign-in. Here every lab
// route is already behind login, so "require sign-in" always passes and "home" is the labs list.
const allowAlways = () => true;

export const RoboticsLabPage = () => {
  const navigate = useNavigate();
  return <RoboticsLab onNavigate={() => navigate('/labs')} onRequireAuth={allowAlways} />;
};

export const AILabPage = () => {
  const navigate = useNavigate();
  return <AILab onNavigate={() => navigate('/labs')} onRequireAuth={allowAlways} />;
};

const Labs = () => {
  const navigate = useNavigate();
  const home = HOME_BY_ROLE[localStorage.getItem('user_type')] || '/';

  return (
    <div className="min-h-screen bg-gradient-to-b from-[#4FC3FF] to-[#DDF4FF] px-4 py-8">
      <div className="mx-auto max-w-4xl">
        <button
          type="button"
          onClick={() => navigate(home)}
          className="mb-6 rounded-full bg-white/80 px-4 py-2 text-sm font-bold text-[#1E2A55] hover:bg-white"
        >
          ← Back
        </button>
        <h1 className="mb-2 text-3xl font-extrabold text-[#1E2A55] sm:text-4xl">🔬 Labs</h1>
        <p className="mb-8 text-lg font-semibold text-[#1E2A55]/80">
          Try things out yourself. These labs are best for older children, or with a teacher.
        </p>
        <div className="grid grid-cols-1 gap-6 sm:grid-cols-2 lg:grid-cols-3">
          {LABS.map((lab) => (
            <button
              key={lab.to}
              type="button"
              onClick={() => navigate(lab.to)}
              className={`rounded-3xl bg-gradient-to-br ${lab.color} p-6 text-left text-white shadow-lg transition-transform hover:scale-[1.02] focus:outline-none focus-visible:ring-4 focus-visible:ring-white`}
            >
              <div className="mb-3 text-5xl" aria-hidden="true">{lab.icon}</div>
              <h2 className="mb-2 text-2xl font-extrabold">{lab.title}</h2>
              <p className="text-base font-medium text-white/90">{lab.text}</p>
              <span className="mt-4 inline-block rounded-full bg-white/20 px-4 py-2 text-sm font-bold">Open lab →</span>
            </button>
          ))}
        </div>
      </div>
    </div>
  );
};

export default Labs;
