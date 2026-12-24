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
