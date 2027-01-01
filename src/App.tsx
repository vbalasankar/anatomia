import type { Note } from './data/catalog';
import { useEffect, useState } from 'react';
import Viewer from './scene/Viewer';
import Left from './ui/Left';
import Right from './ui/Right';
import Quiz from './ui/Quiz';
import Cases from './ui/Cases';
import { fullName } from './data/catalog';
import Reader from './ui/Reader';
import About from './ui/About';
import DeepView from './tissue/DeepView';
import { loadBody, useStore, type View } from './store';

export default function App() {
  const s = useStore();
  const [left, setLeft] = useState(window.innerWidth >= 900);
  const [right, setRight] = useState(window.innerWidth >= 900);
  const [error, setError] = useState('');

  useEffect(() => {
    const defs = fetch(`${import.meta.env.BASE_URL}data/definitions.json`).then((r) => { if (!r.ok) throw new Error(`definitions: ${r.status}`); return r.json(); });
    for (const file of ['definitions-female', 'notes-viscera']) fetch(`${import.meta.env.BASE_URL}data/${file}.json`).then((r) => (r.ok ? r.json() : {})).then((notes: Record<string, Note>) => useStore.setState((s) => ({ notes: { ...s.notes, ...notes } })));
    Promise.all([defs, loadBody('male')])
      .then(([definitions]: [Record<string, string>, void]) => useStore.setState({ definitions }))
      .catch((e) => setError(String(e)));
    const key = (e: KeyboardEvent) => {
      if ((e.target as HTMLElement).tagName === 'INPUT' || useStore.getState().quiz) return;
      if (e.key === 'Escape') useStore.getState().select(null);
      if (e.key === 'f') useStore.getState().run({ kind: 'fit' });
    };
    window.addEventListener('keydown', key);
    return () => window.removeEventListener('keydown', key);
  }, []);

  useEffect(() => { if (s.selected.length && window.innerWidth >= 700) setRight(true); }, [s.selected]);
  useEffect(() => {
    document.documentElement.dataset.theme = s.theme;
    try { localStorage.setItem('anatomia.theme', s.theme); } catch { /* no storage */ }
  }, [s.theme]);
  const hover = s.hovered ? s.byId.get(s.hovered) : undefined;

  return (
    <div className="flex h-full flex-col">
      <header className="flex flex-wrap items-center gap-1 bar border-b px-2 py-1.5">
        <button className={`btn ${left ? 'on' : ''}`} onClick={() => setLeft(!left)}>Layers</button>
        <strong className="mx-2 tracking-[0.2em]">ANATOMIA</strong>
        <button className={`btn ${s.quiz ? 'on' : ''}`} onClick={() => s.set({ quiz: !s.quiz, cases: false })}>Quiz &amp; progress</button>
        <button className={`btn ${s.cases ? 'on' : ''}`} onClick={() => s.set({ cases: !s.cases, quiz: false })}>Clinical cases</button>
        <span className="flex-1" />
        {(['front', 'back', 'left', 'right', 'top'] as View[]).map((v) => (
          <button key={v} className="btn capitalize" title={v === 'left' || v === 'right' ? `Subject's ${v} side` : ''} onClick={() => s.run({ kind: 'view', view: v })}>{v === 'back' ? 'posterior' : v === 'front' ? 'anterior' : v === 'top' ? 'superior' : `${v} lat.`}</button>
        ))}
        <button className="btn" onClick={() => s.run({ kind: 'reset' })}>Reset</button>
        <button className={`btn ${s.ortho ? 'on' : ''}`} onClick={() => s.set({ ortho: !s.ortho })}>Orthographic</button>
        <button className={`btn ${s.phong ? 'on' : ''}`} onClick={() => s.set({ phong: !s.phong })}>Phong</button>
        <button className={`btn ${s.ao ? 'on' : ''}`} title="Ambient occlusion (perspective only). Turn off on slow GPUs." onClick={() => s.set({ ao: !s.ao })}>AO</button>
        <button className="btn" title="Switch theme" onClick={() => s.set({ theme: s.theme === 'dark' ? 'light' : 'dark' })}>{s.theme === 'dark' ? 'Light' : 'Dark'}</button>
        <button className={`btn ${right ? 'on' : ''}`} onClick={() => setRight(!right)}>Details</button>
      </header>
      <div className="flex min-h-0 flex-1">
        {left && !s.quiz && <aside className="panel w-64 shrink-0 border-r"><Left /></aside>}
        <main className="relative min-w-0 flex-1">
          <Viewer />
          <DeepView />
          {!right && !s.quiz && !s.cases && <About />}
          {hover && !s.quiz && <div className="pointer-events-none absolute bottom-8 left-1/2 -translate-x-1/2 whitespace-nowrap pill px-3 py-1">{fullName(hover)}</div>}
          {error && <div className="absolute inset-x-4 top-12 note pill p-3">Could not load anatomy data: {error}</div>}
          <div className="pointer-events-none absolute bottom-1 left-2 text-[11px] muted">Educational use only · {s.sex === 'male' ? 'Models: Z-Anatomy (CC BY-SA 4.0), BodyParts3D (DBCLS)' : 'Models: HuBMAP, Alavi & Asseln 2026 (CC BY 4.0), Z-Anatomy (CC BY-SA 4.0)'}</div>
        </main>
        {s.quiz
          ? <aside className="panel w-80 shrink-0 border-l"><Quiz /></aside>
          : s.cases
          ? <aside className="panel w-80 shrink-0 border-l"><Cases /></aside>
          : right && <aside className="panel w-80 shrink-0 border-l"><Right /></aside>}
      </div>
      <Reader />
    </div>
  );
}
