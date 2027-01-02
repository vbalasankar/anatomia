import { MOTIONS, uniforms, type Motion } from './scene/motion';
import type { Note } from './data/catalog';
import { create } from 'zustand';
import { event } from './analytics';
import type { Structure, SystemId } from './data/catalog';

export type View = 'front' | 'back' | 'left' | 'right' | 'top';
type Command = { n: number; kind: 'view'; view: View } | { n: number; kind: 'fit'; at?: [number, number, number]; r?: number } | { n: number; kind: 'reset' };
type CommandInput = { kind: 'view'; view: View } | { kind: 'fit'; at?: [number, number, number]; r?: number } | { kind: 'reset' };

export type Sex = 'male' | 'female';
/** A clicked place: the square around it. While it is set, everything but the clicked part is faded. */
export interface Spot { center: [number, number, number]; half: number }

interface State {
  sex: Sex;
  setSex: (sex: Sex) => void;
  zoomOnClick: boolean;
  spot: Spot | null;
  theme: 'dark' | 'light';
  reading: string | null;                       // structure id open in the full article reader
  deep: string[];                               // tissue views opened, outermost first (empty: body view)
  goDeep: (scene: string) => void;
  here: { tissue: string; label: string }[];     // other tissues under the pointer when a view was scrolled into
  probe: boolean;                               // load organ layers so that zooming can reach them
  leaveDeep: () => void;
  byId: Map<string, Structure>;
  definitions: Record<string, string>;
  notes: Record<string, Note>;
  visible: Partial<Record<SystemId, boolean>>;
  opacity: Partial<Record<SystemId, number>>;
  selected: string[];
  hovered: string | null;
  removed: string[];            // dissection stack (also used for "hide")
  isolate: boolean;
  ghost: boolean;               // fade everything except the selection
  dissect: boolean;
  explode: number;
  attach: boolean;              // see-through muscle so its origin/insertion patches are visible
  drawn: boolean;               // female only: show the simplified, app-drawn muscles and ligaments
  fascia: boolean;              // deep fascia, bursae and sheaths hide the muscles, so off by default
  ortho: boolean;
  phong: boolean;
  ao: boolean;
  command: Command | null;
  motion: Motion | null;                        // which animation is playing
  play: (m: Motion) => void;                    // start it, or stop it if it is already playing
  cases: boolean;                               // clinical case panel open
  quiz: boolean;                                // quiz panel open: names are hidden everywhere else
  quizClick: ((id: string) => void) | null;     // set while a quiz owns clicks on the model
  set: (p: Partial<State>) => void;
  select: (id: string | null, additive?: boolean) => void;
  remove: (ids: string[]) => void;
  run: (c: CommandInput) => void;
  preset: (systems: SystemId[]) => void;
}

let before: Pick<State, 'visible' | 'opacity'> | null = null; // the view when a motion started, put back on stop
const cache: Partial<Record<Sex, Map<string, Structure>>> = {};
/** Load (once) and activate one body. byId and sex change together so models never see the other body's records. */
export async function loadBody(sex: Sex) {
  if (!cache[sex]) {
    const file = sex === 'male' ? 'structures' : 'structures-female';
    const r = await fetch(`${import.meta.env.BASE_URL}data/${file}.json`);
    if (!r.ok) throw new Error(`${file}: ${r.status}`);
    cache[sex] = new Map(((await r.json()) as Structure[]).map((x) => [x.id, x]));
  }
  useStore.setState({
    sex, byId: cache[sex]!, deep: [], here: [], probe: false, selected: [], spot: null, hovered: null, removed: [], isolate: false, ghost: false, dissect: false, explode: 0, reading: null, motion: null,
    visible: { muscular: true, skeletal: true },
    opacity: {},
  });
  useStore.getState().run({ kind: 'reset' });
}

function initialTheme(): 'dark' | 'light' {
  try { const t = localStorage.getItem('anatomia.theme'); if (t === 'dark' || t === 'light') return t; } catch { /* no storage */ }
  return window.matchMedia?.('(prefers-color-scheme: light)').matches ? 'light' : 'dark';
}

export const useStore = create<State>((set, get) => ({
  deep: [],
  here: [],
  probe: false,
  goDeep: (scene) => { event('tissue_view_opened', { scene }); set({ deep: [...get().deep, scene] }); },
  leaveDeep: () => set({ deep: get().deep.slice(0, -1), here: get().deep.length > 1 ? get().here : [] }),
  sex: 'male', setSex: (sex) => { event('body_switched', { sex }); void loadBody(sex); }, zoomOnClick: true, spot: null, theme: initialTheme(), reading: null,
  byId: new Map(), definitions: {}, notes: {},
  visible: { muscular: true, skeletal: true }, opacity: {},
  selected: [], hovered: null, removed: [],
  isolate: false, ghost: false, dissect: false, explode: 0, attach: false, motion: null, fascia: false, drawn: true, ortho: false, phong: false, ao: true,
  command: null, cases: false, quiz: false, quizClick: null,
  set: (p) => {
    const s = get();
    if (p.cases === true && !s.cases) event('cases_opened');
    if (p.quiz === true && !s.quiz) event('quiz_opened');
    if (p.theme && p.theme !== s.theme) event('theme_changed', { theme: p.theme });
    set(p);
  },
  select: (id, additive) => {
    const cur = get().selected;
    if (id) event('structure_selected', { id, additive: !!additive });
    if (!id) return set({ deep: [], here: [], selected: [], isolate: false, spot: null, ...(get().spot ? { ghost: false } : {}) });
    set({ deep: [], here: [], spot: null, selected: additive ? (cur.includes(id) ? cur.filter((x) => x !== id) : [...cur, id]) : [id] });
  },
  remove: (ids) => set({ removed: [...get().removed, ...ids], selected: [], hovered: null, isolate: false }),
  run: (c) => set({ deep: [], here: [], command: { ...c, n: (get().command?.n ?? 0) + 1 } as Command }),
  play: (id) => {
    const { motion, visible, opacity, run } = get();
    if (motion === id) { set({ motion: null, visible: before?.visible ?? visible, opacity: before?.opacity ?? {} }); return run({ kind: 'reset' }); }
    event('motion_played', { motion: id });
    if (!motion) before = { visible, opacity };
    const show = MOTIONS.find((m) => m.id === id)!.show;
    set({ motion: id, visible: Object.fromEntries(show.map((s) => [s, true])), removed: [], selected: [], isolate: false, explode: 0, opacity: { skeletal: 0.22 } });
    // see-through bones (the heartbeat drops them altogether), and move in close for the chest
    if (id === 'nerve') run({ kind: 'reset' });
    else run({ kind: 'fit', at: (id === 'heart' ? uniforms.uHeart.value : uniforms.uChest.value).toArray() });
  },
  preset: (systems) => set({ deep: [], here: [], motion: null, ...(get().motion ? { opacity: {} } : {}), visible: Object.fromEntries(systems.map((s) => [s, true])), removed: [], isolate: false }),
}));
