import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { test } from 'node:test';
import { arcPath } from './arc.ts';
import { fromLab, toLab } from './color.ts';
import { Scene } from './scene.ts';
import type { Drawing } from './types.ts';

const load = (name: string): Drawing =>
  JSON.parse(readFileSync(new URL(`../../graphics/examples/${name}.json`, import.meta.url), 'utf8'));
const sweep = (scene: Scene) => scene.items[1].number('sweepAngle').toFixed(3);

test('the frame rate does not change the result', () => {
  const scene = new Scene(load('gauge'));
  scene.update(load('gauge-90'));
  for (let t = 0; t <= 200; t += 8) {
    scene.tick(t);
  }
  assert.equal(sweep(scene), '205.508');
});

test('without a transition, a change is immediate', () => {
  const at = (sweepAngle: number): Drawing => ({
    type: 'Drawing',
    viewWidth: 100,
    viewHeight: 100,
    children: [{ type: 'Arc', cx: 50, cy: 50, radius: 40, sweepAngle }]
  });
  const scene = new Scene(at(10));
  scene.update(at(200));
  assert.equal(scene.tick(0), false);
  assert.equal(scene.items[0].number('sweepAngle'), 200);
});

test('colors survive a round trip', () => {
  for (const color of ['#2563eb', '#dc2626', '#000000', '#ffffff', '#2563eb80']) {
    assert.equal(fromLab(toLab(color)), color);
  }
});

test('arc paths go the way the sweep says', () => {
  assert.equal(arcPath(50, 50, 40, 0, 90), 'M90 50A40 40 0 0 1 50 90');
  assert.equal(arcPath(50, 50, 40, 0, -90), 'M90 50A40 40 0 0 0 50 10');
  assert.equal(arcPath(50, 50, 40, 135, 270).split(' 0 ')[1].slice(0, 3), '1 1');
  assert.equal(arcPath(50, 50, 40, 0, 0), '');
  assert.match(arcPath(50, 50, 40, 0, 360), /Z$/);
  assert.equal(arcPath(50, 50, 40, 0, 400), arcPath(50, 50, 40, 0, 360));
});
