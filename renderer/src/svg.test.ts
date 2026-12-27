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
  assert.equal(arcPath(50, 50, 40, 0, 270), 'M90 50A40 40 0 0 1 21.715729 78.284271A40 40 0 0 1 50 10');
  // Its ends are so close that one SVG arc between them would be nothing.
  assert.equal(arcPath(0, 0, 0.01, 0, 359.999).match(/A/g)!.length, 2);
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

const stops = [{ offset: 0, color: '#ff0000' }, { offset: 1, color: '#0000ff' }];
const circle = { type: 'Circle', cx: 50, cy: 50, r: 40 } as const;

test('a radial gradient counts from the whole circle that an arc or a sector is part of', () => {
  const drawn = svg({ type: 'Sector', cx: 50, cy: 50, outerRadius: 40, sweepAngle: 90, fill: { type: 'radialGradient', stops } });
  assert.match(drawn, /gradientUnits="userSpaceOnUse" gradientTransform="matrix\(80 0 0 80 10 10\)"/);
});

test('a see-through conic gradient has its transparency in a mask, so that no slice is there twice', () => {
  const conic = (color: string) =>
    svg({ ...circle, fill: { type: 'conicGradient', stops: [{ offset: 0, color }, { offset: 1, color }] } });
  assert.doesNotMatch(conic('#ff0000'), /mask/);
  const drawn = conic('#ff000080');
  assert.match(drawn, /<mask [^>]*><rect [^>]*fill="#808080">/);
  assert.match(drawn, /<g mask="url\(#test-0\)"><rect [^>]*fill="#ff0000">/);
});

test('a conic gradient reaches the whole shape, also far outside the canvas', () => {
  const fill = { type: 'conicGradient', stops: [{ offset: 0, color: '#ff0000' }, { offset: 1, color: '#0000ff' }] };
  const [, x, width] = svg({ type: 'Rectangle', x: 1000, width: 4000, height: 50, fill } as any).match(/<pattern [^>]*?x="([^"]+)"[^>]*? width="([^"]+)"/)!;
  assert.ok(+x < 1000 && +x + +width > 5000);
});

test('a canvas in a canvas keeps its limits, and percentages in it count from what is left', () => {
  const inner = { type: 'Canvas', viewBox: { width: 100, height: 50 }, height: 80, maxHeight: 40 };
  assert.match(svg(inner as any), /<svg x="0" y="0" width="80" height="40"/);
  const child = { type: 'Rectangle', width: '50%', height: 10 };
  assert.match(svg({ type: 'Canvas', width: 100, height: 50, maxWidth: 60, children: [child] } as any), /<rect [^>]*width="30"/);
});

test('the area of a shadow holds the whole shape, also far outside the canvas', () => {
  const drawn = svg({ type: 'Rectangle', x: 1000, width: 400, height: 50, shadows: [{ color: '#000000', y: 4, blur: 8 }] });
  assert.match(drawn, /<filter id="test-0" x="979" y="-21" width="442" height="92"/);
});

test('a polygon needs three points, and a polyline two', () => {
  const points = [{ x: 0, y: 0 }, { x: 10, y: 10 }];
  assert.doesNotMatch(svg({ type: 'Polygon', points, stroke: '#000000' }), /polygon/);
  assert.match(svg({ type: 'Polyline', points, stroke: '#000000' }), /polyline/);
});

test('the outermost canvas has its own opacity and transform', () => {
  const drawn = canvasSvg({ type: 'Canvas', viewBox: { width: 9, height: 9 }, opacity: 0.5, transform: [{ type: 'translate', x: 5 }] }, 'test');
  assert.match(drawn, /style="opacity:0.5;transform:translate\(5px,0px\);transform-origin:0 0;overflow:visible"/);
});

test('spaces in a line of text stay, and a line break is a space', () => {
  assert.match(svg({ type: 'TextLine', text: 'a  b\nc' }), /white-space:pre"[^>]*>a  b c</);
});
