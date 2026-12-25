// Self-check of what is calculated in the browser. node tests/scene.mjs, Node 22.18 or later
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { advance, sample } from '../web/src/scene/animate.ts';
import { clear, direction, settle, viewOf } from '../web/src/lib/staging.ts';
import { evaluate, money, preselected } from '../web/src/scene/configurator.ts';

// The same cases as in tests/check.php. The browser never sends what is not possible, so it drops it.
const { configurator, valid, invalid } = JSON.parse(readFileSync(new URL('./configurator.json', import.meta.url), 'utf8'));
const close = (a, b) => assert.ok(Math.abs(a - b) < 1e-9, `${a} is not ${b}`);
for (const { selection, extra, lines } of valid) {
  const result = evaluate(configurator, selection);
  close(result.extra, extra);
  assert.equal(result.complete, true);
  assert.equal(Object.keys(result.selection).length, lines);
  assert.deepEqual(evaluate(configurator, result.selection).selection, result.selection);
}
for (const [what, selection] of Object.entries(invalid)) {
  const result = evaluate(configurator, selection);
  assert.ok(!result.complete || JSON.stringify(result.selection) !== JSON.stringify(selection), what);
}
assert.deepEqual(preselected(configurator).size, ['small']);

const shop = { factor: 1.19, format: { symbol: '€', pattern: '%2$s\u00a0%1$s', decimals: 2, decimal: ',', thousand: '.' } };
assert.equal(money(1000, shop), '1.190,00\u00a0€');
assert.equal(money(1234567.891, { ...shop, factor: 1 }), '1.234.567,89\u00a0€');
assert.equal(money(-5, { ...shop, factor: 1 }, true), '−5,00\u00a0€');
assert.equal(money(5, { factor: 1, format: { symbol: '$', pattern: '%1$s%2$s', decimals: 0, decimal: '.', thousand: ',' } }, true), '+$5');

const keys = [{ t: 1, v: [0, 0, 0], ease: 'linear' }, { t: 3, v: [10, 0, -4], ease: 'hold' }, { t: 4, v: [20, 0, 0], ease: 'smooth' }];
assert.deepEqual(sample(keys, 0), [0, 0, 0]);
assert.deepEqual(sample(keys, 2), [5, 0, -2]);
assert.deepEqual(sample(keys, 3.9), [10, 0, -4]);
assert.deepEqual(sample(keys, 9), [20, 0, 0]);
assert.equal(sample([], 1), null);

const head = (time, direction = 1) => ({ time, direction, playing: true });
let at = head(1.9);
assert.equal(advance(at, { duration: 2, loop: 'once', speed: 1 }, 0.5), true);
assert.deepEqual(at, { time: 2, direction: 1, playing: false });
at = head(0.1, -1);
assert.equal(advance(at, { duration: 2, loop: 'once', speed: 1 }, 0.5), true);
assert.equal(at.time, 0);
at = head(1.5);
advance(at, { duration: 2, loop: 'repeat', speed: 2 }, 0.5);
close(at.time, 0.5);
at = head(1.5);
advance(at, { duration: 2, loop: 'pingpong', speed: 1 }, 1);
close(at.time, 1.5);
assert.equal(at.direction, -1);
// Scenes planned by the AI: nothing stands in the subject or in front of it, and the camera sees all of it.
const chair = { min: [-0.5, 0, -0.5], max: [0.5, 1, 0.5] };
const cube = (x, z, size = 0.4) => ({ min: [x - size / 2, 0, z - size / 2], max: [x + size / 2, size, z + size / 2] });
assert.deepEqual(direction('front'), [0, 0, 1]);
assert.ok(direction('left')[0] < 0 && direction('back-right')[0] > 0 && direction('back-right')[2] < 0);
assert.deepEqual(clear(cube(2, 0), chair, 'front'), [0, 0, 0]);
const inside = clear(cube(0.1, -0.3), chair, 'front');
assert.ok(-0.3 + inside[2] + 0.2 <= -0.5, 'behind it instead of in it');
const hiding = clear(cube(-0.1, 1.5), chair, 'front');
assert.ok(-0.1 + hiding[0] + 0.2 <= -0.5 && hiding[2] === 0, 'beside it instead of in front of it');
assert.deepEqual(clear(cube(-0.1, 1.5, 0.1), chair, 'front'), [0, 0, 0], 'small things hide nothing');
const seen = viewOf(chair, 'front', 'eye', 'normal', 35);
assert.deepEqual(seen.target, [0, 0.5, 0]);
assert.ok(seen.position[2] > 2 && Math.abs(Math.hypot(seen.position[1] - 0.5, seen.position[2]) - seen.away) < 0.01);

const thing = (name, on, height, bottom = 9) => ({ name, on, height, bottom });
assert.deepEqual(settle([thing('Ball', 'top', 0.2), thing('Top', 'Leg', 0.1), thing('Leg', 'ground', 0.7), thing('Eye', 'free', 0.1, 1.5)]).map((low) => +low.toFixed(2)), [0.8, 0.7, 0, 1.5], 'things stand on each other, in any order');
assert.equal(settle([thing('Holztisch', 'ground', 0.5), thing('Kugel', 'Holzt, ', 0.2)])[1], 0.5, 'a shortened name');
assert.deepEqual(settle([thing('A', 'B', 1, 3), thing('B', 'A', 1, 4)]).length, 2, 'two that carry each other do not hang the page');

console.log('All checks passed.');
