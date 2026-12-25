import assert from 'node:assert/strict';
import { after, beforeEach, test } from 'node:test';
import { linkNxIrProgram, prepareNxIrModule } from '@nx-lang/ir-runtime';
import { startSession } from '@nx-lang/ir-runtime/session';
import { HostMirror } from '@nx-lang/value-stream';
import { elementHtml } from '@portableui/renderer/html.ts';
import { host } from '../../scripts/nx.mjs';
import { compile } from '../web/compile.mjs';
import { toElement } from '../web/values.ts';

const entry = 'components/examples/basic.nx';
const modules = new Map(Object.entries(compile(entry)).map(([name, bytes]) => [name, prepareNxIrModule(bytes)]));
const program = linkNxIrProgram(modules.get(entry), { resolve: (name) => modules.get(name) });
after(() => host.dispose());

let session;
let mirror;
beforeEach(() => {
  session = startSession(program, { root: 'Basic' });
  mirror = new HostMirror();
  mirror.apply(session.firstBatch);
});

const inside = (e) => [e, ...[e.child, ...(e.children ?? [])].filter(Boolean).flatMap(inside)];
const shown = () => inside(toElement(mirror));
const labelled = (label) => shown().find((e) => e.label === label);
const says = (text) => assert.ok(shown().some((e) => e.type === 'Text' && e.text === text), `Nothing says "${text}"`);
/** Sends an event as an engine does. */
const send = (label, event, values = {}) => {
  const e = labelled(label);
  session.dispatchActions([{ token: e[`on${event}`], action: { $type: `${e.type}.${event}`, ...values } }]);
  const batch = session.flush();
  if (batch) {
    mirror.apply(batch);
  }
};
const interact = (label, interaction) =>
  send(label, 'InteractionChanged', { interaction: { $type: 'Interaction', ...interaction } });
const ring = (label) => inside(labelled(label)).find((e) => e.type === 'Box' && e.borderWidth === 2).opacity;

test('an engine only gets behavior elements and what it already draws', () => {
  const types = new Set(shown().map((e) => e.type));
  assert.deepEqual([...types].sort(), ['Box', 'Column', 'Pressable', 'Row', 'Text', 'TextEditor', 'ZStack']);
});

test('typing asks for a change, and the app makes it', () => {
  assert.equal(labelled('Save').enabled, false);
  send('Name', 'ValueChanged', { value: 'Ada' });
  assert.equal(labelled('Name').value, 'Ada');
  assert.equal(labelled('Save').enabled, true);
  send('Name', 'Submitted', { value: 'Ada' });
  says('Saved 1');
});

test('a switch asks for the other value', () => {
  assert.equal(labelled('Alerts').role, 'switch');
  send('Alerts', 'Tapped');
  assert.equal(labelled('Alerts').checked, true);
  send('Alerts', 'Tapped');
  assert.equal(labelled('Alerts').checked, false);
});

test('a tap reaches the app', () => {
  send('Name', 'ValueChanged', { value: 'Ada' });
  send('Save', 'Tapped');
  says('Saved 1');
});

test('only the focused button shows a ring', () => {
  interact('Save', { focused: true });
  assert.equal(ring('Save'), 1);
  assert.equal(ring('Alerts'), 0);
  interact('Save', { focused: false });
  assert.equal(ring('Save'), 0);
});

test('a screen reader gets the name, the role and the state', () => {
  const html = elementHtml(toElement(mirror), 'test');
  assert.match(html, /<button [^>]*role="switch" aria-label="Alerts" aria-checked="false"/);
  assert.match(html, /<button [^>]*aria-label="Save" disabled=""/);
  assert.match(html, /<input [^>]*type="text" value="" aria-label="Name"/);
});
