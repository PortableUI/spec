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

const drawing = (element) => ({ type: 'Drawing', children: [element] });
const arc = { type: 'Arc', cx: 0, cy: 0, r: 1, sweepAngle: 90 };
const circle = { type: 'Circle', cx: 0, cy: 0, r: 1 };
const invalid = {
  'an unknown property': { type: 'Drawing', color: 'red' },
  'an unknown element': drawing({ type: 'Star' }),
  'a view box without a height': { type: 'Drawing', viewBox: { width: 100 } },
  'a sweep over 360': drawing({ ...arc, sweepAngle: 400 }),
  'a missing radius': drawing({ ...arc, r: undefined }),
  'a fill on an arc': drawing({ ...arc, fill: '#ff0000' }),
  'a line as a clip': drawing({ ...circle, clip: { type: 'Line', x1: 0, y1: 0, x2: 1, y2: 1 } }),
  'a named color': drawing({ ...arc, stroke: 'red' }),
  'a color with a type': drawing({ ...arc, stroke: { type: 'color', color: '#ff0000' } }),
  'a gradient without stops': drawing({ ...arc, stroke: { type: 'linearGradient' } }),
  'a bounce of 1': drawing({ ...arc, transition: { movement: { type: 'spring', bounce: 1 } } })
};
for (const [name, value] of Object.entries(invalid)) {
  test(`${name} is not valid`, () => {
    assert.equal(validate(JSON.parse(JSON.stringify(value))), false);
  });
}
test('an arc is valid', () => assert.ok(validate(drawing(arc))));
test('a drawing can hold another', () => assert.ok(validate(drawing({ type: 'Drawing', x: 10, children: [arc] }))));
test('a clip is a shape', () => assert.ok(validate(drawing({ ...arc, clip: circle }))));

const invalidLayouts = {
  'a gap in a box': { type: 'Box', gap: 8 },
  'several children in a box': { type: 'Box', children: [arc, arc] },
  'a list as the child of a box': { type: 'Box', child: [arc] },
  'a column that wraps': { type: 'Column', wrap: true },
  'a negative padding': { type: 'Row', padding: -1 },
  'a size as text': { type: 'Row', width: '50%' },
  'a setting of an arc on text': { type: 'Text', text: 'a', sweepAngle: 1 }
};
for (const [name, value] of Object.entries(invalidLayouts)) {
  test(`${name} is not valid`, () => assert.equal(validateLayout(value), false));
}
const row = { type: 'Row', x: 10, children: [{ ...arc, grow: 1 }] };
test('a row in a drawing is valid in a layout only', () => {
  isValid(validateLayout, drawing(row));
  assert.equal(validate(drawing(row)), false);
});
