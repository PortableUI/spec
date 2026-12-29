import assert from 'node:assert/strict';
import { after, beforeEach, test } from 'node:test';
import { linkNxIrProgram, prepareNxIrModule } from '@nx-lang/ir-runtime';
import { startSession } from '@nx-lang/ir-runtime/session';
import { HostMirror } from '@nx-lang/value-stream';
import { elementHtml } from '@portableui/renderer/html.ts';
import { host } from '../../scripts/nx.mjs';
import { compile } from '../web/compile.mjs';
import { start as startProgram } from '../web/program.ts';
import { toElement } from '../web/values.ts';

const entry = 'components/examples/basic.nx';
const modules = new Map(Object.entries(compile(entry)).map(([name, bytes]) => [name, prepareNxIrModule(bytes)]));
const program = linkNxIrProgram(modules.get(entry), { resolve: (name) => modules.get(name) });
after(() => host.dispose());

let session;
let mirror;
const start = (root, args) => {
  session = startSession(program, { root, arguments: args });
  mirror = new HostMirror();
  mirror.apply(session.firstBatch);
};
beforeEach(() => start('Basic'));

const inside = (e) => [e, ...[e.child, ...(e.children ?? [])].filter(Boolean).flatMap(inside)];
const shown = () => inside(toElement(mirror));
/** The first element with this name. A group has the name of its component, and so does a popup. */
const labelled = (label, type) => shown().find((e) => e.label === label && (!type || e.type === type));
const says = (text) => assert.ok(shown().some((e) => e.type === 'Text' && e.text === text), `Nothing says "${text}"`);
/** Sends an event as an engine does. */
const send = (label, event, values = {}) => {
  const e = typeof label === 'string' ? labelled(label) : label;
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
  send('Crust', 'Tapped');
  send('Ask', 'Tapped');
  const types = new Set(shown().map((e) => e.type));
  assert.deepEqual([...types].sort(), [
    'Box', 'Canvas', 'Column', 'DragArea', 'FocusGroup', 'Polyline', 'Popup', 'PressArea', 'Row', 'ScrollView', 'Text',
    'TextInput', 'ZStack'
  ]);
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

test('a radio group has one choice', () => {
  assert.equal(labelled('Size').type, 'FocusGroup');
  assert.equal(labelled('Small').checked, true);
  send('Medium', 'Tapped');
  assert.equal(labelled('Small').checked, false);
  assert.equal(labelled('Medium').checked, true);
  assert.equal(labelled('Large').enabled, false);
});

test('a select opens a list, and closes it when an option is chosen', () => {
  says('Choose');
  assert.equal(labelled('Crust', 'Popup'), undefined);
  send('Crust', 'Tapped');
  assert.equal(labelled('Crust').expanded, true);
  const options = inside(labelled('Crust', 'Popup')).filter((e) => e.role === 'option');
  assert.deepEqual(options.map((e) => e.label), ['Small', 'Medium', 'Large']);
  send(options[1], 'Tapped');
  assert.equal(labelled('Crust', 'Popup'), undefined);
  assert.ok(inside(labelled('Crust')).some((e) => e.text === 'Medium'));
  send('Crust', 'Tapped');
  send(labelled('Crust', 'Popup'), 'DismissRequested');
  assert.equal(labelled('Crust').expanded, false);
});

test('a slider gives whole steps inside its range', () => {
  const value = () => labelled('Volume').range.value;
  const drag = (x) => {
    const point = (x, y) => ({ $type: 'Offset', x, y });
    send('Volume', 'Dragged', { position: point(x, 0.5), translation: point(0, 0) });
  };
  drag(0.6);
  assert.equal(value(), 0.25);
  drag(1);
  assert.equal(value(), 1);
  send('Volume', 'Stepped', { x: 1, y: 0 });
  assert.equal(value(), 1);
  send('Volume', 'Stepped', { x: 0, y: 10 });
  assert.equal(value(), -1);
  send('Volume', 'Stepped', { x: 0, y: -1 });
  assert.equal(value(), -0.75);
});

test('a slider says once when it is let go, and not if nothing changed', () => {
  const saves = () => shown().find((e) => e.type === 'Text' && e.text.startsWith('Saves')).text;
  const point = (x, y) => ({ $type: 'Offset', x, y });
  const drag = (x) => send('Volume', 'Dragged', { position: point(x, 0.5), translation: point(0, 0) });
  interact('Volume', { pressed: true });
  drag(0.6);
  drag(0.75);
  assert.equal(saves(), 'Saves ');
  interact('Volume', { focused: true });
  assert.equal(saves(), 'Saves 0.5;');
  interact('Volume', { pressed: true, focused: true });
  interact('Volume', { focused: true });
  assert.equal(saves(), 'Saves 0.5;');
  send('Volume', 'Stepped', { x: 1, y: 0 });
  assert.equal(saves(), 'Saves 0.5;0.75;');
});

test('a thumb springs, but not while it is dragged', () => {
  const movement = () => inside(labelled('Volume')).find((e) => e.width === 20).transition.movement.type;
  assert.equal(movement(), 'spring');
  interact('Volume', { pressed: true });
  assert.equal(movement(), 'none');
});

test('a dialog is there until the app takes it away', () => {
  send('Ask', 'Tapped');
  const { modal, placement } = labelled('Sure?');
  assert.deepEqual({ modal, placement }, { modal: true, placement: 'window' });
  send('Sure?', 'DismissRequested');
  assert.equal(labelled('Sure?'), undefined);
});

test('a screen reader gets lists, sliders and dialogs too', () => {
  send('Crust', 'Tapped');
  send('Ask', 'Tapped');
  const html = elementHtml(toElement(mirror), 'test');
  assert.match(html, /role="radiogroup" aria-label="Size"/);
  assert.match(html, /role="radio" aria-label="Small" aria-checked="true"/);
  assert.match(html, /role="combobox" aria-label="Crust" aria-expanded="true"/);
  assert.match(html, /role="option" aria-label="Small" aria-selected="false"/);
  assert.match(html, /role="slider" aria-label="Volume" aria-valuenow="0" aria-valuemin="-1" aria-valuemax="1"/);
  assert.match(html, /<dialog [^>]*aria-label="Sure\?"/);
});

test('what can be used in a canvas is not hidden in a picture', () => {
  const area = { type: 'DragArea', label: 'Piece', x: 10, y: 20, width: 30, height: 40, child: { type: 'Box' } };
  const canvas = (children) => elementHtml({ type: 'Canvas', viewBox: { width: 100, height: 100 }, children }, 'test');
  assert.match(canvas([{ type: 'Circle', r: 5 }]), /<svg [^>]*role="img"/);
  assert.match(canvas([{ type: 'Group', children: [area] }]), /<svg [^>]*role="group"/);
  // The canvas draws a transform, so the area inside doesn't repeat it.
  const turned = canvas([{ ...area, transform: [{ type: 'rotate', degrees: 45 }] }]);
  assert.equal(turned.match(/rotate\(/g).length, 1);
  assert.match(turned, /<foreignObject x="10" y="20"/);
});

/** How far apart two #rrggbb colors are for the eye, from 1 to 21, as WCAG defines it. */
const contrast = (...colors) => {
  const [dark, light] = colors
    .map((color) => {
      assert.match(color, /^#[0-9a-f]{6}$/);
      const [r, g, b] = [1, 3, 5].map((i) => {
        const part = parseInt(color.slice(i, i + 2), 16) / 255;
        return part <= 0.04045 ? part / 12.92 : ((part + 0.055) / 1.055) ** 2.4;
      });
      return 0.2126 * r + 0.7152 * g + 0.0722 * b;
    })
    .sort((a, b) => a - b);
  return (light + 0.05) / (dark + 0.05);
};

/** #rrggbb as NX takes it from a host. */
const color = (hex) => {
  const [r, g, b] = [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16) / 255);
  return { $type: 'Color.srgb', r, g, b, alpha: 1 };
};

test("PortableUI's theme can be read with any brand color", () => {
  const brands = [
    undefined, '#000000', '#ffffff', '#808080', '#ff0000', '#00ff00', '#0000ff', '#ffff00', '#00ffff', '#ff00ff', '#f97316'
  ];
  for (const dark of [false, true]) {
    for (const brand of brands) {
      start('InTheme', { shadcn: false, dark, ...(brand && { brand: color(brand) }) });
      const token = (name) => shown().find((e) => e.text === name).fill;
      for (const [over, under, least] of [
        ['text', 'surface', 7], ['text', 'surfaceMuted', 7], ['muted', 'surface', 4.5], ['muted', 'surfaceMuted', 4.5],
        ['onAccent', 'accent', 4.5], ['onSoft', 'soft', 4.5], ['onSoft', 'surface', 4.5], ['onDanger', 'danger', 4.5],
        ['danger', 'surface', 4.5], ['selected', 'surface', 3], ['selected', 'surfaceMuted', 3], ['outline', 'surface', 3], ['focus', 'surface', 3]
      ]) {
        const found = contrast(token(over), token(under));
        assert.ok(found >= least, `${over} on ${under} is ${found.toFixed(2)} for ${brand}, ${dark ? 'dark' : 'light'}`);
      }
    }
  }
});

test('a brand color is only adjusted where it has to stand out by itself', () => {
  const tokens = (hex, dark) => {
    start('InTheme', { shadcn: false, dark, brand: color(hex) });
    return ['accent', 'onAccent', 'selected', 'onSoft'].map((name) => shown().find((e) => e.text === name).fill);
  };
  // Green is easy to see on white, so all are as they were given.
  assert.deepEqual(tokens('#15803d', false).toSpliced(3), ['#15803d', '#ffffff', '#15803d']);
  // Yellow isn't, so only what has text on it stays yellow.
  const [accent, onAccent, selected, text] = tokens('#facc15', false);
  assert.deepEqual([accent, onAccent], ['#facc15', '#000000']);
  assert.ok(contrast(selected, '#ffffff') >= 3 && contrast(selected, '#ffffff') < 4, selected);
  assert.ok(contrast(text, '#ffffff') >= 4.5, text);
  // On a dark page, it's the other way around.
  assert.deepEqual(tokens('#facc15', true), ['#facc15', '#000000', '#facc15', '#facc15']);
  assert.notEqual(tokens('#1e3a8a', true)[2], '#1e3a8a');
});

test('the brand color is optional in the shadcn-like theme, and used as it is', () => {
  const primary = (args) => {
    start('InTheme', { shadcn: true, dark: false, ...args });
    const drawn = inside(labelled('Ask'));
    return [drawn.find((e) => e.type === 'Box').background, drawn.find((e) => e.type === 'Text').fill];
  };
  assert.deepEqual(primary(), ['#171717', '#fafafa']);
  assert.deepEqual(primary({ brand: color('#facc15') }), ['#facc15', '#171717']);
});

test('a theme changes how a component looks, and not how it works', () => {
  for (const shadcn of [false, true]) {
    start('InTheme', { shadcn, dark: false });
    send('Name', 'ValueChanged', { value: 'Ada' });
    send('Crust', 'Tapped');
    send('Ask', 'Tapped');
    const heights = inside(labelled('Ask', 'PressArea')).map((e) => e.height);
    assert.ok(heights.includes(shadcn ? 36 : 44));
    // The slider's area ends where the middle of the thumb stops.
    const slider = labelled('Volume');
    assert.ok(inside(slider).some((e) => e.width === slider.paddingHorizontal * 2));
    assert.ok(labelled('Sure?') && labelled('Medium'));
  }
});

test('sizes are as JSON writes them', () => {
  const file = 'components/tests/sizes.nx';
  const grid = toElement(startProgram(compile(file), file, { root: 'Sizes' }).mirror);
  assert.deepEqual(grid.columns, [12.5, '33.3333%', '0.5fr', 'auto']);
  const [canvas] = grid.children;
  assert.equal(canvas.width, '100%');
  const { x1, y1, x2, y2 } = canvas.children[0];
  assert.deepEqual([x1, y1, x2, y2], ['-20%', '0%', -3, 7]);
});

test('what is set on a component reaches the right element, and only that one', () => {
  const file = 'components/tests/passing-on.nx';
  const all = inside(toElement(startProgram(compile(file), file, { root: 'PassingOn' }).mirror));
  const dimmed = all.filter((e) => e.opacity === 0.7);
  assert.deepEqual(dimmed.map((e) => e.type), ['PressArea', 'PressArea', 'Box', 'FocusGroup', 'DragArea', 'ZStack', 'Popup']);
  for (const e of dimmed) {
    assert.deepEqual([e.grow, e.columnSpan], [2, 3]);
  }
  // Where the outermost element isn't what a screen reader reads, the description goes to the one that is.
  const described = all.filter((e) => e.accessibility?.description === 'More');
  assert.deepEqual(described.map((e) => e.type), ['PressArea', 'PressArea', 'TextInput', 'FocusGroup', 'DragArea', 'PressArea', 'Popup']);
  // A dialog has its own way to appear, unless it is given another.
  const { enter, transition } = all.find((e) => e.type === 'Popup');
  assert.deepEqual([enter.opacity, transition.movement.type], [0.5, 'none']);
  assert.ok(all.some((e) => e.text === 'Mine: Plain'));
});
