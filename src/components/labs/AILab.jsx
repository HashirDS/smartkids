// Ported from the AI & Robotics 360 site (src/pages/AILab.tsx), TypeScript types removed.
// Runs fully in the browser: no server calls. `onRequireAuth` is kept so the logic matches the
// original; in this app the route is already behind login, so it always returns true.
import { useState, useEffect } from 'react';
const LAB_CATALOG = [
    {
        id: 'image-classify',
        icon: '🖼️',
        title: 'Image Classification Lab',
        desc: 'Label training data, train a model, and test its predictions. Understand how supervised learning works.',
        grade: 'Grades 5–12',
        time: '25 min',
        difficulty: 'Beginner',
        slo: 'AIR-05-ML-01',
        color: '#1D4ED8',
    },
    {
        id: 'data-lab',
        icon: '📊',
        title: 'Data Science Lab',
        desc: 'Explore, sort, filter and visualise datasets. Discover patterns and understand why clean data matters.',
        grade: 'Grades 4–12',
        time: '20 min',
        difficulty: 'Beginner',
        slo: 'AIR-04-DATA-01',
        color: '#059669',
    },
];
const DIFF_BADGE = {
    Beginner: 'bg-emerald-900/50 text-emerald-300 border border-emerald-700',
    Intermediate: 'bg-amber-900/50 text-amber-300 border border-amber-700',
    Advanced: 'bg-rose-900/50 text-rose-300 border border-rose-700',
};
export default function AILab({ onNavigate, onRequireAuth }) {
    const [selectedLab, setSelectedLab] = useState(null);
    if (selectedLab === 'image-classify')
        return <ImageClassifyLab onBack={() => setSelectedLab(null)} onRequireAuth={onRequireAuth}/>;
    if (selectedLab === 'data-lab')
        return <DataLab onBack={() => setSelectedLab(null)}/>;
    return (<div className="min-h-screen" style={{ background: '#0A0F1E' }}>
      <div style={{ background: 'linear-gradient(135deg, #0B1C6B 0%, #1a1040 100%)', borderBottom: '1px solid rgba(255,255,255,0.08)' }}>
        <div className="max-w-screen-xl mx-auto px-4 sm:px-6 py-8 sm:py-12">
          <button onClick={() => onNavigate('home')} className="text-blue-400 hover:text-white text-sm mb-4 flex items-center gap-1 transition-colors">
            ← Labs
          </button>
          <div className="flex items-center gap-4 mb-4">
            <div className="w-16 h-16 rounded-2xl flex items-center justify-center text-3xl" style={{ background: 'rgba(232,24,109,0.2)', border: '1px solid rgba(232,24,109,0.4)' }}>
              🧪
            </div>
            <div>
              <h1 className="text-2xl sm:text-4xl font-extrabold text-white" style={{ fontFamily: 'DM Serif Display, serif' }}>
                AI Lab
              </h1>
              <p className="text-blue-300 mt-1">2 Interactive Experiments · Grades 4–12</p>
            </div>
          </div>
          <p className="text-slate-300 max-w-2xl leading-relaxed">
            Browser-based AI experiments with no installation required. Label training data, watch a model learn, and explore a dataset.
          </p>
        </div>
      </div>

      <div className="max-w-screen-xl mx-auto px-4 sm:px-6 py-8 sm:py-12">
        <p className="text-slate-400 mb-8">Choose a lab to start experimenting with AI concepts. Each lab is self-guided and takes 10–30 minutes.</p>
        <h2 className="text-lg font-semibold text-slate-400 uppercase tracking-widest mb-8">Choose a Lab</h2>
        <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
          {LAB_CATALOG.map((lab) => (<div key={lab.id} className="group relative rounded-2xl overflow-hidden cursor-pointer transition-all duration-300" style={{ background: 'linear-gradient(135deg, #111827 0%, #0f172a 100%)', border: '1px solid rgba(255,255,255,0.08)' }} onClick={() => setSelectedLab(lab.id)}>
              <div className="h-1 w-full" style={{ background: lab.color }}/>
              <div className="p-5 sm:p-8">
                <div className="flex items-start justify-between mb-5">
                  <div className="w-16 h-16 rounded-2xl flex items-center justify-center text-3xl" style={{ background: `${lab.color}22`, border: `1px solid ${lab.color}55` }}>
                    {lab.icon}
                  </div>
                  <span className={`text-xs font-bold px-3 py-1 rounded-full ${DIFF_BADGE[lab.difficulty]}`}>
                    {lab.difficulty}
                  </span>
                </div>
                <h3 className="text-xl font-bold text-white mb-2">{lab.title}</h3>
                <p className="text-slate-400 text-sm leading-relaxed mb-6">{lab.desc}</p>
                <div className="flex items-center gap-4 text-xs text-slate-500 mb-6">
                  <span>📚 {lab.grade}</span>
                  <span>⏱ {lab.time}</span>
                  <span className="font-mono" style={{ color: lab.color }}>{lab.slo}</span>
                </div>
                <button onClick={() => setSelectedLab(lab.id)} className="w-full py-3 rounded-xl font-bold text-white text-sm transition-all duration-200 hover:brightness-110" style={{ background: lab.color }}>
                  Enter Lab →
                </button>
              </div>
            </div>))}
        </div>
      </div>
    </div>);
}
function LabShell({ onBack, title, slo, grade, difficulty, time, accentColor, children, }) {
    return (<div className="min-h-screen flex flex-col" style={{ background: '#070D1C' }}>
      <div className="sticky top-0 z-20 flex items-center justify-between px-4 sm:px-6 py-3 gap-2" style={{ background: '#0B1428', borderBottom: '1px solid rgba(255,255,255,0.08)' }}>
        <div className="flex items-center gap-3 min-w-0">
          <button onClick={onBack} className="flex items-center gap-2 text-slate-400 hover:text-white text-sm transition-colors whitespace-nowrap flex-shrink-0">
            ← All Labs
          </button>
          <div className="w-px h-5 bg-slate-700 flex-shrink-0"/>
          <span className="font-bold text-white text-sm truncate">{title}</span>
        </div>
        <div className="hidden sm:flex items-center gap-3 text-xs flex-shrink-0">
          <span className="font-mono px-2 py-1 rounded" style={{ background: `${accentColor}22`, color: accentColor }}>{slo}</span>
          <span className="text-slate-400">{grade} · {difficulty} · {time}</span>
        </div>
      </div>
      <div className="flex-1">{children}</div>
    </div>);
}
const TEST_CARDS = [
    { id: 't1', label: 'Test Cat A', emoji: '🐱', correct: 'Cat', predictions: { Cat: 89, Dog: 8, Robot: 3 } },
    { id: 't2', label: 'Test Cat B', emoji: '🐱', correct: 'Cat', predictions: { Cat: 94, Dog: 5, Robot: 1 } },
    { id: 't3', label: 'Test Dog A', emoji: '🐶', correct: 'Dog', predictions: { Cat: 7, Dog: 88, Robot: 5 } },
    { id: 't4', label: 'Test Dog B', emoji: '🐶', correct: 'Dog', predictions: { Cat: 11, Dog: 79, Robot: 10 } },
    { id: 't5', label: 'Test Robot A', emoji: '🤖', correct: 'Robot', predictions: { Cat: 3, Dog: 6, Robot: 91 } },
    { id: 't6', label: 'Test Robot B', emoji: '🤖', correct: 'Robot', predictions: { Cat: 6, Dog: 9, Robot: 85 } },
];
const TRAIN_CARDS = [
    { id: 'c1', category: 'Cat', emoji: '🐱', bg: '#1e3a5f' },
    { id: 'c2', category: 'Cat', emoji: '🐱', bg: '#1a3550' },
    { id: 'c3', category: 'Cat', emoji: '🐱', bg: '#162d45' },
    { id: 'd1', category: 'Dog', emoji: '🐶', bg: '#3b1f12' },
    { id: 'd2', category: 'Dog', emoji: '🐶', bg: '#2e1a0e' },
    { id: 'd3', category: 'Dog', emoji: '🐶', bg: '#261509' },
    { id: 'r1', category: 'Robot', emoji: '🤖', bg: '#1a2e1a' },
    { id: 'r2', category: 'Robot', emoji: '🤖', bg: '#162614' },
    { id: 'r3', category: 'Robot', emoji: '🤖', bg: '#122010' },
];
function ImageClassifyLab({ onBack, onRequireAuth }) {
    const [phase, setPhase] = useState('collect');
    const [epoch, setEpoch] = useState(0);
    const [trainDone, setTrainDone] = useState(false);
    const [selectedTest, setSelectedTest] = useState(null);
    const [score, setScore] = useState(0);
    const [tested, setTested] = useState(new Set());
    const trainStats = [
        { epoch: 1, acc: 45, loss: 1.2, pct: 33 },
        { epoch: 2, acc: 72, loss: 0.6, pct: 66 },
        { epoch: 3, acc: 91, loss: 0.18, pct: 100 },
    ];
    useEffect(() => {
        if (phase !== 'train')
            return;
        setEpoch(0);
        setTrainDone(false);
        const t1 = setTimeout(() => setEpoch(1), 600);
        const t2 = setTimeout(() => setEpoch(2), 1400);
        const t3 = setTimeout(() => setEpoch(3), 2200);
        const t4 = setTimeout(() => setTrainDone(true), 2800);
        return () => { clearTimeout(t1); clearTimeout(t2); clearTimeout(t3); clearTimeout(t4); };
    }, [phase]);
    const catColors = { Cat: '#1D4ED8', Dog: '#D97706', Robot: '#059669' };
    const handleTestSelect = (id) => {
        if (!onRequireAuth('ai-lab'))
            return;
        const card = TEST_CARDS.find(c => c.id === id);
        if (!tested.has(id)) {
            const pred = Object.entries(card.predictions).sort((a, b) => b[1] - a[1])[0][0];
            if (pred === card.correct)
                setScore(s => s + 1);
            setTested(prev => new Set([...prev, id]));
        }
        setSelectedTest(id);
    };
    const resetLab = () => {
        setPhase('collect');
        setEpoch(0);
        setTrainDone(false);
        setSelectedTest(null);
        setScore(0);
        setTested(new Set());
    };
    const selectedCard = TEST_CARDS.find(c => c.id === selectedTest);
    return (<LabShell onBack={onBack} title="Image Classification Lab" slo="AIR-05-ML-01" grade="Grades 5–12" difficulty="Beginner" time="25 min" accentColor="#1D4ED8">
      <div className="overflow-x-auto border-b" style={{ borderColor: 'rgba(255,255,255,0.08)', background: '#0B1428' }}>
      <div className="flex min-w-max">
        {['collect', 'train', 'predict'].map((p, i) => (<button key={p} onClick={() => {
                if (p === 'train' && phase === 'collect')
                    return;
                if (p === 'predict' && !trainDone)
                    return;
                if ((p === 'train' || p === 'predict') && !onRequireAuth('ai-lab'))
                    return;
                setPhase(p);
            }} className={`px-6 py-3 text-sm font-semibold transition-colors relative ${phase === p ? 'text-white' : 'text-slate-500 hover:text-slate-300'}`}>
            <span className="mr-2 text-xs w-5 h-5 inline-flex items-center justify-center rounded-full font-bold" style={{ background: phase === p ? '#1D4ED8' : '#1e293b', color: 'white' }}>
              {i + 1}
            </span>
            {p === 'collect' ? 'Collect Data' : p === 'train' ? 'Train Model' : 'Test Model'}
            {phase === p && <div className="absolute bottom-0 left-0 right-0 h-0.5 bg-blue-500"/>}
          </button>))}
      </div>
      </div>

      <div className="max-w-screen-xl mx-auto px-4 sm:px-6 py-8">
        {phase === 'collect' && (<div>
            <h2 className="text-2xl font-bold text-white mb-2">Collect Training Data</h2>
            <p className="text-slate-400 mb-4">We need labelled examples for each category so the model can learn patterns.</p>
            <div className="rounded-xl p-4 mb-6 flex gap-3 items-start" style={{ background: 'rgba(14,165,233,0.1)', border: '1px solid rgba(14,165,233,0.3)' }}>
              <span className="text-sky-400 text-lg flex-shrink-0">ℹ️</span>
              <div className="text-sky-300 text-sm space-y-1">
                <p><strong>Step 1:</strong> Collect training images by clicking the category buttons.</p>
                <p><strong>Step 2:</strong> Train your model — the AI learns patterns from your labelled examples.</p>
                <p><strong>Step 3:</strong> Test with new images to see how accurately the model predicts.</p>
              </div>
            </div>
            <div className="grid grid-cols-1 md:grid-cols-3 gap-6 mb-8">
              {['Cat', 'Dog', 'Robot'].map(cat => {
                const cards = TRAIN_CARDS.filter(c => c.category === cat);
                const color = catColors[cat];
                const icon = cat === 'Cat' ? '🐱' : cat === 'Dog' ? '🐶' : '🤖';
                return (<div key={cat} className="rounded-2xl p-5" style={{ background: '#111827', border: '1px solid rgba(255,255,255,0.07)' }}>
                    <div className="flex items-center justify-between mb-4">
                      <h3 className="font-bold text-white">{icon} {cat}</h3>
                      <span className="text-xs font-bold px-2 py-0.5 rounded-full" style={{ background: `${color}22`, color }}>3/3</span>
                    </div>
                    <div className="grid grid-cols-3 gap-2">
                      {cards.map((card, idx) => (<div key={card.id} className="aspect-square rounded-xl flex flex-col items-center justify-center gap-1" style={{ background: card.bg, border: `1px solid ${color}33` }}>
                          <span className="text-2xl">{card.emoji}</span>
                          <span className="text-xs text-slate-400">Ex {idx + 1}</span>
                        </div>))}
                    </div>
                    <div className="mt-3 flex items-center gap-2">
                      <div className="flex-1 h-1.5 rounded-full bg-slate-800 overflow-hidden">
                        <div className="h-full rounded-full" style={{ width: '100%', background: color }}/>
                      </div>
                      <span className="text-xs text-slate-400">3/3</span>
                    </div>
                  </div>);
            })}
            </div>
            <div className="rounded-xl p-4 mb-6 flex items-center gap-3" style={{ background: 'rgba(16,185,129,0.1)', border: '1px solid rgba(16,185,129,0.3)' }}>
              <span className="text-emerald-400 text-lg">✓</span>
              <span className="text-emerald-300 font-semibold">9 training samples collected — Ready to train!</span>
            </div>
            <button onClick={() => {
                if (!onRequireAuth('ai-lab'))
                    return;
                setPhase('train');
            }} className="px-8 py-3 rounded-xl font-bold text-white transition-all hover:brightness-110" style={{ background: '#1D4ED8' }}>
              Train Model →
            </button>
          </div>)}

        {phase === 'train' && (<div className="max-w-2xl">
            <h2 className="text-2xl font-bold text-white mb-2">Training the Model</h2>
            <p className="text-slate-400 mb-8">The AI is learning patterns from your labelled examples across multiple training epochs.</p>
            <div className="space-y-4 mb-8">
              {trainStats.map((s, i) => (<div key={s.epoch} className="rounded-xl p-5" style={{ background: '#111827', border: '1px solid rgba(255,255,255,0.07)' }}>
                  <div className="flex items-center justify-between mb-3">
                    <span className="font-semibold text-white">Epoch {s.epoch}</span>
                    <div className="flex gap-4 text-sm">
                      <span className="text-slate-400">Accuracy: <span className="text-emerald-400 font-bold">{epoch > i ? `${s.acc}%` : '—'}</span></span>
                      <span className="text-slate-400">Loss: <span className="text-rose-400 font-bold">{epoch > i ? s.loss : '—'}</span></span>
                    </div>
                  </div>
                  <div className="h-3 rounded-full overflow-hidden bg-slate-800">
                    <div className="h-full rounded-full transition-all duration-700" style={{ width: epoch > i ? `${s.pct}%` : '0%', background: 'linear-gradient(90deg, #1D4ED8, #0EA5E9)' }}/>
                  </div>
                </div>))}
            </div>
            {trainDone && (<div className="rounded-2xl p-6 mb-6 text-center" style={{ background: 'rgba(16,185,129,0.1)', border: '1px solid rgba(16,185,129,0.3)' }}>
                <div className="text-4xl mb-2">🎉</div>
                <div className="text-xl font-bold text-emerald-300 mb-1">Training Complete!</div>
                <div className="text-slate-400 text-sm">Final accuracy: <strong className="text-emerald-300">91%</strong> · Final loss: <strong className="text-rose-300">0.18</strong></div>
              </div>)}
            <button onClick={() => {
                if (!onRequireAuth('ai-lab'))
                    return;
                setPhase('predict');
            }} disabled={!trainDone} className="px-8 py-3 rounded-xl font-bold text-white transition-all disabled:opacity-40 disabled:cursor-not-allowed hover:brightness-110" style={{ background: '#1D4ED8' }}>
              Test Model →
            </button>
          </div>)}

        {phase === 'predict' && (<div>
            <div className="flex items-center justify-between mb-6">
              <div>
                <h2 className="text-2xl font-bold text-white mb-1">Test the Model</h2>
                <p className="text-slate-400">Click a test image to see the model's prediction.</p>
              </div>
              <div className="flex items-center gap-4">
                <div className="text-center">
                  <div className="text-3xl font-black text-white">{score} <span className="text-slate-500 text-xl">/ {tested.size}</span></div>
                  <div className="text-xs text-slate-400">correct</div>
                </div>
                <button onClick={resetLab} className="px-4 py-2 rounded-lg text-sm font-semibold text-white" style={{ background: '#374151' }}>Reset Lab</button>
              </div>
            </div>
            <div className="grid grid-cols-1 lg:grid-cols-2 gap-8">
              <div>
                <h3 className="text-sm font-semibold text-slate-400 uppercase tracking-wider mb-4">Test Images</h3>
                <div className="grid grid-cols-3 gap-3">
                  {TEST_CARDS.map(card => {
                const isSelected = selectedTest === card.id;
                const wasTested = tested.has(card.id);
                const pred = Object.entries(card.predictions).sort((a, b) => b[1] - a[1])[0][0];
                const correct = pred === card.correct;
                return (<button key={card.id} onClick={() => handleTestSelect(card.id)} className="aspect-square rounded-xl flex flex-col items-center justify-center gap-2 transition-all relative" style={{
                        background: isSelected ? 'rgba(29,78,216,0.3)' : '#111827',
                        border: isSelected ? '2px solid #3B82F6' : '1px solid rgba(255,255,255,0.07)',
                    }}>
                        <span className="text-3xl">{card.emoji}</span>
                        <span className="text-xs text-slate-400">{card.label}</span>
                        {wasTested && <span className="absolute top-2 right-2 text-sm">{correct ? '✅' : '❌'}</span>}
                      </button>);
            })}
                </div>
              </div>
              <div className="rounded-2xl p-6" style={{ background: '#111827', border: '1px solid rgba(255,255,255,0.07)' }}>
                {selectedCard ? (() => {
                const pred = Object.entries(selectedCard.predictions).sort((a, b) => b[1] - a[1])[0][0];
                const correct = pred === selectedCard.correct;
                return (<div>
                      <div className="text-center mb-6">
                        <div className="text-6xl mb-2">{selectedCard.emoji}</div>
                        <div className="text-lg font-bold text-white">Model Prediction: {pred}</div>
                      </div>
                      <h4 className="text-xs font-bold text-slate-400 uppercase tracking-wider mb-3">Confidence Scores</h4>
                      <div className="space-y-3 mb-6">
                        {Object.entries(selectedCard.predictions).sort((a, b) => b[1] - a[1]).map(([label, pct]) => {
                        const barColor = label === 'Cat' ? '#1D4ED8' : label === 'Dog' ? '#D97706' : '#059669';
                        return (<div key={label} className="flex items-center gap-3">
                              <span className="text-sm text-slate-300 w-16">{label === 'Cat' ? '🐱' : label === 'Dog' ? '🐶' : '🤖'} {label}</span>
                              <div className="flex-1 h-3 rounded-full bg-slate-800 overflow-hidden">
                                <div className="h-full rounded-full transition-all duration-500" style={{ width: `${pct}%`, background: barColor }}/>
                              </div>
                              <span className="text-sm font-bold text-white w-9 text-right">{pct}%</span>
                            </div>);
                    })}
                      </div>
                      <div className="rounded-xl p-4 text-center" style={{ background: correct ? 'rgba(16,185,129,0.1)' : 'rgba(239,68,68,0.1)', border: `1px solid ${correct ? 'rgba(16,185,129,0.3)' : 'rgba(239,68,68,0.3)'}` }}>
                        <span className={`font-bold ${correct ? 'text-emerald-300' : 'text-rose-300'}`}>
                          {correct ? '✓ Correct!' : '✗ Incorrect'} — True label: {selectedCard.correct}
                        </span>
                      </div>
                    </div>);
            })() : (<div className="h-full flex items-center justify-center text-slate-500 text-center" style={{ minHeight: 280 }}>
                    <div><div className="text-4xl mb-3">👆</div><div>Select a test image to see the model's prediction</div></div>
                  </div>)}
              </div>
            </div>
          </div>)}
      </div>
    </LabShell>);
}
const STUDENTS = [
    { name: 'Ahmed', age: 13, grade: 7, studyHours: 2.5, score: 85, subject: 'AI' },
    { name: 'Fatima', age: 12, grade: 6, studyHours: 3.0, score: 92, subject: 'Math' },
    { name: 'Bilal', age: 14, grade: 8, studyHours: 1.5, score: 71, subject: 'Science' },
    { name: 'Sara', age: 12, grade: 6, studyHours: 2.0, score: 78, subject: 'AI' },
    { name: 'Omar', age: 13, grade: 7, studyHours: 'N/A', score: 'N/A', subject: 'Math' },
    { name: 'Layla', age: 14, grade: 8, studyHours: 3.0, score: 89, subject: 'Science' },
    { name: 'Hassan', age: 12, grade: 6, studyHours: 1.0, score: 68, subject: 'AI' },
    { name: 'Noor', age: 13, grade: 7, studyHours: 2.5, score: 'N/A', subject: 'Math' },
];
const CHART_DATA = [
    { hours: '1h', avg: 68 },
    { hours: '1.5h', avg: 71 },
    { hours: '2h', avg: 78 },
    { hours: '2.5h', avg: 85 },
    { hours: '3h', avg: 91 },
];
const DATA_COLS = [
    { key: 'name', label: 'Name' },
    { key: 'age', label: 'Age' },
    { key: 'grade', label: 'Grade' },
    { key: 'studyHours', label: 'Study Hours' },
    { key: 'score', label: 'Score' },
    { key: 'subject', label: 'Subject' },
];
function DataLab({ onBack }) {
    const [tab, setTab] = useState('explore');
    const [sortCol, setSortCol] = useState(null);
    const [sortDir, setSortDir] = useState('asc');
    const [gradeFilter, setGradeFilter] = useState('all');
    const [scoreFilter, setScoreFilter] = useState('all');
    const [studyFilter, setStudyFilter] = useState('all');
    const [hoveredBar, setHoveredBar] = useState(null);
    const handleSort = (col) => {
        if (sortCol === col)
            setSortDir(d => d === 'asc' ? 'desc' : 'asc');
        else {
            setSortCol(col);
            setSortDir('asc');
        }
    };
    const numericMax = (col) => {
        const vals = STUDENTS.map(s => s[col]).filter(v => typeof v === 'number');
        return vals.length ? Math.max(...vals) : -Infinity;
    };
    const isMax = (student, col) => {
        if (typeof student[col] !== 'number')
            return false;
        return student[col] === numericMax(col);
    };
    const sortedStudents = [...STUDENTS].sort((a, b) => {
        if (!sortCol)
            return 0;
        const av = a[sortCol], bv = b[sortCol];
        if (av === 'N/A')
            return 1;
        if (bv === 'N/A')
            return -1;
        const cmp = av < bv ? -1 : 1;
        return sortDir === 'asc' ? cmp : -cmp;
    });
    const filteredStudents = STUDENTS.filter(s => {
        if (gradeFilter !== 'all' && s.grade !== parseInt(gradeFilter))
            return false;
        if (scoreFilter === 'above80' && (typeof s.score !== 'number' || s.score <= 80))
            return false;
        if (scoreFilter === 'above70' && (typeof s.score !== 'number' || s.score <= 70))
            return false;
        if (scoreFilter === 'below70' && (typeof s.score !== 'number' || s.score >= 70))
            return false;
        if (studyFilter === 'more2' && (typeof s.studyHours !== 'number' || s.studyHours <= 2))
            return false;
        if (studyFilter === 'less2' && (typeof s.studyHours !== 'number' || s.studyHours >= 2))
            return false;
        return true;
    });
    const renderTable = (data, sortable = false) => (<div className="overflow-x-auto rounded-xl border" style={{ borderColor: 'rgba(255,255,255,0.08)' }}>
      <table className="w-full text-sm">
        <thead>
          <tr style={{ background: '#1e293b' }}>
            {DATA_COLS.map(col => (<th key={col.key} className={`px-4 py-3 text-left text-xs font-bold text-slate-400 uppercase tracking-wider ${sortable ? 'cursor-pointer hover:text-white' : ''}`} onClick={() => sortable && handleSort(col.key)}>
                {col.label}{sortable && sortCol === col.key ? (sortDir === 'asc' ? ' ↑' : ' ↓') : ''}
              </th>))}
          </tr>
        </thead>
        <tbody>
          {data.map((s, i) => (<tr key={s.name} style={{ background: i % 2 === 0 ? '#111827' : '#0f172a', borderBottom: '1px solid rgba(255,255,255,0.04)' }}>
              {DATA_COLS.map(col => {
                const val = s[col.key];
                const isNA = val === 'N/A';
                const highlight = !isNA && sortable && isMax(s, col.key);
                return (<td key={col.key} className="px-4 py-3 font-medium" style={{ color: isNA ? '#F59E0B' : highlight ? '#10B981' : '#e2e8f0', fontWeight: highlight ? 700 : 400 }}>
                    {isNA ? 'N/A ⚠' : String(val)}
                  </td>);
            })}
            </tr>))}
        </tbody>
      </table>
    </div>);
    return (<LabShell onBack={onBack} title="Data Science Lab" slo="AIR-04-DATA-01" grade="Grades 4–12" difficulty="Beginner" time="20 min" accentColor="#059669">
      <div className="overflow-x-auto border-b" style={{ borderColor: 'rgba(255,255,255,0.08)', background: '#0B1428' }}>
      <div className="flex min-w-max">
        {['explore', 'filter', 'visualise'].map(t => (<button key={t} onClick={() => setTab(t)} className={`px-6 py-3 text-sm font-semibold transition-colors relative ${tab === t ? 'text-white' : 'text-slate-500 hover:text-slate-300'}`}>
            {t === 'explore' ? 'Explore' : t === 'filter' ? 'Sort & Filter' : 'Visualise'}
            {tab === t && <div className="absolute bottom-0 left-0 right-0 h-0.5 bg-emerald-500"/>}
          </button>))}
      </div>
      </div>

      <div className="max-w-screen-xl mx-auto px-4 sm:px-6 py-8">
        {tab === 'explore' && (<div>
            <h2 className="text-2xl font-bold text-white mb-2">Explore the Dataset</h2>
            <p className="text-slate-400 mb-3">Click any column header to sort. Green cells = highest value. Orange = missing data.</p>
            <div className="rounded-xl p-4 mb-5 flex gap-3 items-start" style={{ background: 'rgba(234,179,8,0.1)', border: '1px solid rgba(234,179,8,0.3)' }}>
              <span className="text-yellow-400 text-lg flex-shrink-0">💡</span>
              <p className="text-yellow-200 text-sm">Sort and filter the data to find patterns. Try changing the X and Y axes on the chart in the <strong>Visualise</strong> tab.</p>
            </div>
            {renderTable(sortedStudents, true)}
            <div className="mt-6 rounded-xl p-5" style={{ background: '#111827', border: '1px solid rgba(255,255,255,0.07)' }}>
              <h3 className="font-bold text-white mb-3">💡 What do you notice?</h3>
              <ul className="space-y-2 text-slate-300 text-sm">
                <li>• Students who study more hours tend to have higher scores.</li>
                <li>• Two rows have missing data — this is called "incomplete data" and is very common in real datasets.</li>
                <li>• The dataset mixes different grade levels (6, 7 and 8), which could affect comparisons.</li>
              </ul>
            </div>
          </div>)}

        {tab === 'filter' && (<div>
            <h2 className="text-2xl font-bold text-white mb-2">Sort & Filter</h2>
            <p className="text-slate-400 mb-6">Use the filters below to explore subsets of the data and spot patterns.</p>
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-4 mb-6">
              {[
                { label: 'Grade', value: gradeFilter, set: setGradeFilter, opts: [{ value: 'all', label: 'All Grades' }, { value: '6', label: 'Grade 6' }, { value: '7', label: 'Grade 7' }, { value: '8', label: 'Grade 8' }] },
                { label: 'Score', value: scoreFilter, set: setScoreFilter, opts: [{ value: 'all', label: 'All Scores' }, { value: 'above80', label: 'Above 80' }, { value: 'above70', label: 'Above 70' }, { value: 'below70', label: 'Below 70' }] },
                { label: 'Study Hours', value: studyFilter, set: setStudyFilter, opts: [{ value: 'all', label: 'All' }, { value: 'more2', label: 'More than 2h' }, { value: 'less2', label: 'Less than 2h' }] },
            ].map(({ label, value, set, opts }) => (<div key={label}>
                  <label className="block text-xs font-bold text-slate-400 uppercase tracking-wider mb-2">{label}</label>
                  <select value={value} onChange={e => set(e.target.value)} className="w-full rounded-lg px-3 py-2 text-sm font-medium text-white" style={{ background: '#1e293b', border: '1px solid rgba(255,255,255,0.12)' }}>
                    {opts.map(o => <option key={o.value} value={o.value}>{o.label}</option>)}
                  </select>
                </div>))}
            </div>
            <div className="flex items-center gap-3 mb-4">
              <span className="text-slate-300 text-sm font-semibold">Showing <strong className="text-emerald-400">{filteredStudents.length}</strong> of {STUDENTS.length} students</span>
            </div>
            {renderTable(filteredStudents)}
            <div className="mt-5 rounded-xl p-4 flex gap-3 items-start" style={{ background: 'rgba(14,165,233,0.1)', border: '1px solid rgba(14,165,233,0.3)' }}>
              <span className="text-sky-400 text-lg">💡</span>
              <p className="text-sky-300 text-sm"><strong>Pattern: </strong>Students who study more than 2 hours tend to score above 80%. Can you verify this with the filters?</p>
            </div>
          </div>)}

        {tab === 'visualise' && (<div>
            <h2 className="text-2xl font-bold text-white mb-2">Visualise Data</h2>
            <p className="text-slate-400 mb-8">Bar chart showing the relationship between study hours and average test score. Hover for exact values.</p>
            <div className="rounded-2xl px-4 sm:px-8 py-8" style={{ background: '#111827', border: '1px solid rgba(255,255,255,0.07)' }}>
              <h3 className="text-lg font-bold text-white mb-8 text-center">Study Hours vs. Average Score</h3>
              <div className="overflow-x-auto">
              <div className="flex items-end justify-center gap-3 sm:gap-6 min-w-[280px]" style={{ height: 220 }}>
                {CHART_DATA.map(d => {
                const height = (d.avg / 100) * 180;
                const isHovered = hoveredBar === d.hours;
                return (<div key={d.hours} className="flex flex-col items-center gap-2">
                      <div className="relative" style={{ height: 180, display: 'flex', alignItems: 'flex-end' }}>
                        {isHovered && (<div className="absolute -top-8 left-1/2 -translate-x-1/2 text-xs font-bold px-2 py-1 rounded whitespace-nowrap" style={{ background: '#1D4ED8', color: 'white' }}>
                            {d.avg}%
                          </div>)}
                        <div className="w-12 rounded-t-lg cursor-pointer transition-all duration-200" style={{ height, background: isHovered ? 'linear-gradient(180deg, #60A5FA, #1D4ED8)' : 'linear-gradient(180deg, #3B82F6, #1e3a8a)' }} onMouseEnter={() => setHoveredBar(d.hours)} onMouseLeave={() => setHoveredBar(null)}/>
                      </div>
                      <span className="text-xs text-slate-400 font-medium">{d.hours}</span>
                    </div>);
            })}
              </div>
              </div>
              <div className="flex justify-between text-xs text-slate-500 mt-3 px-2">
                <span>Study Hours →</span>
                <span>Average Score (out of 100)</span>
              </div>
            </div>
            <div className="mt-6 rounded-xl p-5" style={{ background: 'rgba(5,150,105,0.1)', border: '1px solid rgba(5,150,105,0.3)' }}>
              <h3 className="font-bold text-emerald-300 mb-2">📊 Key Insight</h3>
              <p className="text-slate-300 text-sm">Students who study 3 hours average <strong>91%</strong> — that's 23 points higher than students who study only 1 hour (68%). This suggests a strong positive correlation between study time and performance.</p>
            </div>
          </div>)}
      </div>
    </LabShell>);
}
