import { useEffect, useMemo, useRef, useState } from 'react';
import { HIDDEN, sections, SYSTEMS, type SystemId } from '../data/catalog';
import { buildPool, options, pickRound, record, statsBy, type Item, type Progress } from '../quiz/engine';
import { registry } from '../scene/registry';
import { useStore } from '../store';

type Mode = 'name' | 'find' | 'cards' | 'exam';
const MODES: [Mode, string, string][] = [
  ['name', 'Name it', 'A structure is highlighted: choose its name.'],
  ['find', 'Find it', 'You get a name: click it on the model (either side counts).'],
  ['cards', 'Flashcards', 'Recall the name, reveal, then grade yourself.'],
  ['exam', 'Timed exam', '20 “name it” questions, 10 minutes, feedback at the end.'],
];
const KEY = 'anatomia.progress.v1';
const load = (): Progress => { try { return JSON.parse(localStorage.getItem(KEY) ?? '{}'); } catch { return {}; } };
const save = (p: Progress) => { try { localStorage.setItem(KEY, JSON.stringify(p)); } catch { /* storage unavailable: keep in memory */ } };

interface Answer { item: Item; correct: boolean; given: string }
interface Round { mode: Mode; items: Item[]; pool: Item[]; i: number; answers: Answer[]; ends: number }

export default function Quiz() {
  const byId = useStore((s) => s.byId);
  const [system, setSystem] = useState<SystemId>('skeletal');
  const [mode, setMode] = useState<Mode>('name');
  const [round, setRound] = useState<Round | null>(null);
  const [progress, setProgress] = useState<Progress>(load);
  const [given, setGiven] = useState<string | null>(null);
  const [revealed, setRevealed] = useState(false);
  const [now, setNow] = useState(Date.now());
  const answered = useRef(false); // guards against double answers from rapid clicks

  const item = round && round.i < round.items.length ? round.items[round.i] : null;
  const timedOut = round?.mode === 'exam' && now >= round.ends;
  const done = !!round && (!item || timedOut);
  const choices = useMemo(() => (item ? options(item, round!.pool) : []), [item]);

  // restore the explorer exactly as it was when the quiz panel closes
  useEffect(() => {
    const s = useStore.getState();
    const before = { visible: s.visible, opacity: s.opacity, selected: s.selected, removed: s.removed, ghost: s.ghost, isolate: s.isolate, explode: s.explode, dissect: s.dissect, attach: s.attach };
    s.set({ selected: [], hovered: null, attach: false });
    return () => useStore.getState().set({ ...before, quizClick: null, hovered: null });
  }, []);

  const answer = (name: string) => {
    if (!round || !item || answered.current || timedOut) return;
    answered.current = true;
    const correct = name === item.name;
    const next = record(progress, item, correct, Date.now());
    setProgress(next); save(next);
    setRound({ ...round, answers: [...round.answers, { item, correct, given: name }] });
    setGiven(name);
    if (round.mode === 'exam') advance();
    else if (round.mode === 'find') useStore.getState().set({ selected: [item.ids[0]], ghost: true, dissect: false });
  };

  const advance = () => {
    answered.current = false;
    setGiven(null); setRevealed(false);
    setRound((r) => r && { ...r, i: r.i + 1 });
  };

  const start = () => {
    const pool = buildPool(byId.values(), system);
    const items = pickRound(pool, progress, mode === 'exam' ? 20 : 10, Date.now());
    answered.current = false;
    setGiven(null); setRevealed(false); setNow(Date.now());
    setRound({ mode, items, pool, i: 0, answers: [], ends: Date.now() + 600_000 });
  };

  // set up the 3D scene for the current question
  useEffect(() => {
    const st = useStore.getState();
    if (!round || !item || done) { st.set({ quizClick: null, selected: [], ghost: false, dissect: false }); return; }
    const find = round.mode === 'find';
    const visible: Partial<Record<SystemId, boolean>> = { skeletal: true, [system]: true };
    st.set({
      visible, removed: [], selected: find ? [] : [item.ids[0]], ghost: !find, isolate: false, explode: 0, dissect: false,
      // in "find" mode the skeleton is only a faint, unclickable backdrop unless it is the subject
      opacity: find && system !== 'skeletal' ? { skeletal: 0.2 } : {},
    });
    if (find) { st.run({ kind: 'reset' }); return; }
    let timer = 0;
    const frame = (tries: number) => {
      if (registry.has(item.ids[0])) useStore.getState().run({ kind: 'fit' });
      else if (tries) timer = window.setTimeout(() => frame(tries - 1), 300);
    };
    timer = window.setTimeout(() => frame(100), 100);
    return () => clearTimeout(timer);
  }, [item, done]);

  // the model's click handler must be stable: writing a new function to the store on every render would loop
  const onPick = useRef<(id: string) => void>(() => {});
  onPick.current = (id) => { if (round?.mode === 'find' && item && given === null) answer(byId.get(id)!.name); };
  const running = !!round && !done;
  useEffect(() => {
    useStore.getState().set({ quizClick: running ? (id: string) => onPick.current(id) : null });
  }, [running, item]);

  useEffect(() => {
    if (round?.mode !== 'exam' || done) return;
    const t = setInterval(() => setNow(Date.now()), 1000);
    return () => clearInterval(t);
  }, [round?.mode, done]);

  const dissect = useStore((s) => s.dissect);
  const label = SYSTEMS.find((s) => s.id === system)!.label;

  if (!round) {
    const bySystem = statsBy(progress, 'system');
    const weak = statsBy(progress, 'group').filter((s) => s.right < s.total).slice(0, 6);
    const due = Object.values(progress).filter((c) => c.due <= Date.now()).length;
    return (
      <div className="p-3">
        <div className="h">System</div>
        <select value={system} onChange={(e) => setSystem(e.target.value as SystemId)} className="w-full field p-1.5">
          {SYSTEMS.filter((s) => !HIDDEN.has(s.id) && buildPool(byId.values(), s.id).length >= 4).map((s) => <option key={s.id} value={s.id}>{s.label}</option>)}
        </select>
        <div className="h">Mode</div>
        <div className="flex flex-wrap gap-1">{MODES.map(([id, name]) => <button key={id} className={`btn ${mode === id ? 'on' : ''}`} onClick={() => setMode(id)}>{name}</button>)}</div>
        <p className="mt-2 muted">{MODES.find((m) => m[0] === mode)![2]}</p>
        <button className="btn on mt-3 w-full" disabled={!byId.size} onClick={start}>Start</button>
        <div className="h">Progress · {Object.keys(progress).length} seen · {due} due for review</div>
        {bySystem.length === 0 && <p className="muted">Nothing yet. Progress is stored only in this browser.</p>}
        {bySystem.filter((s) => !HIDDEN.has(s.label as SystemId)).map((s) => <Bar key={s.label} label={SYSTEMS.find((x) => x.id === s.label)?.label ?? s.label} right={s.right} total={s.total} />)}
        {weak.length > 0 && <><div className="h">Weakest topics</div>{weak.map((s) => <Bar key={s.label} label={s.label} right={s.right} total={s.total} />)}</>}
        {bySystem.length > 0 && <button className="btn mt-3" onClick={() => { setProgress({}); save({}); }}>Reset progress</button>}
      </div>
    );
  }

  if (done) {
    const right = round.answers.filter((a) => a.correct).length;
    const missed = round.answers.filter((a) => !a.correct);
    return (
      <div className="p-3">
        <h2 className="text-lg font-semibold">{right} / {round.items.length}</h2>
        <p className="muted">{label}{timedOut && item ? ' · time ran out' : ''}</p>
        {missed.length > 0 && <div className="h">Review</div>}
        {missed.map((a) => <Explain key={a.item.key} item={a.item} given={a.given} />)}
        <button className="btn on mt-3" onClick={() => setRound(null)}>Done</button>
      </div>
    );
  }

  const secs = Math.max(0, Math.ceil((round.ends - now) / 1000));
  const exam = round.mode === 'exam';
  return (
    <div className="p-3">
      <div className="flex justify-between muted">
        <span>Question {round.i + 1} / {round.items.length}</span>
        {exam && <span>{Math.floor(secs / 60)}:{String(secs % 60).padStart(2, '0')}</span>}
      </div>
      {round.mode === 'find' && (
        <>
          <h2 className="mt-2 text-lg font-semibold">Find: {item!.name}</h2>
          {given === null && (
            <div className="mt-2 flex flex-wrap gap-1">
              <button className={`btn ${dissect ? 'on' : ''}`} title="Remove structures in front of a deep one" onClick={() => useStore.getState().set({ dissect: !dissect })}>Scalpel</button>
              <button className="btn" onClick={() => answer('(gave up)')}>Show me</button>
            </div>
          )}
        </>
      )}
      {(round.mode === 'name' || exam) && (
        <>
          <h2 className="mt-2 font-semibold">Which structure is highlighted?</h2>
          <div className="mt-2 flex flex-col gap-1">
            {choices.map((c) => (
              <button key={c} disabled={given !== null} onClick={() => answer(c)}
                className={`btn text-left ${given !== null && c === item!.name ? 'right' : given === c ? 'wrong' : ''}`}>{c}</button>
            ))}
          </div>
        </>
      )}
      {round.mode === 'cards' && (
        !revealed
          ? <><h2 className="mt-2 font-semibold">Name the highlighted structure.</h2><button className="btn on mt-2" onClick={() => setRevealed(true)}>Reveal</button></>
          : <><Explain item={item!} />{given === null && <div className="mt-2 flex gap-1">
              <button className="btn" onClick={() => { answer(item!.name); advance(); }}>I knew it</button>
              <button className="btn" onClick={() => { answer('(did not know)'); advance(); }}>I did not</button>
            </div>}</>
      )}
      {given !== null && !exam && round.mode !== 'cards' && (
        <>
          <p className={`mt-3 font-semibold ${given === item!.name ? '' : 'underline'}`}>{given === item!.name ? '✓ Correct' : '✗ Not quite'}</p>
          <Explain item={item!} given={given === item!.name ? undefined : given} />
          <button className="btn on mt-2" onClick={advance}>Next</button>
        </>
      )}
      <button className="btn mt-4 block" onClick={() => setRound(null)}>Quit round</button>
    </div>
  );
}

function Bar({ label, right, total }: { label: string; right: number; total: number }) {
  return (
    <div className="mb-1.5">
      <div className="flex justify-between gap-2"><span className="truncate">{label}</span><span className="shrink-0 muted">{right}/{total}</span></div>
      <div className="h-1.5 rounded bg-[var(--line)]"><div className="h-full rounded bg-[var(--fg)]" style={{ width: `${(100 * right) / total}%` }} /></div>
    </div>
  );
}

/** Feedback built only from what the data holds: names, group, Latin and the bundled article's opening. */
function Explain({ item, given }: { item: Item; given?: string }) {
  const byId = useStore((s) => s.byId);
  const defs = useStore((s) => s.definitions);
  const info = byId.get(item.ids[0])!;
  const lead = info.def && defs[info.def] ? sections(defs[info.def])[0]?.body : '';
  return (
    <div className="mt-2 rounded border border-[var(--line)] p-2">
      <b>{item.name}</b>{info.latin && <span className="italic muted"> · {info.latin}</span>}
      {item.group && <div className="muted">Group: {item.group}</div>}
      {given && <div>Your answer: {given}</div>}
      {lead && <p className="mt-1 muted">{info.defInherited ? `About the parent group “${info.def}”: ` : ''}{lead.length > 320 ? `${lead.slice(0, 320)}…` : lead}</p>}
    </div>
  );
}
