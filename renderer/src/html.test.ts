import assert from 'node:assert/strict';
import { test } from 'node:test';
import { elementHtml } from './html.ts';

test('text after a box in the same space is drawn over it', () => {
  const html = elementHtml(
    { type: 'ZStack', children: [{ type: 'Box', background: '#dbeafe' }, { type: 'Text', text: 'On top' }] },
    'test'
  );
  // The browser draws what has a position last, so the text needs one too.
  assert.match(html, /<div style="[^"]*position:relative[^"]*">On top<\/div>/);
});

test('a canvas has the look of a container, and its children count from inside the padding', () => {
  const half: any = { type: 'Rectangle', x: '50%', y: 0, width: '50%', height: '100%' };
  const html = elementHtml(
    { type: 'Canvas', width: 120, height: 60, padding: 10, background: '#dbeafe', children: [half] }, 'test'
  );
  assert.match(html, /width:120px;height:60px;[^"]*padding:10px 10px;background:#dbeafe/);
  assert.match(html, /viewBox="0 0 100 40"/);
  assert.match(html, /<rect x="50" y="0" width="50" height="40"/);
});

test('the backgrounds of all rows come before the cells, and take up no space', () => {
  const row = (background: string, text: string, rowSpan?: number): any => ({
    type: 'GridRow', background, children: [{ type: 'Text', text, rowSpan }]
  });
  const html = elementHtml({ type: 'Grid', columns: [40, '1fr'], children: [row('#dbeafe', 'a', 2), row('#eff6ff', 'b')] }, 'test');
  assert.match(html, /grid-template-columns:40px minmax\(0,1fr\)/);
  const order = ['background:#dbeafe', 'background:#eff6ff', '>a<', '>b<'].map((part) => html.indexOf(part));
  assert.deepEqual(order, [...order].sort((a, b) => a - b));
  assert.match(html, /position:absolute;inset:0;grid-area:1\/1\/2\/-1;background:#dbeafe/);
});

test('a number field is a text field with another keyboard, so that every letter is reported', () => {
  const html = elementHtml({ type: 'TextInput', label: 'Code', value: '', kind: 'number', maxLength: 6 }, 'a');
  assert.match(html, /^<input [^>]*type="text" inputmode="numeric"[^>]* maxlength="6"/);
});

test('a password is on one line, because only that hides it', () => {
  const html = elementHtml({ type: 'TextInput', label: 'Password', value: '', kind: 'password', multiline: true }, 'a');
  assert.match(html, /^<input [^>]*type="password"/);
});

test('a screen reader gets the labels and the text in a group and in a canvas', () => {
  const label = { accessibility: { label: 'Online' } };
  const dot: any = { type: 'Circle', r: 4 };
  const group = (...children: any[]) => elementHtml({ type: 'Row', children: [{ type: 'Group', children }] }, 'test');
  assert.match(group(dot), /<svg[^>]*aria-hidden="true"/);
  assert.match(group({ ...dot, ...label }), /<svg[^>]*role="group"[^>]*>.*<g role="img" aria-label="Online"><circle/);
  assert.match(group({ ...dot, accessibility: { label: 'Online', hidden: true } }), /<svg[^>]*aria-hidden="true"/);
  const canvas = (e: any) => elementHtml({ type: 'Canvas', viewBox: { width: 9, height: 9 }, ...e }, 'test');
  assert.match(canvas({ ...label, children: [{ type: 'TextLine', text: '12' }] }), /<svg[^>]*role="img" aria-label="Online"/);
  assert.match(canvas({ children: [{ type: 'TextLine', text: '12' }] }), /<svg[^>]*role="group"/);
  assert.match(canvas({ children: [{ type: 'Group', children: [{ ...dot, ...label }] }] }), /<svg[^>]*role="group"/);
});

test('what a hidden row of a grid has is hidden too', () => {
  const row = { type: 'GridRow', accessibility: { hidden: true }, children: [{ type: 'Text', text: 'a' }] };
  assert.match(elementHtml({ type: 'Grid', children: [row] } as any, 'test'), /<div aria-hidden="true"[^>]*>a</);
});

test('text always has a line', () => {
  const html = (text: string) => elementHtml({ type: 'Text', text }, 'test');
  assert.match(html(''), />\u200b</);
  assert.match(html('a\n'), />a\n\u200b</);
  assert.match(html('a'), />a</);
});

test('a screen reader gets the label of any element, and skips what is hidden or a picture without one', () => {
  const dot: any = { type: 'Circle', r: 4 };
  const html = elementHtml(
    {
      type: 'Row', accessibility: { label: 'Status', description: 'Now' },
      children: [
        dot,
        { ...dot, accessibility: { label: 'Online' } },
        { type: 'Image', source: 'cat.png', accessibility: { label: 'A cat' } },
        { type: 'Image', source: 'cat.png' },
        { type: 'Text', text: '12', accessibility: { label: 'Twelve messages' } },
        { type: 'Text', text: '|', accessibility: { hidden: true } }
      ]
    },
    'test'
  );
  assert.match(html, /^<div role="group" aria-label="Status: Now"/);
  assert.equal(html.match(/<svg[^>]*aria-hidden="true"/g)?.length, 2);
  assert.match(html, /<svg[^>]*role="img"[^>]*aria-label="Online"/);
  assert.match(html, /<svg role="img" aria-label="A cat"/);
  assert.match(html, /<div role="img" aria-label="Twelve messages"/);
  assert.match(html, /<div aria-hidden="true"[^>]*>\|</);
});
