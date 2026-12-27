// What only shows in a browser: the focus, pointers and keys. Its program is host.nx.
import assert from 'node:assert/strict';
import { after, before, test } from 'node:test';
import { mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { pathToFileURL } from 'node:url';
import { browser, fingers, middle } from '../../../scripts/browser.mjs';
import { host } from '../../../scripts/nx.mjs';
import { page as pageOf } from '../../web/page.mjs';

const folder = mkdtempSync(join(tmpdir(), 'portableui-'));
const file = join(folder, 'host.html');
before(async () => {
  try {
    writeFileSync(file, await pageOf({ entry: 'components/tests/browser/host.nx', root: 'Host', title: 'Tests of the host' }));
  } finally {
    host.dispose();
  }
});
after(() => rmSync(folder, { recursive: true }));

const open = browser();
const inHost = (name, use, options) => test(name, () => open(pathToFileURL(file).href, use, options));
const says = (page, text) => page.getByText(text, { exact: true }).waitFor();
const button = (page, name) => page.getByRole('button', { name, exact: true });

inHost('a text lets a press through', async (page) => {
  await page.getByText('Over it').click({ force: true });
  await says(page, 'Taps 1');
});

inHost('a position is in the area’s own units, also where it is zoomed or turned', async (page) => {
  const zoomed = await middle(page.getByRole('group', { name: 'Zoomed' }));
  assert.equal(Math.round(zoomed.width), 300);
  for (const [part, position] of [[0.05, 0], [0.1, 0], [0.3, 25], [0.9, 100]]) {
    await page.mouse.click(zoomed.x + (part - 0.5) * zoomed.width, zoomed.y);
    await says(page, `Zoomed ${position}%`);
  }
  // Turned a quarter to the right, its left end is at the top, and its top at the right.
  const turned = await middle(page.getByRole('group', { name: 'Turned' }));
  assert.equal(Math.round(turned.height), 120);
  await page.mouse.click(turned.x + turned.width / 4, turned.y - turned.height / 4);
  await says(page, 'Turned 0% 25%');
  await page.mouse.click(turned.x - turned.width / 4, turned.y + turned.height / 8);
  await says(page, 'Turned 75% 75%');
});

inHost('Tab leaves a group from wherever the arrow keys went', async (page) => {
  await button(page, 'One').focus();
  await page.keyboard.press('ArrowRight');
  assert.ok(await button(page, 'Two').evaluate((e) => e === document.activeElement));
  await page.keyboard.press('Shift+Tab');
  assert.equal(await page.evaluate(() => document.activeElement.ariaLabel), 'Turned');
});

inHost('Tab goes to the first of a group again after the focus has left', async (page) => {
  await button(page, 'One').focus();
  await page.keyboard.press('ArrowRight');
  await page.evaluate(() => document.activeElement.blur());
  assert.deepEqual(
    await page.evaluate(() => [...document.querySelectorAll('[aria-label=Tools] button')].map((e) => e.tabIndex)), [0, -1, -1]
  );
});

inHost('a drag that takes its area away leaves the others working', async (page) => {
  const touch = await fingers(page);
  const swipe = await middle(page.getByRole('group', { name: 'Swipe' }));
  await touch('touchStart', [{ id: 1, x: 100, y: swipe.y }]);
  await touch('touchMove', [{ id: 1, x: 130, y: swipe.y }]);
  await touch('touchMove', [{ id: 1, x: 200, y: swipe.y }]);
  await says(page, 'Swiped away');
  await touch('touchMove', [{ id: 1, x: 220, y: swipe.y }]);
  await touch('touchEnd', [{ id: 1, x: 220, y: swipe.y }]);
  const slider = await middle(page.getByRole('slider', { name: 'Volume' }));
  await touch('touchStart', [{ id: 1, x: slider.x, y: slider.y }]);
  await touch('touchEnd', [{ id: 1, x: slider.x, y: slider.y }]);
  await says(page, 'Volume 50, committed 1');

  // When it comes back, it isn't still pressed.
  await says(page, 'Presses 1');
  await button(page, 'Bring back').click();
  await touch('touchStart', [{ id: 1, x: 100, y: swipe.y }]);
  await says(page, 'Presses 2');
  await touch('touchEnd', [{ id: 1, x: 100, y: swipe.y }]);
}, { hasTouch: true });

inHost('a text input in a group keeps its keys', async (page) => {
  const field = page.getByRole('textbox', { name: 'In the group' });
  await field.click();
  await page.keyboard.press('Home');
  await page.keyboard.press('ArrowRight');
  await page.keyboard.type('-');
  assert.equal(await field.inputValue(), 't-ext');
});

inHost('something to press moves with its transition', async (page) => {
  const moves = button(page, 'Moves');
  const [before, after] = await moves.evaluate((e) => {
    const left = () => e.getBoundingClientRect().left;
    const before = left();
    e.click();
    return [before, left()];
  });
  // A few microseconds have passed already.
  assert.ok(after - before < 5, `it jumped by ${after - before}`);
  await page.waitForFunction((x) => document.querySelector('[aria-label=Moves]').getBoundingClientRect().left > x + 900, before);
});

inHost('steps of a tenth don’t add up to 0.30000000000000004', async (page) => {
  const slider = page.getByRole('slider', { name: 'Part' });
  await slider.focus();
  for (const _ of [1, 2, 3]) {
    await page.keyboard.press('ArrowRight');
  }
  assert.equal(await slider.getAttribute('aria-valuenow'), '0.3');
});

inHost('a second finger doesn’t end a drag', async (page) => {
  const touch = await fingers(page);
  const slider = await middle(page.getByRole('slider', { name: 'Volume' }));
  const first = (part) => ({ id: 1, x: slider.x + (part - 0.5) * slider.width, y: slider.y });
  const second = { id: 2, x: 600, y: 5 };
  await touch('touchStart', [first(0.2)]);
  await touch('touchMove', [first(0.4)]);
  await touch('touchStart', [first(0.4), second]);
  await touch('touchMove', [first(0.5), second]);
  await says(page, 'Volume 50, committed 0');
  await touch('touchEnd', [second]);
  await says(page, 'Volume 50, committed 0');
  await touch('touchMove', [first(1)]);
  await says(page, 'Volume 100, committed 0');
  await touch('touchEnd', [first(1)]);
  await says(page, 'Volume 100, committed 1');
}, { hasTouch: true });
