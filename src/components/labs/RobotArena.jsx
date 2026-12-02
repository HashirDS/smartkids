import { useEffect, useMemo, useRef, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { Canvas, useFrame } from '@react-three/fiber';
import { OrbitControls } from '@react-three/drei';
import { MathUtils } from 'three';
import {
  COMMANDS, DIRECTIONS, LEVELS, MAX_PROGRAM, runProgram, sensorDistance, shortestProgram, step,
} from './arenaLogic.js';

// 3D Robot Arena: drive a robot to the star, or build a program from blocks and run it.
// Everything is drawn from simple shapes, so there are no 3D files to download.
// The rules (moves, walls, sensor, levels) are in arenaLogic.js.

const STEP_MS = 520;
const cellToWorld = (level, x, z) => [x - (level.size - 1) / 2, 0, z - (level.size - 1) / 2];

// ---------- 3D pieces ----------

const Floor = ({ level }) => {
  const tiles = [];
  for (let z = 0; z < level.size; z += 1) {
    for (let x = 0; x < level.size; x += 1) {
      if (level.walls.has(`${x},${z}`)) continue;
      const [wx, , wz] = cellToWorld(level, x, z);
      tiles.push(
        <mesh key={`${x},${z}`} position={[wx, -0.05, wz]} receiveShadow>
          <boxGeometry args={[0.96, 0.1, 0.96]} />
          <meshStandardMaterial color={(x + z) % 2 ? '#DFF3FF' : '#FFFFFF'} />
        </mesh>,
      );
    }
  }
  return <group>{tiles}</group>;
};

const Walls = ({ level }) => (
  <group>
    {[...level.walls].map((key) => {
      const [x, z] = key.split(',').map(Number);
      const [wx, , wz] = cellToWorld(level, x, z);
      return (
        <mesh key={key} position={[wx, 0.35, wz]} castShadow receiveShadow>
          <boxGeometry args={[0.96, 0.8, 0.96]} />
          <meshStandardMaterial color="#FF8A3D" />
        </mesh>
      );
    })}
  </group>
);

const Goal = ({ level, won }) => {
  const ref = useRef();
  const [wx, , wz] = cellToWorld(level, level.goal.x, level.goal.z);
  useFrame((state, delta) => {
    if (!ref.current) return;
    ref.current.rotation.y += delta * (won ? 6 : 1.5);
    ref.current.position.y = 0.55 + Math.sin(state.clock.elapsedTime * 2.5) * 0.08;
  });
  return (
    <group position={[wx, 0, wz]}>
      <mesh position={[0, 0.01, 0]} rotation={[-Math.PI / 2, 0, 0]}>
        <circleGeometry args={[0.4, 32]} />
        <meshStandardMaterial color="#FFE066" />
      </mesh>
      <mesh ref={ref} position={[0, 0.55, 0]} castShadow>
        <octahedronGeometry args={[0.28, 0]} />
        <meshStandardMaterial color="#FFC400" emissive="#FF9900" emissiveIntensity={won ? 1.2 : 0.5} />
      </mesh>
    </group>
  );
};

// `turns` counts quarter turns to the right since the level started, so the robot always
// rotates the short way (a left turn after a right turn does not spin all the way round).
const Robot = ({ level, robot, turns, bump, sensor }) => {
  const group = useRef();
  const target = cellToWorld(level, robot.x, robot.z);
  const targetAngle = -(level.start.dir + turns) * (Math.PI / 2);
  const bumpedAt = useRef(0);

  useEffect(() => {
    if (bump) bumpedAt.current = performance.now();
  }, [bump]);

  // Jump straight to the start when the level changes or is reset.
  useEffect(() => {
    if (!group.current) return;
    const [sx, , sz] = cellToWorld(level, level.start.x, level.start.z);
    group.current.position.set(sx, 0, sz);
    group.current.rotation.y = -level.start.dir * (Math.PI / 2);
  }, [level]);

  useFrame((_, delta) => {
    const g = group.current;
    if (!g) return;
    const ease = 1 - Math.exp(-delta * 9);
    g.position.x = MathUtils.lerp(g.position.x, target[0], ease);
    g.position.z = MathUtils.lerp(g.position.z, target[2], ease);
    g.rotation.y = MathUtils.lerp(g.rotation.y, targetAngle, ease);
    const since = performance.now() - bumpedAt.current;
    g.position.y = since < 350 ? Math.abs(Math.sin(since / 40)) * 0.06 : 0;
  });

  const near = sensor === 0;
  const beam = Math.max(0.05, sensor);
  return (
    <group ref={group}>
      {/* body */}
      <mesh position={[0, 0.32, 0]} castShadow>
        <boxGeometry args={[0.52, 0.36, 0.6]} />
        <meshStandardMaterial color="#3B82F6" />
      </mesh>
      {/* head */}
      <mesh position={[0, 0.62, -0.05]} castShadow>
        <boxGeometry args={[0.4, 0.26, 0.36]} />
        <meshStandardMaterial color="#60A5FA" />
      </mesh>
      {/* eyes look the way the robot drives (towards -z) */}
      {[-0.1, 0.1].map((x) => (
        <mesh key={x} position={[x, 0.64, -0.24]}>
          <sphereGeometry args={[0.05, 16, 16]} />
          <meshStandardMaterial color="#FFFFFF" emissive="#FFFFFF" emissiveIntensity={0.4} />
        </mesh>
      ))}
      {/* antenna */}
      <mesh position={[0, 0.84, -0.05]}>
        <cylinderGeometry args={[0.015, 0.015, 0.18, 8]} />
        <meshStandardMaterial color="#1E2A55" />
      </mesh>
      <mesh position={[0, 0.95, -0.05]}>
        <sphereGeometry args={[0.05, 16, 16]} />
        <meshStandardMaterial color={near ? '#EF4444' : '#22C55E'} emissive={near ? '#EF4444' : '#22C55E'} emissiveIntensity={0.9} />
      </mesh>
      {/* wheels */}
      {[-0.3, 0.3].map((x) => (
        <mesh key={x} position={[x, 0.14, 0]} rotation={[0, 0, Math.PI / 2]} castShadow>
          <cylinderGeometry args={[0.14, 0.14, 0.1, 20]} />
          <meshStandardMaterial color="#1E2A55" />
        </mesh>
      ))}
      {/* distance sensor beam: as long as the free space ahead, red when a wall is right in front */}
      <mesh position={[0, 0.3, -0.3 - beam / 2]}>
        <boxGeometry args={[0.05, 0.03, beam]} />
        <meshStandardMaterial color={near ? '#EF4444' : '#22C55E'} transparent opacity={0.65} emissive={near ? '#EF4444' : '#22C55E'} emissiveIntensity={0.6} />
      </mesh>
    </group>
  );
};

const Scene = ({ level, robot, turns, bump, sensor, won }) => (
  <Canvas shadows camera={{ position: [0, level.size * 1.15, level.size * 0.95], fov: 45 }} dpr={[1, 2]}>
    <color attach="background" args={['#BFE8FF']} />
    <ambientLight intensity={0.9} />
    <directionalLight position={[4, 8, 5]} intensity={1.4} castShadow shadow-mapSize={[1024, 1024]} />
    <Floor level={level} />
    <Walls level={level} />
    <Goal level={level} won={won} />
    <Robot level={level} robot={robot} turns={turns} bump={bump} sensor={sensor} />
    <OrbitControls
      enablePan={false}
      minDistance={level.size * 0.9}
      maxDistance={level.size * 2.2}
      minPolarAngle={0.15}
      maxPolarAngle={Math.PI / 2.4}
      target={[0, 0, 0]}
    />
  </Canvas>
);

// ---------- page ----------

const Pill = ({ active, children, ...props }) => (
  <button
    type="button"
    className={`rounded-full px-4 py-2 text-sm font-extrabold transition-colors ${active ? 'bg-[#1E2A55] text-white' : 'bg-white text-[#1E2A55]'}`}
    {...props}
  >
    {children}
  </button>
);

const RobotArena = () => {
  const navigate = useNavigate();
  const [levelIndex, setLevelIndex] = useState(0);
  const level = LEVELS[levelIndex];
  const best = useMemo(() => shortestProgram(level).length, [level]);

  const [mode, setMode] = useState('drive');            // 'drive' | 'program'
  const [robot, setRobot] = useState(level.start);
  const [turns, setTurns] = useState(0);
  const [bump, setBump] = useState(0);
  const [moves, setMoves] = useState(0);
  const [program, setProgram] = useState([]);
  const [running, setRunning] = useState(false);
  const [activeIndex, setActiveIndex] = useState(-1);
  const [message, setMessage] = useState(level.hint);
  const [won, setWon] = useState(false);
  const timers = useRef([]);

  const stopTimers = () => {
    timers.current.forEach(clearTimeout);
    timers.current = [];
  };

  const resetRobot = (text) => {
    stopTimers();
    setRobot(level.start);
    setTurns(0);
    setMoves(0);
    setRunning(false);
    setActiveIndex(-1);
    setWon(false);
    setMessage(text ?? level.hint);
  };

  // A new level starts fresh.
  useEffect(() => {
    stopTimers();
    setRobot(level.start);
    setTurns(0);
    setMoves(0);
    setProgram([]);
    setRunning(false);
    setActiveIndex(-1);
    setWon(false);
    setMessage(level.hint);
    return stopTimers;
  }, [level]);

  // Shows one step's result on screen. Returns true when the run should stop.
  const show = (result, command, count) => {
    setRobot(result.robot);
    if (command === 'R') setTurns((t) => t + 1);
    if (command === 'L') setTurns((t) => t - 1);
    setMoves(count);
    if (result.event === 'bumped') {
      setBump((b) => b + 1);
      setMessage('Bump! A wall is in the way. Turn first, or check the sensor.');
      return true;
    }
    if (result.event === 'goal') {
      setWon(true);
      setMessage(count <= best
        ? `You reached the star in ${count} moves. That is the shortest way! 🌟`
        : `You reached the star in ${count} moves. The shortest way is ${best}. Can you beat it?`);
      return true;
    }
    return false;
  };

  const drive = (command) => {
    if (running || won) return;
    const result = step(level, robot, command);
    if (!show(result, command, moves + 1)) setMessage(level.hint);
  };

  const addBlock = (command) => {
    if (running) return;
    if (program.length >= MAX_PROGRAM) {
      setMessage(`A program can have ${MAX_PROGRAM} blocks. Remove one to add another.`);
      return;
    }
    setProgram((p) => [...p, command]);
  };

  const run = () => {
    if (running || !program.length) return;
    resetRobot('Running your program…');
    setRunning(true);
    const { trace, reachedGoal, bumped } = runProgram(level, program);
    trace.forEach((entry, i) => {
      timers.current.push(setTimeout(() => {
        setActiveIndex(entry.index);
        show({ robot: entry.robot, event: entry.event }, entry.command, i + 1);
      }, (i + 1) * STEP_MS));
    });
    timers.current.push(setTimeout(() => {
      setRunning(false);
      setActiveIndex(-1);
      if (!reachedGoal && !bumped) setMessage('The program ended before the star. Add more blocks and run again.');
    }, (trace.length + 1) * STEP_MS));
  };

  const sensor = sensorDistance(level, robot);
  const press = mode === 'drive' ? drive : addBlock;

  return (
    <div className="min-h-screen bg-gradient-to-b from-[#4FC3FF] to-[#DDF4FF] px-3 py-4 sm:px-6">
      <title>AI Tutor | 3D Robot Arena</title>
      <div className="mx-auto max-w-5xl">
        <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
          <button type="button" onClick={() => navigate('/labs')} className="rounded-full bg-white/80 px-4 py-2 text-sm font-bold text-[#1E2A55] hover:bg-white">
            ← Labs
          </button>
          <h1 className="text-2xl font-extrabold text-[#1E2A55] sm:text-3xl">🤖 3D Robot Arena</h1>
        </div>

        <div className="mb-3 flex flex-wrap gap-2" role="group" aria-label="Level">
          {LEVELS.map((l, i) => (
            <Pill key={l.name} active={i === levelIndex} onClick={() => setLevelIndex(i)}>
              {i + 1}. {l.name}
            </Pill>
          ))}
        </div>

        <p className="mb-3 rounded-2xl bg-white px-4 py-2.5 text-base font-bold text-[#1E2A55] shadow" role="status" aria-live="polite">
          {message}
        </p>

        <div className="grid gap-4 lg:grid-cols-5">
          <div className="lg:col-span-3">
            <div className="relative h-[40vh] min-h-[260px] overflow-hidden rounded-3xl bg-[#BFE8FF] shadow-lg lg:h-[62vh]">
              <Scene level={level} robot={robot} turns={turns} bump={bump} sensor={sensor} won={won} />
              {/* Readings sit on top of the 3D view so the robot and the buttons fit on one phone screen. */}
              <div className="pointer-events-none absolute bottom-2 left-2 right-2 flex flex-wrap justify-center gap-2 text-sm font-extrabold">
                <span className={`rounded-full bg-white/90 px-3 py-1 ${sensor === 0 ? 'text-red-600' : 'text-green-700'}`}>
                  Sensor: {sensor === 0 ? 'Wall!' : `${sensor} free`}
                </span>
                <span className="rounded-full bg-white/90 px-3 py-1 text-[#1E2A55]">Facing {DIRECTIONS[robot.dir].name}</span>
                <span className="rounded-full bg-white/90 px-3 py-1 text-[#1E2A55]">Moves {moves} (best {best})</span>
              </div>
            </div>
            <p className="mt-2 text-center text-xs font-semibold text-[#1E2A55]/70">Drag to look around. Pinch or scroll to zoom.</p>
          </div>

          <div className="space-y-3 lg:col-span-2">
            <div className="rounded-3xl bg-white p-4 shadow">
              <div className="mb-3 flex gap-2" role="group" aria-label="Mode">
                <Pill active={mode === 'drive'} onClick={() => { setMode('drive'); resetRobot(); }}>🎮 Drive</Pill>
                <Pill active={mode === 'program'} onClick={() => { setMode('program'); resetRobot(); }}>🧩 Program</Pill>
              </div>
              <p className="mb-2 text-sm font-semibold text-[#4A5578]">
                {mode === 'drive'
                  ? 'Press a button and the robot moves right away.'
                  : 'Press the buttons to add blocks, then press Run.'}
              </p>
              <div className="grid grid-cols-3 gap-2">
                {['L', 'F', 'R'].map((command) => (
                  <button
                    key={command}
                    type="button"
                    disabled={running || (mode === 'drive' && won)}
                    onClick={() => press(command)}
                    className="rounded-2xl bg-[#3B82F6] px-2 py-3 text-sm font-extrabold text-white shadow-[0_4px_0_#1D4ED8] disabled:opacity-50"
                  >
                    <span className="block text-2xl" aria-hidden="true">{COMMANDS[command].icon}</span>
                    {COMMANDS[command].label}
                  </button>
                ))}
              </div>

              {mode === 'program' && (
                <div className="mt-3">
                  <div className="min-h-[56px] rounded-2xl bg-[#EEF2FF] p-2">
                    {program.length === 0 ? (
                      <p className="p-2 text-sm font-semibold text-[#4A5578]">Your program is empty.</p>
                    ) : (
                      <ol className="flex flex-wrap gap-1.5">
                        {program.map((command, i) => (
                          <li key={i}>
                            <button
                              type="button"
                              disabled={running}
                              title="Remove this block"
                              aria-label={`Block ${i + 1}: ${COMMANDS[command].label}. Press to remove.`}
                              onClick={() => setProgram((p) => p.filter((_, j) => j !== i))}
                              className={`rounded-xl px-2 py-1 text-lg ${i === activeIndex ? 'bg-[#FFC400] ring-2 ring-[#1E2A55]' : 'bg-white'}`}
                            >
                              {COMMANDS[command].icon}
                            </button>
                          </li>
                        ))}
                      </ol>
                    )}
                  </div>
                  <p className="mt-1 text-xs font-semibold text-[#4A5578]">{program.length} of {MAX_PROGRAM} blocks. Press a block to remove it.</p>
                  <div className="mt-2 flex flex-wrap gap-2">
                    <button type="button" disabled={running || !program.length} onClick={run} className="rounded-full bg-[#2EC26A] px-5 py-2 text-sm font-extrabold text-white shadow-[0_4px_0_#1B8A4A] disabled:opacity-50">
                      ▶ Run
                    </button>
                    <button type="button" disabled={running || !program.length} onClick={() => setProgram([])} className="rounded-full bg-[#EEF2FF] px-4 py-2 text-sm font-bold text-[#1E2A55] disabled:opacity-50">
                      Clear
                    </button>
                  </div>
                </div>
              )}

              <div className="mt-3 flex flex-wrap gap-2">
                <button type="button" onClick={() => resetRobot()} className="rounded-full bg-[#EEF2FF] px-4 py-2 text-sm font-bold text-[#1E2A55]">
                  ↺ Back to start
                </button>
                {won && levelIndex + 1 < LEVELS.length && (
                  <button type="button" onClick={() => setLevelIndex(levelIndex + 1)} className="rounded-full bg-[#FF8A3D] px-4 py-2 text-sm font-extrabold text-white shadow-[0_4px_0_#C2410C]">
                    Next level →
                  </button>
                )}
              </div>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
};

export default RobotArena;
