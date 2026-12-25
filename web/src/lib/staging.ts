/** From the words of a plan to numbers. Without imports that need a browser, so tests/scene.mjs can check it. */
import type { Vec } from '@/scene/types';

export type Side = 'front' | 'front-left' | 'left' | 'back-left' | 'back' | 'back-right' | 'right' | 'front-right';
export interface Box { min: Vec; max: Vec }

const TURNS: Record<Side, number> = { front: 0, 'front-right': 45, right: 90, 'back-right': 135, back: 180, 'back-left': -135, left: -90, 'front-left': -45 };
const rad = Math.PI / 180;
const round = (numbers: number[]) => numbers.map((number) => +number.toFixed(4)) as Vec;

/** Away from the middle: `front` is +Z, towards the viewer, and `right` +X. */
export function direction(side: Side, elevation = 0): Vec {
  const turn = TURNS[side] * rad, up = elevation * rad;
  return round([Math.sin(turn) * Math.cos(up), Math.sin(up), Math.cos(turn) * Math.cos(up)]);
}

export const middle = ({ min, max }: Box): Vec => min.map((low, axis) => (low + max[axis]!) / 2) as Vec;
export const radius = ({ min, max }: Box) => Math.max(0.01, Math.hypot(...min.map((low, axis) => max[axis]! - low)) / 2);
export const along = (from: Vec, way: Vec, distance: number): Vec => round(from.map((start, axis) => start + way[axis]! * distance));
export const union = (boxes: Box[]): Box => ({ min: [0, 1, 2].map((axis) => Math.min(...boxes.map(({ min }) => min[axis]!))) as Vec, max: [0, 1, 2].map((axis) => Math.max(...boxes.map(({ max }) => max[axis]!))) as Vec });

/** How high each thing starts: on the ground, on top of the thing it names, or where the plan says. */
export function settle(things: Array<{ name: string; on: string; bottom: number; height: number }>): number[] {
  const same = (a: string, b: string) => a.trim().toLowerCase() === b.trim().toLowerCase();
  const low = (index: number, above: number[]): number => {
    const { on, bottom } = things[index]!;
    if (same(on, 'ground')) return 0;
    const find = (fits: (name: string) => boolean) => things.findIndex(({ name }, other) => other !== index && !above.includes(other) && fits(name));
    const start = on.trim().toLowerCase().replace(/[^\p{L}\p{N}]+$/u, '');
    let carrier = find((name) => same(name, on));
    // A small model shortens a name now and then.
    if (carrier < 0 && start.length > 2) carrier = find((name) => name.trim().toLowerCase().startsWith(start));
    return carrier < 0 ? bottom : low(carrier, [...above, index]) + things[carrier]!.height;
  };
  return things.map((_, index) => low(index, []));
}

const HEIGHTS = { low: 3, eye: 14, high: 32, top: 62 };
const DISTANCES = { close: 0.85, normal: 1.15, wide: 1.8 };

/** Where the camera sees all of the box, or less of it when it is `close`. */
export function viewOf(box: Box, side: Side, height: keyof typeof HEIGHTS, distance: keyof typeof DISTANCES, fov: number): { position: Vec; target: Vec; away: number } {
  const target = round(middle(box));
  const away = radius(box) / Math.sin((fov / 2) * rad) * DISTANCES[distance];
  return { position: along(target, direction(side, HEIGHTS[height]), away), target, away };
}

/** Moves a box on the ground out of the subject, and to the side if it would hide it from the camera. */
export function clear(box: Box, subject: Box, camera: Side): Vec {
  const apart = (a: Box, b: Box, axis: number) => a.min[axis]! >= b.max[axis]! || a.max[axis]! <= b.min[axis]!;
  const at = middle(box), centre = middle(subject);
  const shift: Vec = [0, 0, 0];
  const push = (axis: 0 | 2) => {
    const sign = at[axis] < centre[axis] ? -1 : 1;
    const gap = (box.max[axis] - box.min[axis] + subject.max[axis] - subject.min[axis]) / 2 * 1.05;
    shift[axis] = Math.max(0, gap - Math.abs(at[axis] - centre[axis])) * sign;
  };
  const inside = ![0, 1, 2].some((axis) => apart(box, subject, axis));
  const [x, , z] = direction(camera);
  const across = Math.abs(x) > Math.abs(z) ? 2 : 0, depth = across === 0 ? 2 : 0;
  const before = (at[depth] - centre[depth]) * (depth === 2 ? z : x) > 0;
  const tall = box.max[1] - box.min[1] > (subject.max[1] - subject.min[1]) * 0.25;
  if ((before && tall && !apart(box, subject, across)) || (inside && before)) push(across);
  else if (inside) push(Math.abs(at[0] - centre[0]) >= Math.abs(at[2] - centre[2]) ? 0 : 2);
  return round(shift);
}
