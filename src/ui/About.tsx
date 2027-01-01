import { fullName, sections, SKIP } from '../data/catalog';
import { useStore } from '../store';

/** Short description over the model, for when the Details panel is closed or there is no room for it. */
export default function About() {
  const s = useStore();
  const info = s.byId.get(s.selected[s.selected.length - 1]);
  if (!s.spot || !info) return null;
  const note = info.def ? s.notes[info.def] : undefined;
  const text = note?.text ?? (info.def ? s.definitions[info.def] : undefined);
  const first = text ? sections(text).find((x) => !SKIP.test(x.title)) : undefined;
  return (
    <div className="pill absolute right-2 top-2 z-10 flex max-h-[45%] w-64 flex-col p-2" data-testid="about">
      <div className="flex items-start justify-between gap-2">
        <b>{fullName(info)}</b>
        <button className="btn" aria-label="Close" onClick={() => s.select(null)}>×</button>
      </div>
      {info.defInherited && <div className="muted text-xs">No entry for this exact structure. This describes “{note?.title ?? info.def}”.</div>}
      <p className="mt-1 overflow-y-auto whitespace-pre-line">{first?.body ?? 'No description is bundled for this structure.'}</p>
      {text && <button className="btn on mt-2" onClick={() => s.set({ reading: info.id })}>Read full article</button>}
    </div>
  );
}
