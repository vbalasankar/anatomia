import { useEffect, useState } from 'react';
import { CASES, REFS, REGIONS, type Fact, type Ref } from '../cases/cases';
import type { Structure, SystemId } from '../data/catalog';
import { registry } from '../scene/registry';
import { useStore } from '../store';

/** Highlight case structures (right side) against a faint skeleton and frame them once their systems have loaded. */
function show(names: string[], timer: { id: number }) {
  const s = useStore.getState();
  const found = names.map((n) => [...s.byId.values()].find((x) => x.name === n && x.side !== 'l' && !x.attachment)).filter(Boolean) as Structure[];
  const visible: Partial<Record<SystemId, boolean>> = { skeletal: true };
  found.forEach((x) => (visible[x.system] = true));
  s.set({ visible, opacity: {}, removed: [], isolate: false, explode: 0, ghost: true, attach: false, dissect: false, selected: found.map((x) => x.id) });
  clearTimeout(timer.id);
  const frame = (tries: number) => {
    if (found.every((x) => registry.has(x.id))) useStore.getState().run({ kind: 'fit' });
    else if (tries) timer.id = window.setTimeout(() => frame(tries - 1), 300);
  };
  timer.id = window.setTimeout(() => frame(100), 100);
}

function Cited({ fact }: { fact: Fact }) {
  return (
    <p className="mt-1.5 muted">
      {fact.text}{' '}
      {fact.refs.map((r: Ref) => <a key={r} href={REFS[r][1]} target="_blank" rel="noreferrer" title={REFS[r][0]} className="underline">[{Object.keys(REFS).indexOf(r) + 1}]</a>)}
    </p>
  );
}

export default function Cases() {
  const [id, setId] = useState<string | null>(null);
  const [picked, setPicked] = useState<Record<number, number>>({});
  const [timer] = useState({ id: 0 });
  const [filter, setFilter] = useState('');
  const c = CASES.find((x) => x.id === id);

  // put the explorer back as it was when the panel closes
  useEffect(() => {
    const s = useStore.getState();
    const before = { visible: s.visible, opacity: s.opacity, selected: s.selected, removed: s.removed, ghost: s.ghost, isolate: s.isolate, explode: s.explode, dissect: s.dissect, attach: s.attach };
    return () => { clearTimeout(timer.id); useStore.getState().set(before); };
  }, [timer]);

  const sex = useStore((s) => s.sex);
  const ready = useStore((s) => s.byId.size > 0 && s.sex === 'male');
  // the cases link to muscles and nerves that only the male dataset contains
  useEffect(() => { if (sex !== 'male') useStore.getState().setSex('male'); }, [sex]);
  if (!c) {
    return (
      <div className="p-3">
        <div className="h">Clinical cases ({CASES.length})</div>
        <input className="mb-1 w-full pill px-2 py-1" placeholder="Filter cases" aria-label="Filter cases" value={filter} onChange={(e) => setFilter(e.target.value)} />
        {REGIONS.map((region) => {
          const list = CASES.filter((x) => x.region === region && `${x.title} ${x.structures.join(' ')}`.toLowerCase().includes(filter.toLowerCase()));
          return list.length > 0 && (
            <div key={region}>
              <div className="h">{region}</div>
              {list.map((x) => <button key={x.id} disabled={!ready} className="btn mb-1 w-full text-left" onClick={() => { setId(x.id); setPicked({}); show(x.structures, timer); }}>{x.title}</button>)}
            </div>
          );
        })}
        <p className="mt-3 text-xs muted">Invented teaching scenarios, not real patients and not advice about anyone’s symptoms. Facts are referenced but have not been reviewed by a clinician.</p>
      </div>
    );
  }
  const used = [...new Set([...c.symptoms, ...c.background, ...c.questions.map((q) => q.why)].flatMap((f) => f.refs))];
  return (
    <div className="p-3">
      <button className="btn" onClick={() => setId(null)}>← All cases</button>
      <h2 className="mt-2 text-lg font-semibold leading-tight">{c.title}</h2>
      <p className="mt-2 note"><b>Fictional scenario.</b> {c.scenario}</p>
      <div className="h">In 3D (right side)</div>
      <div className="flex flex-wrap gap-1">
        <button className="btn on" onClick={() => show(c.structures, timer)}>Show all</button>
        {c.structures.map((n) => <button key={n} className="btn" onClick={() => show([n], timer)}>{n}</button>)}
      </div>
      <div className="h">The presentation</div>
      {c.symptoms.map((f) => <Cited key={f.text} fact={f} />)}
      <div className="h">Anatomy</div>
      {c.background.map((f) => <Cited key={f.text} fact={f} />)}
      <div className="h">Reasoning questions</div>
      {c.questions.map((q, i) => (
        <div key={q.q} className="mb-3">
          <p className="font-semibold">{q.q}</p>
          <div className="mt-1 flex flex-col gap-1">
            {q.options.map((o, j) => (
              <button key={o} disabled={picked[i] !== undefined} onClick={() => setPicked({ ...picked, [i]: j })}
                className={`btn text-left ${picked[i] !== undefined && j === q.answer ? 'right' : picked[i] === j ? 'wrong' : ''}`}>{o}</button>
            ))}
          </div>
          {picked[i] !== undefined && <Cited fact={q.why} />}
        </div>
      ))}
      <div className="h">References</div>
      <ol className="text-xs">
        {used.map((r) => <li key={r}>[{Object.keys(REFS).indexOf(r) + 1}] <a className="underline" href={REFS[r][1]} target="_blank" rel="noreferrer">{REFS[r][0]}</a></li>)}
      </ol>
      <p className="mt-2 text-xs muted">No radiology images: the project has no licensed imaging yet.</p>
    </div>
  );
}
