import { track } from '@vercel/analytics';

type Value = string | number | boolean | null;

/** Custom event that never throws: analytics must not break the viewer. */
export function event(name: string, props?: Record<string, Value>) {
  try { track(name, props); } catch { /* blocked or offline */ }
}
