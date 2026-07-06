/** Animations as numbers: what a track says at a time, and where an animation is after a while. */
import type { Animation, Ease, Key, Vec } from './types';

const EASE: Record<Ease, (x: number) => number> = {
  linear: (x) => x,
  smooth: (x) => x * x * (3 - 2 * x),
  in: (x) => x * x * x,
  out: (x) => 1 - (1 - x) ** 3,
  back: (x) => 1 + 2.70158 * (x - 1) ** 3 + 1.70158 * (x - 1) ** 2,
  hold: () => 0,
};

/** The ease of a key describes the way to the next one. Keys are in order of time. */
export function sample(keys: Key[], time: number): Vec | null {
  const next = keys.findIndex(({ t }) => t > time);
  if (next <= 0) return (next === 0 ? keys[0] : keys.at(-1))?.v ?? null;
  const from = keys[next - 1]!, to = keys[next]!;
  const x = EASE[from.ease]((time - from.t) / (to.t - from.t));
  return from.v.map((value, axis) => value + (to.v[axis]! - value) * x) as Vec;
}

export interface Playhead { time: number; direction: 1 | -1; playing: boolean }

/** Moves on by `delta` seconds. True if the animation has come to its end. */
export function advance(head: Playhead, { duration, loop, speed }: Pick<Animation, 'duration' | 'loop' | 'speed'>, delta: number): boolean {
  const time = head.time + delta * speed * head.direction;
  if (time >= 0 && time <= duration) {
    head.time = time;
    return false;
  }
  if (loop === 'repeat') {
    head.time = ((time % duration) + duration) % duration;
    return false;
  }
  if (loop === 'pingpong') {
    // Never more than one turn, however long the page was asleep.
    head.time = Math.max(0, Math.min(duration, time < 0 ? -time : 2 * duration - time));
    head.direction = time < 0 ? 1 : -1;
    return false;
  }
  head.time = time < 0 ? 0 : duration;
  head.playing = false;
  return true;
}
