/** Axis-aligned box in model space: +x = subject's left, +y = superior, +z = anterior; x = 0 is the median plane. */
export interface Box { min: { x: number; y: number; z: number }; max: { x: number; y: number; z: number } }
type Axis = 'x' | 'y' | 'z';

export function comparePosition(a: Box, b: Box): string[] {
  const centre = (box: Box, k: Axis) => (box.min[k] + box.max[k]) / 2;
  const half = (box: Box, k: Axis) => (box.max[k] - box.min[k]) / 2;
  // only report a direction when the centres differ by more than 5 mm and a quarter of the combined half-sizes
  const clear = (d: number, k: Axis) => Math.abs(d) > Math.max(0.005, 0.25 * (half(a, k) + half(b, k)));
  const out: string[] = [];
  const dy = centre(a, 'y') - centre(b, 'y');
  if (clear(dy, 'y')) out.push(dy > 0 ? 'superior' : 'inferior');
  const dz = centre(a, 'z') - centre(b, 'z');
  if (clear(dz, 'z')) out.push(dz > 0 ? 'anterior' : 'posterior');
  const dx = Math.abs(centre(a, 'x')) - Math.abs(centre(b, 'x'));
  if (clear(dx, 'x')) out.push(dx < 0 ? 'medial' : 'lateral');
  return out;
}
