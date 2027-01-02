import { MOTIONS } from '../scene/motion';
import { useMemo, useState } from 'react';
import { Box3, Sphere } from 'three';
import { fullName, HIDDEN, SYSTEMS, type Structure, type SystemId } from '../data/catalog';
import { useStore } from '../store';
import { registry } from '../scene/registry';

const PRESETS: [string, SystemId[]][] = [
  ['Surface', ['surface']],
  ['Musculoskeletal', ['muscular', 'skeletal']],
  ['Skeleton + joints', ['skeletal', 'joints']],
  ['Neurovascular', ['skeletal', 'cardiovascular', 'nervous']],
  ['Excretory', ['skeletal', 'urinary']],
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

/** "Look inside": which structures of a system stay on screen. */
const SCHEMATIC = 'Schematic models (enlarged)';
type Keep = (s: Structure, height: number) => boolean;
const ORGANS: [string, SystemId, Keep][] = [
  ['Heart', 'cardiovascular', (s) => /valve|leaflet|cusp|papillary|interventricular septum/i.test(s.name)],
  ['Deep brain', 'nervous', (s, y) => { // without the cortex: nuclei, ventricles, commissures, brainstem, cerebellum
    const n = `${s.name} ${s.path[s.path.length - 1] ?? ''}`;
    return y > 1.42 && /thalam|caudate|putamen|pallid|accumbens|amygd|hippocamp|fornix|callosum|ventricle|\bpons\b|medulla oblongata|midbrain|cerebell|vermis|flocculus|colliculus|commissure|geniculate|mamill?ary|red nucleus|substantia nigra|\bolive\b|habenula|septal nuclei|septum pellucidum|optic (tract|chiasm)/i.test(n) && !/spinal|nerve|peduncle of floc|cortex|gyr/i.test(n);
  }],
  ['Airways', 'respiratory', (s) => /bronch|trachea|carina|larynx|cartilage|epiglott/i.test(s.name) && !/segment$|lobe of/i.test(s.name)],
  ['Nephrons', 'urinary', (s) => !/^(Kidney|Kidney capsule|Outer cortex of kidney|Hilum of kidney|Renal column|Renal pyramid .|Renal papilla .)$/.test(s.name)],
  ['Digestive organs', 'digestive', (s) => !/^(Liver|Stomach|Mucosa of stomach|Jejunum|Jejunum and ileum|Ileum|Ileum terminal|Transverse colon|Omentum|Greater omentum|Lesser omentum|Mesocolon)$|segment|lobe|ligament|Porta hepatis/i.test(s.name)],
];
const TISSUES: [string, string][] = [
  ['Heart muscle', 'heart'], ['Blood vessel', 'vessel'], ['Brain', 'brain'], ['Nerve', 'nerve'], ['Lung alveoli', 'lung'],
  ['Kidney nephrons', 'kidney'], ['Small intestine villi', 'villi'], ['Colon', 'colon'], ['Stomach', 'stomach'], ['Liver', 'liver'],
  ['Pancreas', 'pancreas'], ['Muscle', 'muscle'], ['Bone', 'bone'], ['Cartilage', 'cartilage'], ['Ligament', 'collagen'], ['Skin', 'skin'],
  ['Organ lining', 'lining'], ['Thyroid', 'thyroid'], ['Lymph node', 'lymph'], ['Testis', 'testis'], ['Ovary', 'ovary'],
  ['Retina', 'retina'], ['Cornea', 'cornea'], ['Lens and iris', 'lens'], ['Inner ear', 'ear'], ['Tooth', 'tooth'], ['Tongue', 'tongue'],
  ['Salivary gland', 'salivary'], ['Spinal cord', 'spinalcord'], ['Spleen', 'spleen'], ['Thymus', 'thymus'], ['Adrenal', 'adrenal'],
  ['Pituitary', 'pituitary'], ['Uterus', 'uterus'], ['Airway', 'airway'], ['Breast', 'breast'],
];

function openUp(system: SystemId, keep: Keep, frameOn: (s: Structure) => boolean = () => true) {
  const st = useStore.getState(), all = [...st.byId.values()].filter((x) => x.system === system && !x.attachment);
  st.preset([system]); // nothing else on screen: a skeleton in front would veil what was opened
  st.set({ opacity: {}, selected: [], dissect: false });
  const run = (tries: number) => {
    // wait for the system's meshes to arrive
    if (!all.every((x) => registry.has(x.id)) && tries) return void setTimeout(() => run(tries - 1), 300);
    const height = (x: Structure) => (registry.get(x.id)?.userData.center as { y: number } | undefined)?.y ?? 0;
    const kept = all.filter((x) => keep(x, height(x)));
    const ids = new Set(kept.map((x) => x.id));
    st.set({ removed: all.filter((x) => !ids.has(x.id)).map((x) => x.id) });
    const box = new Box3();
    kept.filter(frameOn).forEach((x) => { const m = registry.get(x.id); if (m) box.expandByObject(m); });
    if (box.isEmpty()) return;
    const sphere = box.getBoundingSphere(new Sphere());
    st.run({ kind: 'fit', at: sphere.center.toArray(), r: sphere.radius * 1.15 });
  };
  setTimeout(() => run(100), 100);
}

const schematic = (s: Structure) => s.path[0] === SCHEMATIC;
function LookInside() {
  return (
    <>
      <div className="h">Look inside an organ</div>
      <div className="flex flex-wrap gap-1">
        {ORGANS.map(([label, system, keep]) => <button key={label} className="btn" onClick={() => openUp(system, keep,
          label === 'Nephrons' ? (x) => schematic(x) && x.side === 'l' : undefined)}>{label}</button>)}
      </div>
      <div className="h">Deep zoom: tissues</div>
      <p className="mb-1 text-[11px] muted">Or keep scrolling into any organ.</p>
      <div className="flex flex-wrap gap-1">
        {TISSUES.map(([label, id]) => <button key={id} className="btn" onClick={() => useStore.getState().set({ deep: [id], here: [] })}>{label}</button>)}
      </div>
    </>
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
      <LookInside />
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
