import { describe, expect, it } from 'vitest';
import type { Structure } from '../data/catalog';
import { comparePosition } from '../data/relations';
import { buildPool, INTERVALS, options, pickRound, record, statsBy, type Progress } from './engine';

const s = (id: string, name: string, extra: Partial<Structure> = {}): Structure =>
  ({ id, name, side: '', system: 'skeletal', material: 'Bone', path: ['Leg'], ...extra });
const all = [s('1', 'Femur', { side: 'l' }), s('2', 'Femur', { side: 'r' }), s('3', 'Tibia'), s('4', 'Fibula'), s('5', 'Patella'),
  s('6', 'Skull', { path: ['Head'] }), s('7', 'X', { attachment: 'origin' })];

describe('quiz engine', () => {
  const pool = buildPool(all, 'skeletal');
  it('merges sides and drops attachment patches', () => {
    expect(pool.map((i) => i.name).sort()).toEqual(['Femur', 'Fibula', 'Patella', 'Skull', 'Tibia']);
    expect(pool.find((i) => i.name === 'Femur')!.ids).toEqual(['1', '2']);
  });
  it('offers four distinct choices including the answer, preferring the same group', () => {
    const o = options(pool.find((i) => i.name === 'Femur')!, pool);
    expect(new Set(o).size).toBe(4);
    expect(o).toContain('Femur');
    expect(o).not.toContain('Skull');
  });
  it('promotes on success, resets on failure', () => {
    let p: Progress = record({}, pool[0], true, 0);
    p = record(p, pool[0], true, 0);
    expect(p[pool[0].key]).toMatchObject({ box: 2, due: INTERVALS[2], right: 2 });
    p = record(p, pool[0], false, 0);
    expect(p[pool[0].key]).toMatchObject({ box: 0, wrong: 1 });
    expect(statsBy(p, 'system')).toEqual([{ label: 'skeletal', right: 2, total: 3 }]);
  });
  it('asks due items before unseen ones and postpones items not yet due', () => {
    const p = record({}, pool[0], false, 0);
    expect(pickRound(pool, p, 1, INTERVALS[0] + 1)[0].key).toBe(pool[0].key);
    expect(pickRound(pool, p, 4, 0).map((i) => i.key)).not.toContain(pool[0].key);
  });
});

describe('comparePosition', () => {
  const box = (x: number, y: number, z: number) => ({ min: { x: x - 0.01, y: y - 0.01, z: z - 0.01 }, max: { x: x + 0.01, y: y + 0.01, z: z + 0.01 } });
  it('uses anatomical directions, with medial/lateral measured from the midline', () => {
    expect(comparePosition(box(-0.02, 1.2, 0.1), box(-0.2, 1.0, 0))).toEqual(['superior', 'anterior', 'medial']);
  });
  it('says nothing when centres coincide', () => expect(comparePosition(box(0, 1, 0), box(0, 1, 0))).toEqual([]));
});
