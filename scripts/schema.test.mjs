import assert from 'node:assert/strict';
import { readdirSync, readFileSync } from 'node:fs';
import { test } from 'node:test';
import { Ajv2020 } from 'ajv/dist/2020.js';

const graphics = new URL('../graphics/', import.meta.url);
const read = (path) => JSON.parse(readFileSync(new URL(path, graphics), 'utf8'));
const validate = new Ajv2020({ strict: false }).compile(read('schema.json'));

for (const file of readdirSync(new URL('examples/', graphics)).filter((file) => file.endsWith('.json'))) {
  test(`${file} is valid`, () => {
    assert.ok(validate(read(`examples/${file}`)), JSON.stringify(validate.errors));
  });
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
test('a clip is a shape', () => assert.ok(validate(drawing({ ...arc, clip: circle }))));
