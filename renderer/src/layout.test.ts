import assert from 'node:assert/strict';
import { readdirSync, readFileSync } from 'node:fs';
import { test } from 'node:test';
import { layout } from './layout.ts';
import { measure } from './made-up-font.ts';
import type { Element } from './types.ts';

/** A test from layout/tests. The README there describes the format and the font. */
interface LayoutTest {
  description: string;
  width: number;
  height?: number;
  element: Element;
  places: Record<string, [x: number, y: number, width: number, height: number]>;
}

const folder = new URL('../../layout/tests/', import.meta.url);
for (const file of readdirSync(folder).filter((name) => name.endsWith('.json'))) {
  const { description, width, height, element, places }: LayoutTest = JSON.parse(
    readFileSync(new URL(file, folder), 'utf8')
  );
  test(`${file}: ${description}`, () => {
    const actual = layout(element, { width, height }, measure);
    for (const [path, expected] of Object.entries(places)) {
      const place = actual.get(path)!;
      const numbers = [place.x, place.y, place.width, place.height];
      assert.ok(numbers.every((value, i) => Math.abs(value - expected[i]) <= 0.001), `${path} is at ${numbers}, not ${expected}`);
    }
  });
}
