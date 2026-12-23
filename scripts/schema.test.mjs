import assert from 'node:assert/strict';
import { readdirSync, readFileSync } from 'node:fs';
import { test } from 'node:test';
import { Ajv2020 } from 'ajv/dist/2020.js';

const graphics = new URL('../graphics/', import.meta.url);
const read = (path) => JSON.parse(readFileSync(new URL(path, graphics), 'utf8'));
const validate = new Ajv2020({ strict: false }).compile(read('schema.json'));

for (const file of readdirSync(new URL('examples/', graphics))) {
  test(`${file} is valid`, () => {
    assert.ok(validate(read(`examples/${file}`)), JSON.stringify(validate.errors));
  });
}

const drawing = (element) => ({ type: 'Drawing', children: [element] });
const arc = { type: 'Arc', cx: 0, cy: 0, radius: 1, sweepAngle: 90 };
const invalid = {
  'an unknown property': { type: 'Drawing', color: 'red' },
  'an unknown element': drawing({ type: 'Star' }),
  'a view width without a height': { type: 'Drawing', viewWidth: 100 },
  'a sweep over 360': drawing({ ...arc, sweepAngle: 400 }),
  'a missing radius': drawing({ ...arc, radius: undefined }),
  'a named color': drawing({ ...arc, fill: { type: 'color', color: 'red' } }),
  'a bounce of 1': drawing({ ...arc, transition: { movement: { type: 'spring', bounce: 1 } } })
};
for (const [name, value] of Object.entries(invalid)) {
  test(`${name} is not valid`, () => {
    assert.equal(validate(JSON.parse(JSON.stringify(value))), false);
  });
}
test('an arc is valid', () => assert.ok(validate(drawing(arc))));
