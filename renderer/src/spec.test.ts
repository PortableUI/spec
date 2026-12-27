import assert from 'node:assert/strict';
import { readdirSync, readFileSync } from 'node:fs';
import { test } from 'node:test';
import { Scene } from './scene.ts';
import type { Canvas } from './types.ts';

/** A test from graphics/tests. The README there describes the format. */
interface SpecTest {
  description: string;
  canvas: string;
  reducedMotion?: boolean;
  steps: { at: number; update?: string; shows?: Record<string, number | string> }[];
}

const folder = new URL('../../graphics/tests/', import.meta.url);
const read = <T>(path: string): T => JSON.parse(readFileSync(new URL(path, folder), 'utf8'));

/** The value on screen for a JSON Pointer into the canvas. */
function shown(scene: Scene, pointer: string): number | string | undefined {
  return pointer
    .split('/')
    .slice(1)
    .reduce<any>((value, name) => value?.[name], scene.shown);
}

const channels = (color: string): number[] => color.slice(1).match(/../g)!.map((pair) => parseInt(pair, 16));

for (const file of readdirSync(folder).filter((name) => name.endsWith('.json'))) {
  const { description, canvas, reducedMotion, steps } = read<SpecTest>(file);
  test(`${file}: ${description}`, () => {
    const scene = new Scene(read<Canvas>(canvas));
    scene.reducedMotion = reducedMotion ?? false;
    for (const { at, update, shows } of steps) {
      scene.tick(at);
      if (update) {
        const isMoving = scene.tick(at);
        scene.update(read<Canvas>(update));
        // Time zero is now, and only something at rest needs a frame to learn that.
        if (!isMoving) {
          scene.tick(at);
        }
      }
      for (const [pointer, expected] of Object.entries(shows ?? {})) {
        const actual = shown(scene, pointer);
        const message = `${pointer} at ${at} ms is ${actual}, not ${expected}`;
        if (typeof expected === 'number') {
          assert.ok(Math.abs(Number(actual) - expected) <= 0.001, message);
        } else {
          const wanted = channels(expected);
          assert.ok(channels(String(actual)).every((value, i) => Math.abs(value - wanted[i]) <= 1), message);
        }
      }
    }
  });
}
