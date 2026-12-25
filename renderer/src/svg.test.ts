import assert from 'node:assert/strict';
import { test } from 'node:test';
import { arcPath, sectorPath } from './shapes.ts';
import { canvasSvg } from './svg.ts';
import type { Element } from './types.ts';

const svg = (...children: Element[]) =>
  canvasSvg({ type: 'Canvas', viewBox: { width: 200, height: 100 }, children }, 'test');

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

test('a canvas in a canvas has its own coordinates', () => {
  const icon = { type: 'Canvas', x: 10, viewBox: { width: 24, height: 12 } } as const;
  assert.match(svg({ ...icon }), /<svg x="10" y="0" width="24" height="12" viewBox="0 0 24 12"/);
  assert.match(svg({ ...icon, height: 24 }), /width="48" height="24"/);
  // Without a view box or a size, it is as big as the canvas around it.
  assert.match(svg({ type: 'Canvas' }), /<svg x="0" y="0" width="200" height="100" viewBox="0 0 200 100"/);
});

test('a canvas in a canvas can have a look of its own', () => {
  const drawn = svg({ type: 'Canvas', x: 10, width: 50, height: 40, padding: 5, border: '#2563eb', borderWidth: 2 });
  assert.match(drawn, /<foreignObject x="10" y="0"[^>]*>.*padding:5px 5px;border:2px solid #2563eb.*viewBox="0 0 36 26"/);
});
