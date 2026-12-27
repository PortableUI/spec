import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { test } from 'node:test';
import { fromLab, toLab } from './color.ts';
import { Scene } from './scene.ts';
import type { Arc, Canvas, Element, Polyline, Rectangle } from './types.ts';

const load = (name: string): Canvas =>
  JSON.parse(readFileSync(new URL(`../../graphics/examples/${name}.json`, import.meta.url), 'utf8'));
const viewBox = { width: 100, height: 100 };
const canvas = (...children: Element[]): Canvas => ({ type: 'Canvas', viewBox, children });
const transition = { movement: { type: 'tween', duration: 100, easing: { x1: 0.5, y1: 0.5, x2: 0.5, y2: 0.5 } } } as const;

/** The first element halfway through a change that moves evenly. */
function halfway<T extends Element>(from: T, to: T): T {
  const scene = new Scene(canvas({ ...from, transition }));
  scene.update(canvas({ ...to, transition }));
  scene.tick(0);
  scene.tick(50);
  return scene.shown.children![0] as T;
}

test('the frame rate does not change the result', () => {
  const scene = new Scene(load('gauge'));
  scene.update(load('gauge-90'));
  for (let t = 0; t <= 200; t += 8) {
    scene.tick(t);
  }
  assert.equal((scene.shown.children![1] as Arc).sweepAngle.toFixed(3), '205.508');
});

test('without a transition, a change is immediate', () => {
  const at = (sweepAngle: number) => canvas({ type: 'Arc', cx: 50, cy: 50, r: 40, sweepAngle });
  const scene = new Scene(at(10));
  scene.update(at(200));
  assert.equal(scene.tick(0), false);
  assert.equal((scene.shown.children![0] as Arc).sweepAngle, 200);
});

test('points move one by one, or jump when their number changes', () => {
  const line = (...ys: number[]): Polyline => ({ type: 'Polyline', points: ys.map((y, x) => ({ x, y })) });
  assert.deepEqual(halfway(line(0, 10), line(10, 30)).points.map(({ y }) => Math.round(y)), [5, 20]);
  assert.deepEqual(halfway(line(0, 10), line(10, 30, 50)).points.map(({ y }) => y), [10, 30, 50]);
});

test('transforms move step by step, or jump when the steps differ', () => {
  const box = (transform: Rectangle['transform']): Rectangle => ({ type: 'Rectangle', width: 10, height: 10, transform });
  const [turn] = halfway(box([{ type: 'rotate', degrees: 0 }]), box([{ type: 'rotate', degrees: 90 }])).transform!;
  assert.equal(turn.type === 'rotate' && turn.degrees.toFixed(3), '45.000');
  const scaled = halfway(box([{ type: 'rotate', degrees: 0 }]), box([{ type: 'scale', x: 2 }]));
  assert.deepEqual(scaled.transform, [{ type: 'scale', x: 2, y: 2, cx: 0, cy: 0 }]);
});

test('elements in groups and clips move too', () => {
  const at = (r: number): Canvas => {
    const circle = { type: 'Circle', cx: 0, cy: 0, r } as const;
    return canvas({ type: 'Group', clip: { ...circle, transition }, children: [{ ...circle, transition }] });
  };
  const scene = new Scene(at(10));
  scene.update(at(20));
  scene.tick(0);
  scene.tick(50);
  const [group] = scene.shown.children as [any];
  assert.equal(Math.round(group.clip.r), 15);
  assert.equal(Math.round(group.children[0].r), 15);
});

test('a percentage moves like the number it stands for', () => {
  const line = (x2: any): Element => ({ type: 'Line', x1: 0, y1: 0, x2, y2: 0 });
  assert.equal(Math.round((halfway(line(20), line('80%')) as { x2: number }).x2), 50);
});

test('colors survive a round trip', () => {
  for (const color of ['#2563eb', '#dc2626', '#000000', '#ffffff', '#2563eb80']) {
    assert.equal(fromLab(toLab(color)), color);
  }
});

test('a canvas in a canvas animates, and so does what it holds', () => {
  const inner = (x: number, r: number): Canvas => ({
    type: 'Canvas', x, viewBox, transition, children: [{ type: 'Circle', r, transition }]
  });
  const shown = halfway<Canvas>(inner(0, 10), inner(20, 30));
  assert.equal(Math.round(shown.x!), 10);
  assert.equal(Math.round((shown.children![0] as { r: number }).r), 20);
});

/** The first child's radius. */
const radius = (scene: Scene, i = 0) => (scene.shown.children![i] as { r: number }).r;

test('a value goes on moving while new targets keep coming', () => {
  const at = (r: number) => canvas({ type: 'Circle', r, transition });
  const scene = new Scene(at(10));
  scene.update(at(11));
  for (let frame = 0; frame < 60; frame++) {
    scene.tick(frame * 16);
    scene.update(at(12 + frame));
  }
  assert.ok(radius(scene) > 55, `it is still ${radius(scene)}`);
});

test('a value at rest waits for the delay, and a new target during it does not make it longer', () => {
  const at = (r: number) => canvas({ type: 'Circle', r, transition: { ...transition, delay: 100 } });
  const scene = new Scene(at(10));
  scene.update(at(20));
  scene.tick(0);
  scene.tick(90);
  assert.equal(radius(scene), 10);
  scene.update(at(30));
  assert.equal(scene.tick(100), true);
  scene.tick(150);
  assert.equal(Math.round(radius(scene)), 20);
  // It moves, so this one starts at once.
  scene.update(at(20));
  scene.tick(200);
  assert.equal(Math.round(radius(scene)), 20);
  scene.tick(250);
  assert.equal(scene.tick(251), false);
});

test('an element that loses its transition stops waiting', () => {
  const scene = new Scene(canvas({ type: 'Circle', r: 10 }));
  scene.update(canvas({ type: 'Circle', r: 20, transition: { ...transition, delay: 100 } }));
  scene.tick(0);
  scene.update(canvas({ type: 'Circle', r: 30 }));
  assert.equal(scene.tick(10), false);
  assert.equal(radius(scene), 30);
});

test('a line of text without a fill fades from black', () => {
  const at = (fill?: string) => canvas({ type: 'TextLine', text: 'a', fill, transition });
  const scene = new Scene(at());
  scene.update(at('#ffffff'));
  scene.tick(0);
  scene.tick(100);
  assert.notEqual((scene.shown.children![0] as any).fill, '#ffffff');
  scene.tick(5000);
  assert.equal((scene.shown.children![0] as any).fill, '#ffffff');
});

test('a duration of 0 changes at once', () => {
  for (const type of ['spring', 'tween'] as const) {
    const at = (r: number) => canvas({ type: 'Circle', r, transition: { movement: { type, duration: 0 } } });
    const scene = new Scene(at(10));
    scene.update(at(20));
    assert.equal(scene.tick(0), false);
    assert.equal(radius(scene), 20);
  }
});

test('a key is not mixed up with a position, and only the first of two equal keys counts', () => {
  const at = (r: number, ...keys: (string | undefined)[]) =>
    canvas(...keys.map((key, i): Element => ({ type: 'Circle', key, r: r + i })));
  for (const keys of [[undefined, '0'], ['a', 'a']]) {
    const scene = new Scene(at(10, ...keys));
    scene.update(at(50, ...keys));
    scene.tick(0);
    assert.deepEqual([radius(scene), radius(scene, 1)], [50, 51]);
  }
});

test('a view box and the weight of a font move', () => {
  const at = (width: number, fontWeight: number): Canvas => ({
    ...canvas({ type: 'TextLine', text: 'a', fontWeight, transition }), viewBox: { width, height: 10 }, transition
  });
  const scene = new Scene(at(10, 400));
  scene.update(at(20, 700));
  scene.tick(0);
  scene.tick(50);
  assert.equal(Math.round(scene.shown.viewBox!.width), 15);
  assert.equal((scene.shown.children![0] as { fontWeight: number }).fontWeight, 550);
});
