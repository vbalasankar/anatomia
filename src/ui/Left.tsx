import { MOTIONS } from '../scene/motion';
import { useMemo, useState } from 'react';
import { fullName, HIDDEN, SYSTEMS, type SystemId } from '../data/catalog';
import { useStore } from '../store';
import { registry } from '../scene/registry';

const PRESETS: [string, SystemId[]][] = [
  ['Surface', ['surface']],
  ['Musculoskeletal', ['muscular', 'skeletal']],
  ['Skeleton + joints', ['skeletal', 'joints']],
  ['Neurovascular', ['skeletal', 'cardiovascular', 'nervous']],
];

export function Search() {
  const [q, setQ] = useState('');
  const byId = useStore((s) => s.byId);
  const hits = useMemo(() => {
    const words = q.toLowerCase().split(/\s+/).filter(Boolean);
    if (!words.length) return [];
    return [...byId.values()]
      .filter((s) => !s.attachment && !HIDDEN.has(s.system) && words.every((w) => `${fullName(s)} ${s.latin ?? ''}`.toLowerCase().includes(w)))
      .sort((a, b) => a.name.length - b.name.length || a.name.localeCompare(b.name))
      .slice(0, 30);
  }, [q, byId]);
  return (
    <div className="relative">
      <input value={q} onChange={(e) => setQ(e.target.value)} placeholder="Search structures (English or Latin)"
        className="w-full field px-2 py-1.5" />
      {hits.length > 0 && (
        <ul className="absolute z-20 mt-1 max-h-80 w-full overflow-y-auto pill shadow-xl">
          {hits.map((s) => (
            <li key={s.id}>
              <button className="w-full px-2 py-1 text-left hover:bg-[var(--hover)]" onClick={() => {
                const st = useStore.getState();
                st.set({ visible: { ...st.visible, [s.system]: true }, removed: st.removed.filter((x) => x !== s.id), isolate: false });
                st.select(s.id);
                st.set({ ghost: true });
                setQ('');
                // frame it once its system has finished loading
                const frame = (tries: number) => {
                  if (registry.has(s.id)) useStore.getState().run({ kind: 'fit' });
                  else if (tries) setTimeout(() => frame(tries - 1), 300);
                };
                setTimeout(() => frame(100), 100);
              }}>
                {fullName(s)} <span className="muted">· {s.system}</span>
              </button>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}

export default function Left() {
  const s = useStore();
  const present = useMemo(() => new Set([...s.byId.values()].map((x) => x.system)), [s.byId]);
  return (
    <div className="p-3">
      <div className="mb-2 flex gap-1" role="group" aria-label="Body">
        {(['male', 'female'] as const).map((x) => <button key={x} className={`btn flex-1 capitalize ${s.sex === x ? 'on' : ''}`} onClick={() => s.sex !== x && s.setSex(x)}>{x}</button>)}
      </div>
      <Search />
      <div className="h">Motion</div>
      <div className="flex flex-wrap gap-1">
        {MOTIONS.map((m) => <button key={m.id} className={`btn ${s.motion === m.id ? 'on' : ''}`} aria-pressed={s.motion === m.id} onClick={() => s.play(m.id)}>{s.motion === m.id ? '■ Stop' : `▶ ${m.label}`}</button>)}
      </div>
      <div className="h">Layer presets</div>
      <div className="flex flex-wrap gap-1">
        {PRESETS.filter(([, sys]) => sys.some((x) => present.has(x))).map(([label, sys]) => <button key={label} className="btn" onClick={() => s.preset(sys)}>{label}</button>)}
      </div>
      <div className="h">Systems · opacity</div>
      {SYSTEMS.filter((sys) => present.has(sys.id) && !HIDDEN.has(sys.id)).map((sys) => (
        <div key={sys.id} className="mb-1.5">
          <label className="flex cursor-pointer items-center gap-2">
            <input type="checkbox" checked={!!s.visible[sys.id]} onChange={(e) => s.set({ visible: { ...s.visible, [sys.id]: e.target.checked } })} />
            <span className="flex-1">{sys.label}</span>
          </label>
          {s.visible[sys.id] && (
            <input aria-label={`${sys.label} opacity`} type="range" min={0.05} max={1} step={0.05} className="w-full"
              value={s.opacity[sys.id] ?? 1} onChange={(e) => s.set({ opacity: { ...s.opacity, [sys.id]: +e.target.value } })} />
          )}
        </div>
      ))}
      <label className="mt-1 flex cursor-pointer items-center gap-2">
        <input type="checkbox" checked={s.fascia} onChange={(e) => s.set({ fascia: e.target.checked })} /> Fascia, bursae, sheaths &amp; omentum
      </label>
      <div className="h">Dissection</div>
      <div className="flex flex-wrap gap-1">
        <button className={`btn ${s.dissect ? 'on' : ''}`} onClick={() => s.set({ dissect: !s.dissect, selected: [], isolate: false })}>Scalpel: click to remove</button>
        <button className="btn" disabled={!s.removed.length} onClick={() => s.set({ removed: s.removed.slice(0, -1) })}>Undo</button>
        <button className="btn" disabled={!s.removed.length} onClick={() => s.set({ removed: [] })}>Restore all ({s.removed.length})</button>
      </div>
      <label className="mt-1 flex cursor-pointer items-center gap-2">
        <input type="checkbox" checked={s.zoomOnClick} onChange={(e) => s.set({ zoomOnClick: e.target.checked })} /> Zoom to a part when clicked
      </label>
      <div className="h">Exploded view</div>
      <input aria-label="Explode" type="range" min={0} max={1} step={0.02} value={s.explode} className="w-full" onChange={(e) => s.set({ explode: +e.target.value })} />
    </div>
  );
}
