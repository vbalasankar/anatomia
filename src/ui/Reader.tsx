import { useEffect } from 'react';
import { HIDDEN, fullName, sections, sideLabel, SKIP, SYSTEMS } from '../data/catalog';
import { useStore } from '../store';

export function Source({ name, src, app }: { name: string; src?: string; app?: boolean }) {
  const q = encodeURIComponent(name);
  if (app) return <p className="muted mt-4 text-xs">Short entry written for this app (by an AI), not expert-reviewed.</p>;
  if (src) return (
    <p className="muted mt-4 text-xs">
      Short summary written for this app (by an AI, not expert-reviewed) from <a href={src} target="_blank" rel="noreferrer">this StatPearls page</a>. It covers the whole organ or group.
    </p>
  );
  return (
    <p className="muted mt-4 text-xs">
      Bundled text: an older Wikipedia snapshot (CC BY-SA), not expert-reviewed. Go further:{' '}
      <a href={`https://en.wikipedia.org/wiki/Special:Search?search=${q}`} target="_blank" rel="noreferrer">current Wikipedia article</a> ·{' '}
      <a href={`https://www.ncbi.nlm.nih.gov/books/?term=${q}+anatomy`} target="_blank" rel="noreferrer">NCBI Bookshelf</a>
    </p>
  );
}

/** Full-screen encyclopedia view of one structure's article. */
export default function Reader() {
  const id = useStore((s) => s.reading);
  const byId = useStore((s) => s.byId);
  const defs = useStore((s) => s.definitions);
  const notes = useStore((s) => s.notes);
  const info = id ? byId.get(id) : undefined;
  const close = () => useStore.setState({ reading: null });
  useEffect(() => {
    const key = (e: KeyboardEvent) => e.key === 'Escape' && close();
    window.addEventListener('keydown', key);
    return () => window.removeEventListener('keydown', key);
  }, []);
  const note = info?.def ? notes[info.def] : undefined;
  const text = note?.text ?? (info?.def ? defs[info.def] : undefined);
  if (!info || !text) return null;
  const parts = sections(text).filter((x) => !SKIP.test(x.title));
  const facts = [
    ['Latin', info.latin], ['TA2 ID', info.ta2], ['System', HIDDEN.has(info.system) ? undefined : SYSTEMS.find((s) => s.id === info.system)?.label],
    ['Side', sideLabel(info)], ['Part of', info.path.slice(-3).join(' › ')],
  ].filter(([, v]) => v) as [string, string][];
  return (
    <div className="fixed inset-0 z-30 overflow-y-auto bg-[var(--bg)]" role="dialog" aria-label={fullName(info)}>
      <article className="mx-auto max-w-2xl px-5 py-6">
        <button className="btn" onClick={close}>← Back to 3D</button>
        <h1 className="mt-5 border-b border-[var(--line)] pb-2 text-3xl" style={{ fontFamily: 'Georgia, serif' }}>{fullName(info)}</h1>
        {info.defInherited && <p className="note mt-3">There is no article for this exact structure. This one is about “{note?.title ?? info.def}”.</p>}
        <table className="mt-4 w-full border-collapse"><tbody>
          {facts.map(([k, v]) => <tr key={k} className="border-b border-[var(--line)]"><th className="muted w-28 py-1 text-left font-normal">{k}</th><td>{v}</td></tr>)}
        </tbody></table>
        {parts.length > 2 && (
          <nav className="mt-4"><div className="h">Contents</div>
            <ol className="list-decimal pl-5">{parts.map((x, i) => <li key={i}><button className="underline" onClick={() => document.getElementById(`sec-${i}`)?.scrollIntoView({ behavior: 'smooth' })}>{x.title}</button></li>)}</ol>
          </nav>
        )}
        <div className="article">
          {parts.map((x, i) => (
            <section key={i} id={`sec-${i}`}>
              <h2 className="mt-6 mb-2 text-xl font-bold">{x.title}</h2>
              <p className="whitespace-pre-line">{x.body}</p>
            </section>
          ))}
        </div>
        <Source name={info.name} src={note?.src} app={info.def?.startsWith('app:')} />
      </article>
    </div>
  );
}
