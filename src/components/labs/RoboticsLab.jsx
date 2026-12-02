// Ported from the AI & Robotics 360 site (src/pages/RoboticsLab.tsx), TypeScript types removed.
// Runs fully in the browser: no server calls. `onRequireAuth` is kept so the logic matches the
// original; in this app the route is already behind login, so it always returns true.
import { useState, useEffect, useRef } from "react";
const GRID = 12;
const obstacles = [[2, 3], [5, 7], [8, 2], [3, 9], [7, 5], [10, 8]];
const goalPos = { x: 3, y: 10 };
const isObstacle = (x, y) => obstacles.some(([ox, oy]) => ox === x && oy === y);
const MOVES = [[1, 0], [-1, 0], [0, 1], [0, -1]];
// Next cell on a shortest obstacle-free route to the goal (breadth-first search from the goal),
// or null when the robot is already there or no route exists.
const nextStepToGoal = (from) => {
    const dist = Array.from({ length: GRID }, () => Array(GRID).fill(-1));
    dist[goalPos.y][goalPos.x] = 0;
    const queue = [[goalPos.x, goalPos.y]];
    while (queue.length) {
        const [x, y] = queue.shift();
        for (const [dx, dy] of MOVES) {
            const nx = x + dx;
            const ny = y + dy;
            if (nx < 0 || ny < 0 || nx >= GRID || ny >= GRID || isObstacle(nx, ny) || dist[ny][nx] !== -1)
                continue;
            dist[ny][nx] = dist[y][x] + 1;
            queue.push([nx, ny]);
        }
    }
    const here = dist[from.y][from.x];
    if (here <= 0)
        return null;
    for (const [dx, dy] of MOVES) {
        const nx = from.x + dx;
        const ny = from.y + dy;
        if (nx >= 0 && ny >= 0 && nx < GRID && ny < GRID && dist[ny][nx] === here - 1)
            return { x: nx, y: ny };
    }
    return null;
};
export default function RoboticsLab({ onNavigate, onRequireAuth }) {
    const [labTab, setLabTab] = useState('blockly');
    const [gradeLevel, setGradeLevel] = useState('primary');
    const [selectedBlock, setSelectedBlock] = useState(null);
    const [robotPos, setRobotPos] = useState({ x: 6, y: 6 });
    const [isAutoNav, setIsAutoNav] = useState(false);
    const [eventLog, setEventLog] = useState([]);
    const [runOutput, setRunOutput] = useState(null);
    const [pathFound, setPathFound] = useState(false);
    const [pathStep, setPathStep] = useState(0);
    const [shortestPath, setShortestPath] = useState([]);
    const [shortestDist, setShortestDist] = useState(0);
    const [startNode, setStartNode] = useState('A');
    const [endNode, setEndNode] = useState('C');
    const robotRef = useRef({ x: 6, y: 6 });
    const stepCount = useRef(0);
    const log = (text) => setEventLog(entries => [...entries.slice(-9), text]);
    const placeRobot = (pos, text) => {
        stepCount.current += 1;
        robotRef.current = pos;
        setRobotPos(pos);
        log(`Step ${stepCount.current}: ${text}`);
    };
    const moveRobot = (dx, dy, dir) => {
        const prev = robotRef.current;
        const nx = Math.max(0, Math.min(GRID - 1, prev.x + dx));
        const ny = Math.max(0, Math.min(GRID - 1, prev.y + dy));
        if (isObstacle(nx, ny) || (nx === prev.x && ny === prev.y))
            return;
        placeRobot({ x: nx, y: ny }, `Move ${dir}`);
    };
    // Changed from the original: it walked straight at the goal and stopped forever behind the
    // obstacle at (3,9). The robot now follows the shortest free route and stops at the goal.
    useEffect(() => {
        if (!isAutoNav)
            return undefined;
        const id = setInterval(() => {
            const next = nextStepToGoal(robotRef.current);
            if (!next) {
                setIsAutoNav(false);
                if (robotRef.current.x === goalPos.x && robotRef.current.y === goalPos.y)
                    log('Goal reached!');
                return;
            }
            placeRobot(next, 'Auto-navigate toward goal');
        }, 600);
        return () => clearInterval(id);
    }, [isAutoNav]);
    const nodes = {
        A: { x: 80, y: 80, city: 'Lahore' },
        B: { x: 200, y: 60, city: 'Islamabad' },
        C: { x: 350, y: 220, city: 'Karachi' },
        D: { x: 240, y: 30, city: 'Peshawar' },
        E: { x: 200, y: 200, city: 'Quetta' },
        F: { x: 100, y: 200, city: 'Multan' },
    };
    const edges = [
        ['A', 'B', 4], ['A', 'F', 3], ['B', 'D', 3], ['B', 'C', 6], ['F', 'E', 5], ['F', 'C', 4], ['C', 'E', 2], ['D', 'E', 7],
    ];
    const runDijkstra = (start, end) => {
        const graph = {};
        for (const key of Object.keys(nodes))
            graph[key] = [];
        for (const [a, b, w] of edges) {
            graph[a].push({ to: b, w });
            graph[b].push({ to: a, w });
        }
        const dist = {};
        const prev = {};
        const visited = new Set();
        for (const key of Object.keys(nodes)) {
            dist[key] = Infinity;
            prev[key] = null;
        }
        dist[start] = 0;
        while (visited.size < Object.keys(nodes).length) {
            let u = null;
            let best = Infinity;
            for (const key of Object.keys(nodes)) {
                if (!visited.has(key) && dist[key] < best) {
                    best = dist[key];
                    u = key;
                }
            }
            if (u === null || best === Infinity)
                break;
            visited.add(u);
            if (u === end)
                break;
            for (const { to, w } of graph[u]) {
                if (visited.has(to))
                    continue;
                const alt = dist[u] + w;
                if (alt < dist[to]) {
                    dist[to] = alt;
                    prev[to] = u;
                }
            }
        }
        if (dist[end] === Infinity)
            return { path: [], dist: 0 };
        const path = [];
        let cur = end;
        while (cur) {
            path.unshift(cur);
            cur = prev[cur];
        }
        return { path, dist: dist[end] };
    };
    const findPath = () => {
        if (!onRequireAuth('robotics-lab'))
            return;
        if (startNode === endNode) {
            setShortestPath([startNode]);
            setShortestDist(0);
            setPathFound(true);
            setPathStep(0);
            setTimeout(() => setPathStep(1), 400);
            return;
        }
        const result = runDijkstra(startNode, endNode);
        setShortestPath(result.path);
        setShortestDist(result.dist);
        setPathFound(true);
        setPathStep(0);
        for (let i = 0; i <= result.path.length; i++) {
            setTimeout(() => setPathStep(i), i * 500);
        }
    };
    const isOnPath = (n) => pathFound && shortestPath.slice(0, pathStep + 1).includes(n);
    const isPathEdge = (a, b) => {
        if (!pathFound || shortestPath.length < 2)
            return false;
        for (let i = 0; i < shortestPath.length - 1; i++) {
            const ea = shortestPath[i];
            const eb = shortestPath[i + 1];
            if (((ea === a && eb === b) || (ea === b && eb === a)) && pathStep >= shortestPath.length) {
                return true;
            }
        }
        return false;
    };
    const blockPalette = [
        { label: 'Motion', color: '#1D4ED8' },
        { label: 'Sensors', color: '#059669' },
        { label: 'Control', color: '#D97706' },
        ...(gradeLevel !== 'primary' ? [{ label: 'Sound', color: '#7C3AED' }, { label: 'AI', color: '#DC2626' }] : []),
        ...(gradeLevel === 'senior' ? [{ label: 'Variables', color: '#0EA5E9' }, { label: 'Functions', color: '#4F46E5' }] : []),
    ];
    const codeBlocks = [
        { icon: '▶', text: 'When Start', color: '#D97706' },
        { icon: '🚶', text: 'Move Forward 10 steps', color: '#1D4ED8' },
        { icon: '🔍', text: 'If Obstacle → Turn Right', color: '#059669' },
        { icon: '🔁', text: 'Repeat 3 times', color: '#7C3AED' },
    ];
    return (<div style={{ background: '#F8F9FF', minHeight: '100vh' }}>
      <div style={{ background: 'linear-gradient(135deg,#059669,#0EA5E9)', color: 'white', padding: '24px' }}>
        <div className="max-w-screen-xl mx-auto">
          <div className="flex items-center gap-2 text-sm mb-3" style={{ color: 'rgba(255,255,255,0.6)' }}>
            <button onClick={() => onNavigate('home')} className="hover:text-white">Labs</button>
            <span>/</span>
            <span style={{ color: 'rgba(255,255,255,0.9)' }}>Robotics Lab</span>
          </div>
          <h1 className="text-2xl sm:text-3xl font-extrabold mb-1">Robotics Lab</h1>
          <p className="text-sm mb-4" style={{ color: 'rgba(255,255,255,0.75)' }}>Program, simulate, and plan paths for robots. Switch between block coding, the 2D simulator, and path planning modes.</p>
          <div className="flex flex-wrap gap-2">
            {[['blockly', '🧩 Block Coding'], ['simulator', '🤖 Robot Simulator'], ['pathplanning', '🗺 Path Planning']].map(([tab, label]) => (<button key={tab} onClick={() => setLabTab(tab)} className="px-4 py-2 rounded-lg text-sm font-semibold transition-colors" style={{ background: labTab === tab ? 'white' : 'rgba(255,255,255,0.15)', color: labTab === tab ? '#059669' : 'white' }}>
                {label}
              </button>))}
          </div>
        </div>
      </div>

      <div className="max-w-screen-xl mx-auto px-4 py-8">

        {labTab === 'blockly' && (<div>
            <div className="rounded-xl p-4 mb-5 flex gap-3 items-start" style={{ background: '#FFFBEB', border: '1px solid #FCD34D' }}>
              <span className="text-yellow-500 text-lg flex-shrink-0">💡</span>
              <p className="text-sm" style={{ color: '#78350F' }}>This program is built from coding blocks. Tap a block to look at it, then click <strong>Run Program</strong> to see what the robot does.</p>
            </div>

            <div className="flex flex-wrap items-center gap-2 mb-6">
              <span className="text-sm font-semibold text-slate-700 mr-2">Grade Level:</span>
              {[['primary', 'Primary (Gr 1-5)'], ['middle', 'Middle (Gr 6-8)'], ['senior', 'Senior (Gr 9-12)']].map(([g, label]) => (<button key={g} onClick={() => setGradeLevel(g)} className="px-4 py-2 rounded-lg text-sm font-semibold transition-colors" style={{ background: gradeLevel === g ? '#059669' : 'white', color: gradeLevel === g ? 'white' : '#64748B', border: '1px solid #e2e8f0' }}>
                  {label}
                </button>))}
            </div>
            <div className="grid grid-cols-1 lg:grid-cols-4 gap-6">

              <div className="bg-white rounded-xl border border-slate-200 shadow-sm p-4">
                <h3 className="font-bold text-slate-900 mb-3">Block Palette</h3>
                <div className="space-y-2">
                  {blockPalette.map((b, i) => (<div key={i} className="flex items-center gap-2 px-3 py-2 rounded-lg cursor-pointer hover:opacity-80" style={{ background: b.color + '18' }}>
                      <div className="w-3 h-3 rounded-sm" style={{ background: b.color }}/>
                      <span className="text-sm font-medium text-slate-700">{b.label}</span>
                    </div>))}
                </div>
              </div>

              <div className="lg:col-span-2">
                <div className="bg-white rounded-xl border-2 border-dashed border-slate-200 shadow-sm p-4 min-h-64" style={{ backgroundImage: 'radial-gradient(#e2e8f0 1px, transparent 1px)', backgroundSize: '20px 20px' }}>
                  <div className="text-xs font-semibold text-slate-400 mb-3 uppercase tracking-wider">Visual Coding Canvas</div>
                  <div className="space-y-2">
                    {codeBlocks.map((blk, idx) => (<div key={idx} onClick={() => {
                    if (!onRequireAuth('robotics-lab'))
                        return;
                    setSelectedBlock(selectedBlock === idx ? null : idx);
                }} className="flex items-center gap-3 px-4 py-3 rounded-xl cursor-pointer transition-all" style={{
                    background: blk.color + '18',
                    border: `2px solid ${selectedBlock === idx ? blk.color : 'transparent'}`,
                    outline: selectedBlock === idx ? `2px solid ${blk.color}` : 'none',
                    outlineOffset: 2,
                }}>
                        <span className="text-lg">{blk.icon}</span>
                        <span className="text-sm font-semibold text-slate-700">{blk.text}</span>
                      </div>))}
                  </div>
                  <button onClick={() => {
                if (!onRequireAuth('robotics-lab'))
                    return;
                setRunOutput(['Robot started...', 'Moving forward 10 steps...', 'Obstacle detected — turning right', 'Repeating loop (1/3)', 'Repeating loop (2/3)', 'Repeating loop (3/3)', '✓ Program complete']);
            }} className="mt-4 px-5 py-2.5 rounded-xl font-bold text-sm text-white" style={{ background: '#059669' }}>
                    ▶ Run Program
                  </button>
                </div>
              </div>

              <div className="bg-white rounded-xl border border-slate-200 shadow-sm p-4">
                <h3 className="font-bold text-slate-900 mb-4">Robot Preview</h3>

                <div className="flex justify-center mb-4">
                  <div className="relative">
                    <div style={{ width: 56, height: 8, background: '#475569', borderRadius: 4, margin: '0 auto 2px' }}/>
                    <div style={{ width: 64, height: 64, background: '#1D4ED8', borderRadius: 12, position: 'relative', display: 'flex', flexDirection: 'column', alignItems: 'center', justifyContent: 'center', gap: 8 }}>
                      <div style={{ display: 'flex', gap: 16 }}>
                        <div style={{ width: 10, height: 10, background: 'white', borderRadius: '50%' }}/>
                        <div style={{ width: 10, height: 10, background: 'white', borderRadius: '50%' }}/>
                      </div>
                      <div style={{ width: 24, height: 4, background: 'rgba(255,255,255,0.4)', borderRadius: 2 }}/>
                    </div>
                  </div>
                </div>
                {runOutput && (<div className="rounded-xl p-3" style={{ background: '#0F172A' }}>
                    {runOutput.map((line, i) => (<div key={i} className="text-xs font-mono mb-1" style={{ color: line.startsWith('✓') ? '#86EFAC' : '#94A3B8' }}>{line}</div>))}
                    <button onClick={() => setRunOutput(null)} className="mt-2 text-xs px-2 py-1 rounded" style={{ color: '#64748B', background: '#1E293B' }}>Clear</button>
                  </div>)}
              </div>
            </div>
          </div>)}

        {labTab === 'simulator' && (<div>
            <div className="rounded-xl p-4 mb-5 flex gap-3 items-start" style={{ background: '#EFF6FF', border: '1px solid #BFDBFE' }}>
              <span className="text-blue-500 text-lg flex-shrink-0">ℹ️</span>
              <p className="text-sm" style={{ color: '#1E40AF' }}>Use the arrow buttons to steer the robot, or click <strong>Auto Navigate</strong> to watch it find the goal automatically. Dark cells are obstacles — the robot cannot move through them.</p>
            </div>
          <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
            <div className="lg:col-span-2">
              <div className="bg-white rounded-xl border border-slate-200 shadow-sm p-4">
                <h3 className="font-bold text-slate-900 mb-3">12×12 Grid Simulator</h3>
                <div className="overflow-x-auto">
                <div style={{ display: 'grid', gridTemplateColumns: `repeat(${GRID}, clamp(18px, 3vw, 28px))`, gap: 2 }}>
                  {Array.from({ length: GRID }, (_, row) => Array.from({ length: GRID }, (_, col) => {
                const isRobot = robotPos.x === col && robotPos.y === row;
                const isGoal = goalPos.x === col && goalPos.y === row;
                const isObs = isObstacle(col, row);
                return (<div key={`${row}-${col}`} className="flex items-center justify-center text-xs rounded" style={{
                        width: 'clamp(18px, 3vw, 28px)', height: 'clamp(18px, 3vw, 28px)',
                        background: isRobot ? '#1D4ED8' : isGoal ? '#FFD600' : isObs ? '#334155' : '#F1F5F9',
                        color: isRobot || isObs ? 'white' : '#1E293B',
                        fontSize: 14,
                    }}>
                          {isRobot ? '🤖' : isGoal ? '🌟' : ''}
                        </div>);
            }))}
                </div>
                </div>
              </div>
            </div>
            <div className="space-y-4">
              <div className="bg-white rounded-xl border border-slate-200 shadow-sm p-5">
                <h3 className="font-bold text-slate-900 mb-4">Controls</h3>
                <div className="grid grid-cols-3 gap-2 w-36 mx-auto mb-4">
                  <div />
                  <button onClick={() => {
                if (onRequireAuth('robotics-lab'))
                    moveRobot(0, -1, 'North');
            }} className="w-11 h-11 rounded-lg font-bold text-lg flex items-center justify-center" style={{ background: '#1D4ED8', color: 'white' }}>↑</button>
                  <div />
                  <button onClick={() => {
                if (onRequireAuth('robotics-lab'))
                    moveRobot(-1, 0, 'West');
            }} className="w-11 h-11 rounded-lg font-bold text-lg flex items-center justify-center" style={{ background: '#1D4ED8', color: 'white' }}>←</button>
                  <div className="w-11 h-11 rounded-lg" style={{ background: '#F1F5F9' }}/>
                  <button onClick={() => {
                if (onRequireAuth('robotics-lab'))
                    moveRobot(1, 0, 'East');
            }} className="w-11 h-11 rounded-lg font-bold text-lg flex items-center justify-center" style={{ background: '#1D4ED8', color: 'white' }}>→</button>
                  <div />
                  <button onClick={() => {
                if (onRequireAuth('robotics-lab'))
                    moveRobot(0, 1, 'South');
            }} className="w-11 h-11 rounded-lg font-bold text-lg flex items-center justify-center" style={{ background: '#1D4ED8', color: 'white' }}>↓</button>
                  <div />
                </div>
                <button onClick={() => {
                if (!isAutoNav && !onRequireAuth('robotics-lab'))
                    return;
                setIsAutoNav(!isAutoNav);
            }} className="w-full py-2.5 rounded-xl font-bold text-sm transition-colors" style={{ background: isAutoNav ? '#E8186D' : '#059669', color: 'white' }}>
                  {isAutoNav ? '⏹ Stop Auto-Nav' : '▶ Auto Navigate'}
                </button>
              </div>
              <div className="bg-white rounded-xl border border-slate-200 shadow-sm p-5">
                <h3 className="font-bold text-slate-900 mb-3">Sensors</h3>
                {[
                { dir: 'Front', val: Math.max(0, robotPos.y - (obstacles.find(([ox, oy]) => ox === robotPos.x && oy < robotPos.y)?.[1] ?? -1) - 1) },
                { dir: 'Left', val: Math.max(0, robotPos.x - (obstacles.find(([ox, oy]) => oy === robotPos.y && ox < robotPos.x)?.[0] ?? -1) - 1) },
                { dir: 'Right', val: Math.max(0, (obstacles.find(([ox, oy]) => oy === robotPos.y && ox > robotPos.x)?.[0] ?? GRID) - robotPos.x - 1) },
            ].map(s => (<div key={s.dir} className="flex justify-between text-sm mb-2">
                    <span className="text-slate-600">{s.dir} Distance</span>
                    <span className="font-bold" style={{ color: '#059669' }}>{s.val} cells</span>
                  </div>))}
                <div className="flex justify-between text-sm">
                  <span className="text-slate-600">Position</span>
                  <span className="font-mono text-xs" style={{ color: '#1D4ED8' }}>({robotPos.x},{robotPos.y})</span>
                </div>
              </div>
              <div className="bg-white rounded-xl border border-slate-200 shadow-sm p-5">
                <h3 className="font-bold text-slate-900 mb-2">Event Log</h3>
                <div className="space-y-1">
                  {(eventLog.length === 0 ? ['Ready — use controls to move'] : eventLog.slice(-5)).map((e, i) => (<div key={i} className="text-xs font-mono text-slate-500">{e}</div>))}
                </div>
              </div>
            </div>
          </div>
          </div>)}

        {labTab === 'pathplanning' && (<div>
            <div className="rounded-xl p-4 mb-5 flex gap-3 items-start" style={{ background: '#EFF6FF', border: '1px solid #BFDBFE' }}>
              <span className="text-blue-500 text-lg flex-shrink-0">ℹ️</span>
              <p className="text-sm" style={{ color: '#1E40AF' }}>The algorithm finds the shortest path around obstacles. Dijkstra's algorithm guarantees the optimal route — select a start and end city, then click <strong>Find Shortest Path</strong>.</p>
            </div>
            <div className="bg-white rounded-xl border border-slate-200 shadow-sm p-6 mb-6">
              <h3 className="font-bold text-slate-900 text-lg mb-4">Dijkstra Path Planner — Pakistan Cities</h3>
              <div className="flex flex-col lg:flex-row gap-8 items-start">
                <div className="w-full overflow-hidden lg:w-[480px] lg:flex-shrink-0" style={{ position: 'relative' }}>
                  <svg width="100%" viewBox="0 0 480 300" style={{ border: '1px solid #e2e8f0', borderRadius: 12, background: '#F8F9FF' }}>
                    {edges.map(([a, b, w], i) => {
                const na = nodes[a];
                const nb = nodes[b];
                const onPath = isPathEdge(a, b);
                return (<g key={i}>
                          <line x1={na.x} y1={na.y} x2={nb.x} y2={nb.y} stroke={onPath ? '#F59E0B' : '#CBD5E1'} strokeWidth={onPath ? 3 : 2}/>
                          <text x={(na.x + nb.x) / 2} y={(na.y + nb.y) / 2 - 6} textAnchor="middle" fontSize="11" fill="#64748B" fontWeight="600">{w}</text>
                        </g>);
            })}
                    {Object.entries(nodes).map(([key, n]) => {
                const onP = isOnPath(key);
                return (<g key={key}>
                          <circle cx={n.x} cy={n.y} r={20} fill={onP ? '#F59E0B' : '#1D4ED8'} stroke="white" strokeWidth={3}/>
                          <text x={n.x} y={n.y + 4} textAnchor="middle" fontSize="13" fontWeight="bold" fill="white">{key}</text>
                          <text x={n.x} y={n.y + 36} textAnchor="middle" fontSize="11" fill="#475569" fontWeight="600">{n.city}</text>
                        </g>);
            })}
                  </svg>
                </div>
                <div className="flex-1 space-y-4">
                  <div className="grid grid-cols-2 gap-3">
                    <div>
                      <label className="block text-sm font-semibold text-slate-700 mb-1">Start Node</label>
                      <select value={startNode} onChange={e => { setStartNode(e.target.value); setPathFound(false); }} className="w-full px-3 py-2 rounded-lg border border-slate-200 text-sm bg-white focus:outline-none">
                        {Object.entries(nodes).map(([k, n]) => <option key={k} value={k}>{k} — {n.city}</option>)}
                      </select>
                    </div>
                    <div>
                      <label className="block text-sm font-semibold text-slate-700 mb-1">End Node</label>
                      <select value={endNode} onChange={e => { setEndNode(e.target.value); setPathFound(false); }} className="w-full px-3 py-2 rounded-lg border border-slate-200 text-sm bg-white focus:outline-none">
                        {Object.entries(nodes).map(([k, n]) => <option key={k} value={k}>{k} — {n.city}</option>)}
                      </select>
                    </div>
                  </div>
                  <button onClick={findPath} className="w-full py-3 rounded-xl font-bold text-sm text-white" style={{ background: '#0B1C6B' }}>
                    Find Shortest Path
                  </button>
                  {pathFound && pathStep >= shortestPath.length && (<div className="p-4 rounded-xl border-2" style={{ background: '#FEF3C7', borderColor: '#FCD34D' }}>
                      <div className="font-bold text-sm mb-1" style={{ color: '#92400E' }}>✓ Shortest Path Found</div>
                      <div className="text-sm" style={{ color: '#78350F' }}>
                        {shortestPath.map(k => nodes[k].city).join(' → ')} | Distance: {shortestDist} units
                      </div>
                    </div>)}
                  <div className="p-4 rounded-xl" style={{ background: '#EFF6FF' }}>
                    <div className="text-xs font-semibold text-blue-800 mb-1">💡 How Robots Use This</div>
                    <div className="text-xs text-blue-700">This is how robots plan routes — finding the most efficient path between two points using Dijkstra's algorithm. Robots in warehouses, autonomous cars, and delivery drones all use similar path planning techniques.</div>
                  </div>
                </div>
              </div>
            </div>
          </div>)}
      </div>
    </div>);
}
