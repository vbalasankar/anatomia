export type SystemId =
  | 'surface' | 'skeletal' | 'joints' | 'muscular' | 'cardiovascular' | 'nervous' | 'lymphoid'
  | 'respiratory' | 'digestive' | 'urinary' | 'reproductive' | 'endocrine' | 'attachments';

/** A short summary written for the app, with the page it was written from. */
export interface Note { title: string; src: string; text: string }

export interface Structure {
  id: string; name: string; side: '' | 'l' | 'r'; system: SystemId; material: string; path: string[];
  latin?: string; ta2?: number; def?: string; defInherited?: boolean; attachment?: 'origin' | 'insertion';
  /** female body only: muscle from a second female donor; bone from her CT scan; bone mirrored from her other side */
  source?: 'donor' | 'ct' | 'ct-mirrored' | 'adapted' | 'drawn';
  /** fixed colour for schematic parts */
  color?: string;
}

/** Layers not offered in the interface (their checkboxes, search results, quiz choices and labels). Empty this to bring them back. */
export const HIDDEN: ReadonlySet<SystemId> = new Set<SystemId>();

export const SYSTEMS: { id: SystemId; label: string; mb: number }[] = [
  { id: 'surface', label: 'Skin / body regions', mb: 0.8 },
  { id: 'muscular', label: 'Muscular', mb: 9 },
  { id: 'skeletal', label: 'Skeletal', mb: 3.6 },
  { id: 'joints', label: 'Joints & ligaments', mb: 2.6 },
  { id: 'cardiovascular', label: 'Cardiovascular', mb: 4.1 },
  { id: 'nervous', label: 'Nervous system', mb: 5 },
  { id: 'lymphoid', label: 'Lymphoid', mb: 0.9 },
  { id: 'respiratory', label: 'Respiratory', mb: 0.9 },
  { id: 'digestive', label: 'Digestive', mb: 1 },
  { id: 'urinary', label: 'Urinary (excretory)', mb: 0.1 },
  { id: 'reproductive', label: 'Reproductive', mb: 0.1 },
  { id: 'endocrine', label: 'Endocrine', mb: 0.1 },
];

export const isWrapping = (s: Structure) =>
  /^(Omentum|Greater omentum)$/.test(s.name) || // drapes over the intestines and hides them
  /^(Capsule of the liver|Diaphragmatic surface of liver|Bare area of liver|.* impression of liver)$/.test(s.name) || // lie on the liver and flicker against it
  s.system === 'muscular' && (/^(Fascia|Bursa|Ligament|Articular capsule)/.test(s.material) || /fascia|iliotibial|sheath/i.test(s.name)) && !/tensor fasciae/i.test(s.name);

export const sideLabel = (s: Structure) => (s.side === 'l' ? 'Left' : s.side === 'r' ? 'Right' : '');
export const fullName = (s: Structure) => (s.side ? `${s.name} (${sideLabel(s).toLowerCase()})` : s.name);

/** Article sections that are link lists rather than prose. */
export const SKIP = /^(references|external links|see also|notes|further reading|bibliography|additional images|gallery|citations|sources)/i;

/** Split a Wikipedia plain-text article into lead + "== Heading ==" sections. */
export function sections(text: string): { title: string; body: string }[] {
  const out = [{ title: 'Overview', body: '' }];
  for (const line of text.split('\n').slice(0)) {
    const m = line.match(/^\s*(={2,})\s*(.*?)\s*={2,}\s*$/);
    if (m) out.push({ title: m[2], body: '' });
    else out[out.length - 1].body += line + '\n';
  }
  out[0].body = out[0].body.trim().replace(/^[^a-z\n]+\n/, ''); // drop the ALL-CAPS title line
  return out.map((s) => ({ ...s, body: s.body.trim().replace(/\n{3,}/g, '\n\n') })).filter((s) => s.body);
}
