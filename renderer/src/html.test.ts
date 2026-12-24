import assert from 'node:assert/strict';
import { test } from 'node:test';
import { elementHtml } from './html.ts';

test('text after a rectangle in the same space is drawn over it', () => {
  const html = elementHtml(
    { type: 'ZStack', children: [{ type: 'Rectangle', fill: '#dbeafe' }, { type: 'Text', text: 'On top' }] },
    'test'
  );
  // The browser draws what has a position last, so the text needs one too.
  assert.match(html, /<div style="[^"]*position:relative[^"]*">On top<\/div>/);
});
