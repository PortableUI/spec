import assert from 'node:assert/strict';
import { readdirSync, readFileSync } from 'node:fs';
import { test } from 'node:test';
import { Ajv2020 } from 'ajv/dist/2020.js';

const root = new URL('../', import.meta.url);
const read = (path) => JSON.parse(readFileSync(new URL(path, root), 'utf8'));
const files = (folder) =>
  readdirSync(new URL(folder, root)).filter((file) => file.endsWith('.json')).map((file) => folder + file);
const compile = (part) => new Ajv2020({ strict: false }).compile(read(`${part}/schema.json`));
const validate = compile('graphics');
const validateLayout = compile('layout');
const isValid = (check, value) => assert.ok(check(value), JSON.stringify(check.errors));

for (const file of files('graphics/examples/')) {
  test(`${file} is valid, alone and in a layout`, () => {
    isValid(validate, read(file));
    isValid(validateLayout, { type: 'Row', children: [read(file)] });
  });
}
for (const file of files('layout/examples/')) {
  test(`${file} is valid`, () => isValid(validateLayout, read(file)));
}
for (const file of files('layout/tests/')) {
  test(`${file} is valid`, () => isValid(validateLayout, read(file).element));
}

const canvas = (element) => ({ type: 'Canvas', children: [element] });
const arc = { type: 'Arc', cx: 0, cy: 0, r: 1, sweepAngle: 90 };
const circle = { type: 'Circle', cx: 0, cy: 0, r: 1 };
const invalid = {
  'an unknown property': { type: 'Canvas', color: 'red' },
  'an unknown element': canvas({ type: 'Star' }),
  'a view box without a height': { type: 'Canvas', viewBox: { width: 100 } },
  'a sweep over 360': canvas({ ...arc, sweepAngle: 400 }),
  'a missing radius': canvas({ ...arc, r: undefined }),
  'a fill on an arc': canvas({ ...arc, fill: '#ff0000' }),
  'a line as a clip': canvas({ ...circle, clip: { type: 'Line', x1: 0, y1: 0, x2: 1, y2: 1 } }),
  'a named color': canvas({ ...arc, stroke: 'red' }),
  'a color with a type': canvas({ ...arc, stroke: { type: 'color', color: '#ff0000' } }),
  'a gradient without stops': canvas({ ...arc, stroke: { type: 'linearGradient' } }),
  'a rectangle without a size': canvas({ type: 'Rectangle', cornerRadius: 4 }),
  'a negative percentage as a radius': canvas({ ...circle, r: '-10%' }),
  'a size in pixels': canvas({ type: 'Rectangle', width: '10px', height: 10 }),
  'a percentage as a stroke width': canvas({ ...arc, strokeWidth: '5%' }),
  'a bounce of 1': canvas({ ...arc, transition: { movement: { type: 'spring', bounce: 1 } } })
};
for (const [name, value] of Object.entries(invalid)) {
  test(`${name} is not valid`, () => {
    assert.equal(validate(JSON.parse(JSON.stringify(value))), false);
  });
}
test('an arc is valid', () => assert.ok(validate(canvas(arc))));
test('a canvas can hold another', () => assert.ok(validate(canvas({ type: 'Canvas', x: 10, children: [arc] }))));
test('percentages are valid, also outside the canvas', () => {
  const line = { type: 'Line', x1: '-10%', y1: 0, x2: '100%', y2: '33.3%' };
  isValid(validate, canvas({ type: 'Group', children: [line, { ...circle, cx: '50%', r: '50%' }] }));
});
test('a clip is a shape', () => assert.ok(validate(canvas({ ...arc, clip: circle }))));

const invalidLayouts = {
  'a gap in a box': { type: 'Box', gap: 8 },
  'several children in a box': { type: 'Box', children: [arc, arc] },
  'a list as the child of a box': { type: 'Box', child: [arc] },
  'a column that wraps': { type: 'Column', wrap: true },
  'a negative padding': { type: 'Row', padding: -1 },
  'a percentage as a gap': { type: 'Row', gap: '5%' },
  'a setting of an arc on text': { type: 'Text', text: 'a', sweepAngle: 1 }
};
for (const [name, value] of Object.entries(invalidLayouts)) {
  test(`${name} is not valid`, () => assert.equal(validateLayout(value), false));
}
const row = { type: 'Row', x: 10, children: [{ ...arc, grow: 1 }] };
test('a row in a canvas is valid in a layout only', () => {
  isValid(validateLayout, canvas(row));
  assert.equal(validate(canvas(row)), false);
});

const grid = (properties) => ({ type: 'Grid', ...properties });
const gridRow = { type: 'GridRow', height: '1fr', children: [{ type: 'Text', text: 'x', columnSpan: 2 }] };
test('a grid can have every kind of column, and rows', () =>
  isValid(validateLayout, grid({ columns: [40, '12.5%', 'auto', '1fr', '0.5fr'], children: [{ ...gridRow, height: '50%' }, gridRow, arc] })));
const invalidGrids = {
  'a column in XAML’s stars': grid({ columns: ['2*'] }),
  'a negative share': grid({ columns: ['-1fr'] }),
  'a negative percentage as a column': grid({ columns: ['-10%'] }),
  'a list without columns': grid({ columns: [] }),
  'a column that needs no width': grid({ minColumnWidth: 0 }),
  'columns too narrow to see': grid({ minColumnWidth: 0.001 }),
  'a span of 0': grid({ children: [{ type: 'Box', columnSpan: 0 }] }),
  'a span of a million': grid({ children: [{ type: 'Box', rowSpan: 1e6 }] }),
  'a GridRow in a Column': { type: 'Column', children: [gridRow] },
  'a GridRow in another': grid({ children: [{ type: 'GridRow', children: [gridRow] }] })
};
for (const [name, value] of Object.entries(invalidGrids)) {
  test(`${name} is not valid`, () => assert.equal(validateLayout(value), false));
}
