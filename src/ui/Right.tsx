import { tissueFor } from '../tissue/pick';
import { useMemo } from 'react';
import { HIDDEN, fullName, sections, SKIP, sideLabel, SYSTEMS, type Structure } from '../data/catalog';
import { useStore } from '../store';
import { Source } from './Reader';
import { comparePosition } from '../data/relations';
import { registry } from '../scene/registry';
import { hasPatches as findPatches } from '../scene/SystemModel';

export default function Right() {
  const selected = useStore((s) => s.selected);
  const byId = useStore((s) => s.byId);
  const defs = useStore((s) => s.definitions);
  useStore((s) => s.notes); // re-render when the female summaries arrive
  const isolate = useStore((s) => s.isolate);
  const ghost = useStore((s) => s.ghost);
  const attach = useStore((s) => s.attach);
  const info: Structure | undefined = byId.get(selected[selected.length - 1]);

  const related = useMemo(() => {
    if (!info || !info.path.length) return [];
    const group = info.path.join('/');
    return [...byId.values()].filter((s) => !s.attachment && s.id !== info.id && s.path.join('/') === group && (!s.side || !info.side || s.side === info.side)).slice(0, 30);
  }, [info, byId]);

  if (!info) return <p className="p-3 muted">Click a structure to see its details. Shift/Ctrl-click selects several.</p>;
  const hasPatches = info.system === 'muscular' && findPatches(info, byId);
  const note = info.def ? useStore.getState().notes[info.def] : undefined;
  const text = note?.text ?? (info.def ? defs[info.def] : undefined);
  const st = useStore.getState();
  return (
    <div className="p-3">
      <h2 className="text-lg font-semibold leading-tight">{fullName(info)}</h2>
      {info.latin && <div className="italic muted">{info.latin}</div>}
      <dl className="mt-2 grid grid-cols-[auto_1fr] gap-x-3 gap-y-0.5">
        {!HIDDEN.has(info.system) && <><dt className="muted">System</dt><dd>{SYSTEMS.find((s) => s.id === info.system)?.label}</dd></>}
        {info.side && <><dt className="muted">Side</dt><dd>{sideLabel(info)}</dd></>}
        {info.ta2 && <><dt className="muted">TA2 ID</dt><dd>{info.ta2}</dd></>}
        {info.path.length > 0 && <><dt className="muted">Group</dt><dd>{info.path.slice(-3).join(' › ')}</dd></>}
      </dl>
      {info.source === 'drawn' && <p className="note mt-3">Simplified shape drawn by this app, not from a scan.{info.path.includes('Schematic models (enlarged)') && ' Schematic and enlarged many times: the real structure is microscopic.'}</p>}
      {info.source === 'ct' && <p className="note mt-3">From the Visible Human Female CT scan. Moved onto the standing body without changing its shape, so joint contact is approximate. Her jaw, scanned open, was closed by eye.</p>}
      {info.source === 'ct-mirrored' && <p className="note mt-3">Mirror image of her left side: the right forearm and hand fell outside the CT scan.</p>}
      <div className="mt-3 flex flex-wrap gap-1">
        <button className="btn" onClick={() => st.run({ kind: 'fit' })}>Focus</button>
        {tissueFor(info) && <button className="btn on" onClick={() => st.set({ deep: [tissueFor(info)!], here: [] })}>See inside (tissue)</button>}
        <button className={`btn ${isolate ? 'on' : ''}`} onClick={() => st.set({ isolate: !isolate })}>Isolate</button>
        <button className={`btn ${ghost ? 'on' : ''}`} onClick={() => st.set({ ghost: !ghost })}>Fade others</button>
        <button className="btn" onClick={() => st.remove(selected)}>Hide</button>
      </div>
      {selected.length > 1 && <p className="mt-2 muted">{selected.length} selected: {selected.map((id) => fullName(byId.get(id)!)).join(', ')}</p>}
      {selected.length === 2 && <Position a={byId.get(selected[1])!} b={byId.get(selected[0])!} />}
      {hasPatches && <p className="mt-2"><span style={{ color: '#e0463a' }}>■</span> Origin &nbsp; <span style={{ color: '#2f7de1' }}>■</span> Insertion on the bones{' '}
        <button className={`btn ml-1 ${attach ? 'on' : ''}`} onClick={() => st.set({ attach: !attach })}>See through muscle</button></p>}
      {text ? (
        <>
          <button className="btn on mt-3 w-full" onClick={() => st.set({ reading: info.id })}>Read full article</button>
          {info.defInherited && <p className="note mt-3">No entry for this exact structure. The text below describes “{note?.title ?? info.def}”.</p>}
          {sections(text).filter((x) => !SKIP.test(x.title)).map((x, i) => (
            <section key={info.id + i}>
              <h3 className="h">{x.title}</h3>
              <p className="whitespace-pre-line">{x.body}</p>
            </section>
          ))}
          <Source name={info.name} src={note?.src} app={info.def?.startsWith('app:')} />
        </>
      ) : <><p className="muted mt-3">No description is bundled for this structure.</p><Source name={info.name} /></>}
      {related.length > 0 && (
        <>
          <div className="h">Same anatomical group</div>
          <div className="flex flex-wrap gap-1">
            {related.map((r) => <button key={r.id} className="btn" onClick={() => st.select(r.id, true)}>{r.name}</button>)}
          </div>
        </>
      )}
    </div>
  );
}

/** Relative position of the two selected structures, computed from the model (not quoted from a textbook). */
function Position({ a, b }: { a: Structure; b: Structure }) {
  const ma = registry.get(a.id), mb = registry.get(b.id);
  if (!ma || !mb) return null;
  const words = comparePosition(ma.userData.box, mb.userData.box);
  return (
    <div className="mt-2 rounded border border-[var(--line)] p-2">
      <b>{fullName(a)}</b> is {words.length ? <><b>{words.join(', ')}</b> relative to </> : 'not clearly offset from '}<b>{fullName(b)}</b>.
      <div className="mt-1 text-xs muted">Computed from the centres of each mesh’s bounding box in anatomical position. A rough guide for curved or long structures, and it says nothing about contact.</div>
    </div>
  );
}
