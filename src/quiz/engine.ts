/** Pure quiz logic: question pool, Leitner spaced repetition, progress statistics. No React, no DOM. */
import { isWrapping, type Structure, type SystemId } from '../data/catalog';

export interface Item { key: string; name: string; system: SystemId; group: string; ids: string[] }
export interface Card { box: number; due: number; right: number; wrong: number; name: string; system: SystemId; group: string }
export type Progress = Record<string, Card>;

const DAY = 86_400_000;
export const INTERVALS = [60_000, DAY, 3 * DAY, 7 * DAY, 16 * DAY, 35 * DAY];

/** One item per named structure; left and right are the same item. */
export function buildPool(all: Iterable<Structure>, system: SystemId | 'all'): Item[] {
  const items = new Map<string, Item>();
  for (const s of all) {
    if (s.attachment || isWrapping(s) || /\bcells of\b/i.test(s.name) || // internal air cells: not fair questions
         (system !== 'all' && s.system !== system)) continue;
    const key = `${s.system}:${s.name}`;
    const item = items.get(key) ?? { key, name: s.name, system: s.system, group: s.path[s.path.length - 1] ?? '', ids: [] };
    item.ids.push(s.id);
    items.set(key, item);
  }
  return [...items.values()];
}

export function shuffle<T>(list: T[], rnd = Math.random): T[] {
  const a = [...list];
  for (let i = a.length - 1; i > 0; i--) { const j = Math.floor(rnd() * (i + 1)); [a[i], a[j]] = [a[j], a[i]]; }
  return a;
}

/** Due reviews first (weakest box first), then unseen items, then the rest by due date. */
export function pickRound(pool: Item[], progress: Progress, n: number, now: number, rnd = Math.random): Item[] {
  const mixed = shuffle(pool, rnd);
  const due = mixed.filter((i) => progress[i.key] && progress[i.key].due <= now).sort((a, b) => progress[a.key].box - progress[b.key].box);
  const fresh = mixed.filter((i) => !progress[i.key]);
  const later = mixed.filter((i) => progress[i.key] && progress[i.key].due > now).sort((a, b) => progress[a.key].due - progress[b.key].due);
  return shuffle([...due, ...fresh, ...later].slice(0, n), rnd);
}

/** Four choices; distractors come from the same group first, then the same system, so they are plausible. */
export function options(target: Item, pool: Item[], rnd = Math.random): string[] {
  const near = shuffle(pool.filter((i) => i.name !== target.name && i.system === target.system && i.group === target.group), rnd);
  const far = shuffle(pool.filter((i) => i.name !== target.name && !(i.system === target.system && i.group === target.group)), rnd);
  const wrong = [...new Set([...near, ...far].map((i) => i.name))].slice(0, 3);
  return shuffle([target.name, ...wrong], rnd);
}

export function record(progress: Progress, item: Item, correct: boolean, now: number): Progress {
  const old = progress[item.key];
  const box = correct ? Math.min((old?.box ?? 0) + 1, INTERVALS.length - 1) : 0;
  return {
    ...progress,
    [item.key]: {
      box, due: now + INTERVALS[box], name: item.name, system: item.system, group: item.group,
      right: (old?.right ?? 0) + (correct ? 1 : 0), wrong: (old?.wrong ?? 0) + (correct ? 0 : 1),
    },
  };
}

export interface Stat { label: string; right: number; total: number }
export function statsBy(progress: Progress, field: 'system' | 'group'): Stat[] {
  const out = new Map<string, Stat>();
  for (const c of Object.values(progress)) {
    const label = c[field] || 'Other';
    const s = out.get(label) ?? { label, right: 0, total: 0 };
    s.right += c.right; s.total += c.right + c.wrong;
    out.set(label, s);
  }
  return [...out.values()].sort((a, b) => a.right / a.total - b.right / b.total || b.total - a.total);
}
