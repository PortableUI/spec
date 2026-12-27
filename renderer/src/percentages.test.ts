import assert from 'node:assert/strict';
import { test } from 'node:test';
import { withoutPercentages } from './percentages.ts';
import type { Canvas } from './types.ts';

/** What the children of a canvas become. */
const resolved = (canvas: object, ...children: object[]): any[] =>
  withoutPercentages({ type: 'Canvas', ...canvas, children } as Canvas).children!;
const wide = { width: 200, height: 100 };

test('places and sizes are parts of the width or the height', () => {
  const [rectangle, line, polyline] = resolved(
    wide,
    { type: 'Rectangle', x: '10%', y: '10%', width: '50%', height: '50%' },
    { type: 'Line', x1: 0, y1: '100%', x2: '100%', y2: '25%' },
    { type: 'Polyline', points: [{ x: '50%', y: 3 }] }
  );
  assert.deepEqual(rectangle, { type: 'Rectangle', x: 20, y: 10, width: 100, height: 50 });
  assert.deepEqual(line, { type: 'Line', x1: 0, y1: 100, x2: 200, y2: 25 });
  assert.deepEqual(polyline.points, [{ x: 100, y: 3 }]);
});

test('a radius is a part of the shorter side', () => {
  const [circle, sector, ellipse] = resolved(
    wide,
    { type: 'Circle', cx: '50%', cy: '50%', r: '50%' },
    { type: 'Sector', outerRadius: '40%', innerRadius: '20%', sweepAngle: 90 },
    { type: 'Ellipse', rx: '50%', ry: '50%' }
  );
  assert.deepEqual([circle.cx, circle.cy, circle.r], [100, 50, 50]);
  assert.deepEqual([sector.outerRadius, sector.innerRadius], [40, 20]);
  assert.deepEqual([ellipse.rx, ellipse.ry], [100, 50]);
});

test('they are parts of a view box, from its edge', () => {
  const [circle] = resolved({ ...wide, viewBox: { x: -10, width: 20, height: 10 } }, { type: 'Circle', cx: '0%', cy: '100%', r: 1 });
  assert.deepEqual([circle.cx, circle.cy], [-10, 10]);
});

test('padding and a border make the space smaller', () => {
  const canvas = { ...wide, padding: 8, border: '#000000', borderWidth: 2 };
  const [rectangle] = resolved(canvas, { type: 'Rectangle', width: '100%', height: '100%' });
  assert.deepEqual([rectangle.width, rectangle.height], [180, 80]);
});

test('a group and a clip pass the space on, and a canvas has its own', () => {
  const half = { type: 'Rectangle', width: '50%', height: '50%' };
  const [group, inner] = resolved(
    wide,
    { type: 'Group', clip: half, children: [half] },
    { type: 'Canvas', width: '50%', height: '50%', children: [half] }
  );
  assert.deepEqual([group.clip.width, group.children[0].width, inner.width, inner.children[0].width], [100, 100, 100, 50]);
});

test('they count for nothing in a layout', () => {
  const [row] = resolved(wide, { type: 'Row', width: '50%', children: [{ type: 'Text', text: 'a', x: '50%', width: '50%' }] });
  assert.equal(row.width, 100);
  assert.deepEqual([row.children[0].x, row.children[0].width], [0, undefined]);
});
