import assert from 'node:assert/strict';
import { readdirSync, readFileSync } from 'node:fs';
import { test } from 'node:test';
import { layout, type Measure } from './layout.ts';
import type { Element } from './types.ts';

/** A test from layout/tests. The README there describes the format and the font. */
interface LayoutTest {
  description: string;
  width: number;
  height?: number;
  element: Element;
  places: Record<string, [x: number, y: number, width: number, height: number]>;
}

const measure: Measure = (text, width) => {
  const { fontSize = 16 } = text;
  const lineHeight = fontSize * (text.type === 'Text' ? (text.lineHeight ?? 1.5) : 1.5);
  const words = text.text.split(' ').map((word) => (word.length * fontSize) / 2);
  const lines = [0];
  for (const word of words) {
    const used = lines.at(-1)! && lines.at(-1)! + fontSize / 2;
    if (text.type === 'Text' && used > 0 && used + word > width) {
      lines.push(word);
    } else {
      lines[lines.length - 1] = used + word;
    }
  }
  return {
    width: Math.max(...lines),
    height: lines.length * lineHeight,
    longestWord: Math.max(...words),
    baseline: lineHeight / 2 + fontSize * 0.3
  };
};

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
