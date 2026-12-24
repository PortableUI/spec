import assert from 'node:assert/strict';
import { test } from 'node:test';
import { arcPath, sectorPath } from './shapes.ts';
import { drawingSvg } from './svg.ts';
import type { Element } from './types.ts';

const svg = (...children: Element[]) =>
  drawingSvg({ type: 'Drawing', viewBox: { width: 200, height: 100 }, children }, 'test');

test('arc paths go the way the sweep says', () => {
  assert.equal(arcPath(50, 50, 40, 0, 90), 'M90 50A40 40 0 0 1 50 90');
  assert.equal(arcPath(50, 50, 40, 0, -90), 'M90 50A40 40 0 0 0 50 10');
  assert.equal(arcPath(50, 50, 40, 135, 270).split(' 0 ')[1].slice(0, 3), '1 1');
  assert.equal(arcPath(50, 50, 40, 0, 0), '');
  assert.match(arcPath(50, 50, 40, 0, 360), /Z$/);
  assert.equal(arcPath(50, 50, 40, 0, 400), arcPath(50, 50, 40, 0, 360));
});

test('sectors reach the center, or the inner edge', () => {
  assert.equal(sectorPath(50, 50, 40, 0, 0, 90), 'M90 50A40 40 0 0 1 50 90L50 50Z');
  assert.equal(sectorPath(50, 50, 40, 20, 0, 90), 'M90 50A40 40 0 0 1 50 90L50 70A20 20 0 0 0 70 50Z');
  assert.equal(sectorPath(50, 50, 40, 40, 0, 90), '');
});

test('a rectangle without a size leaves the same space on every side', () => {
  assert.match(svg({ type: 'Rectangle', x: 10, y: 5, fill: '#ff0000' }), /x="10" y="5" width="180" height="90"/);
});

test('a linear gradient stays square to its line in a wide box', () => {
  const stops = [{ offset: 0, color: '#ff0000' }, { offset: 1, color: '#0000ff' }];
  const fill = { type: 'linearGradient', x2: 1, y2: 1, stops } as const;
  const drawn = svg({ type: 'Rectangle', width: 200, height: 100, fill });
  assert.match(drawn, /<linearGradient id="test-0" x1="0" y1="0" x2="200" y2="100" gradientUnits="userSpaceOnUse">/);
  assert.match(drawn, /fill="url\(#test-0\)"/);
});

test('a fade to a transparent color keeps its own color', () => {
  const stops = [{ offset: 0, color: '#ff0000' }, { offset: 1, color: '#0000ff00' }];
  const drawn = svg({ type: 'Circle', cx: 50, cy: 50, r: 40, fill: { type: 'linearGradient', stops } });
  assert.match(drawn, /offset="0.5" stop-color="#ff000080"/);
});

test('text is escaped', () => {
  assert.match(svg({ type: 'TextLine', x: 0, y: 0, text: '<b> & "c"' }), /&#60;b&#62; &#38; &#34;c&#34;/);
});

test('a drawing in a drawing has its own coordinates', () => {
  const icon = { type: 'Drawing', x: 10, viewBox: { width: 24, height: 12 } } as const;
  assert.match(svg({ ...icon }), /<svg x="10" y="0" width="24" height="12" viewBox="0 0 24 12"/);
  assert.match(svg({ ...icon, height: 24 }), /width="48" height="24"/);
  // Without a view box or a size, it leaves the same space on every side, and so does what stretches in it.
  const inner: Element = { type: 'Rectangle', x: 5, y: 5, fill: '#ff0000' };
  const filled = svg({ type: 'Drawing', x: 10, y: 10, children: [inner] });
  assert.match(filled, /<svg x="10" y="10" width="180" height="80" /);
  assert.match(filled, /<rect x="5" y="5" width="170" height="70"/);
});
