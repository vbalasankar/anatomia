import { describe, expect, it } from 'vitest';
import structures from '../../public/data/structures.json';
import female from '../../public/data/structures-female.json';
import { HIDDEN } from '../data/catalog';
import { CASES, REFS } from './cases';

describe('clinical cases', () => {
  const names = new Set((structures as { name: string; side: string }[]).filter((s) => s.side !== 'l').map((s) => s.name));
  it.each(CASES)('$id links only to structures that exist and references that are defined', (c) => {
    expect(c.structures.filter((n) => !names.has(n))).toEqual([]);
    for (const f of [...c.symptoms, ...c.background, ...c.questions.map((q) => q.why)]) {
      expect(f.refs.length).toBeGreaterThan(0);
      f.refs.forEach((r) => expect(REFS[r]).toBeDefined());
    }
    c.questions.forEach((q) => expect(q.options[q.answer]).toBeDefined());
  });
  it('never relies on a system that is hidden in the interface', () => {
    const all = structures as { name: string; side: string; system: string }[];
    const bad = CASES.flatMap((c) => c.structures.filter((n) => HIDDEN.has(all.find((s) => s.name === n && s.side !== 'l')?.system as never)));
    expect(bad).toEqual([]);
  });
  it('has unique ids and a valid answer index', () => {
    expect(new Set(CASES.map((c) => c.id)).size).toBe(CASES.length);
  });
});

describe('female dataset', () => {
  it('has unique ids that cannot collide with the male ones', async () => {
    const female = (await import('../../public/data/structures-female.json')).default as { id: string; name: string }[];
    const ids = new Set(female.map((s) => s.id));
    expect(ids.size).toBe(female.length);
    expect((structures as { id: string }[]).some((s) => ids.has(s.id))).toBe(false);
    expect(female.map((s) => s.name)).toEqual(expect.arrayContaining(['Body of uterus', 'Ovary', 'Skin']));
  });
});

describe('female dataset text', () => {
  it('leaves out the placenta and resolves every description key', async () => {
    const female = (await import('../../public/data/structures-female.json')).default as { name: string; path: string[]; def?: string }[];
    const defs = (await import('../../public/data/definitions.json')).default as Record<string, string>;
    const notes: Record<string, unknown> = { ...(await import('../../public/data/definitions-female.json')).default, ...(await import('../../public/data/notes-viscera.json')).default };
    expect(female.filter((s) => /placenta/i.test([s.name, ...s.path].join(' ')))).toEqual([]);
    expect(female.filter((s) => s.def && !defs[s.def] && !notes[s.def])).toEqual([]);
    expect(female.find((s) => s.name === 'Body of uterus')?.def).toBe('female:uterus');
  });
});

describe('female adapted structures', () => {
  const f = female as { name: string; source?: string }[];
  it('are labelled and include no male-only anatomy', () => {
    const adapted = f.filter((s) => s.source === 'adapted');
    expect(adapted.length).toBeGreaterThan(1000);
    expect(f.filter((s) => /prostat|testi|penis|scrot|deferens|seminal|epididym/i.test(s.name))).toEqual([]);
  });
});
