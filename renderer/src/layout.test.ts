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

test('Nested baselines take no longer than other layouts', () => {
  let element: Element = { type: 'Text', text: 'x' };
  for (let i = 0; i < 40; i++) {
    element = { type: 'Row', alignItems: 'baseline', children: [element] };
  }
  assert.equal(layout(element, { width: 100 }, measure).get('')!.height, 24);
});

test('A grid stays small, whatever its settings are', () => {
  const children: Element[] = [{ type: 'Rectangle', width: 1, height: 1, columnSpan: 1e9, rowSpan: 1e9 }];
  assert.equal(layout({ type: 'Grid', minColumnWidth: 1e-9, children }, { width: 1000 }, measure).get('/children/0')!.width, 1);
});

test('An element that the rules don\'t cover is an error, and not one without a size', () => {
  const inside: Element = { type: 'PressArea', label: 'x', child: { type: 'Text', text: 'x' } };
  assert.throws(() => layout({ type: 'Row', children: [inside] }, { width: 100 }, measure), /PressArea/);
});
