// Uses the built site (site/dist) in a browser, with the examples that run on it.
import assert from 'node:assert/strict';
import { after, before, test } from 'node:test';
import { existsSync, readFileSync } from 'node:fs';
import { createServer } from 'node:http';
import { extname } from 'node:path';
import { fileURLToPath } from 'node:url';
import { browser, middle } from '../../scripts/browser.mjs';
import { definition, host, parts } from '../../scripts/nx.mjs';

const dist = fileURLToPath(new URL('../dist', import.meta.url));
const types = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.svg': 'image/svg+xml', '.wasm': 'application/wasm' };
const server = createServer(({ url }, response) => {
  const path = decodeURIComponent(new URL(url, 'http://site').pathname);
  const file = dist + (path.endsWith('/') ? `${path}index.html` : path);
  const found = !path.includes('..') && existsSync(file);
  response.writeHead(found ? 200 : 404, { 'content-type': types[extname(file)] ?? 'application/octet-stream' });
  response.end(found ? readFileSync(file) : undefined);
});
before(() => new Promise((done) => server.listen(0, '127.0.0.1', done)));
after(() => server.close());

const open = browser();
const onPage = (name, path, use, options) =>
  test(name, () => open(`http://127.0.0.1:${server.address().port}${path}`, use, options));
const says = (page, text) => page.getByText(text, { exact: true }).first().waitFor();
const isFocused = (locator) => locator.evaluate((e) => e === document.activeElement);

/** Fails if an element looks the same with the focus from the keyboard as without it. */
async function showsFocus(page, locator) {
  await locator.scrollIntoViewIfNeeded();
  const { x, y, width, height } = await locator.boundingBox();
  const clip = { x: x - 4, y: y - 4, width: width + 8, height: height + 8 };
  await page.evaluate(() => document.activeElement.blur());
  const without = await page.screenshot({ clip });
  await page.keyboard.press('Tab'); // A key first, so that the focus shows.
  await locator.focus();
  assert.ok(await isFocused(locator));
  assert.notDeepEqual(await page.screenshot({ clip }), without, 'The focus doesn’t show');
}

const programs = [
  '/behavior/', '/behavior/press-area/', '/behavior/drag-area/', '/behavior/text-input/', '/behavior/focus-group/', '/behavior/popup/',
  '/components/brand-color/'
];
for (const path of programs) {
  onPage(`Escape closes the search on ${path}`, path, async (page) => {
    await page.locator('.nx-host').first().waitFor();
    const search = page.locator('site-search dialog');
    await page.keyboard.press('Control+k');
    await page.waitForFunction(() => document.querySelector('site-search dialog').open);
    await page.keyboard.press('Escape');
    await search.waitFor({ state: 'hidden' });
  });
  onPage(`${path} fits a phone`, path, async (page) => {
    const [content, window] = await page.evaluate(() => [document.documentElement.scrollWidth, innerWidth]);
    assert.ok(content <= window, `${content} is wider than ${window}`);
  }, { viewport: { width: 375, height: 700 } });
}

onPage('PressArea', '/behavior/press-area/', async (page) => {
  const card = page.getByRole('button', { name: /^Pressed/ });
  await card.click();
  await card.focus();
  await page.keyboard.press('Space');
  await says(page, 'Pressed 2 times');
  assert.equal(await card.getAttribute('aria-label'), 'Pressed 2 times');
  const checkbox = page.getByRole('checkbox', { name: 'Send me news' });
  assert.equal(await checkbox.getAttribute('aria-checked'), 'true');
  await showsFocus(page, checkbox);
  await page.keyboard.press('Space');
  assert.equal(await checkbox.getAttribute('aria-checked'), 'false');
  await showsFocus(page, card);
});

onPage('DragArea', '/behavior/drag-area/', async (page) => {
  const card = page.getByRole('group', { name: 'Card', exact: true });
  const start = await middle(card);
  await page.mouse.move(start.x, start.y);
  await page.mouse.down();
  await page.mouse.move(start.x + 10, start.y + 5);
  await page.mouse.move(start.x + 30, start.y + 15);
  await page.mouse.up();
  const end = await middle(card);
  assert.deepEqual([Math.round(end.x - start.x), Math.round(end.y - start.y)], [30, 15]);
  await showsFocus(page, card);
  await page.keyboard.press('ArrowRight');
  assert.ok((await middle(card)).x > end.x + 5);

  const slider = page.getByRole('slider', { name: 'Volume' });
  const { x, y, width } = await middle(slider);
  await page.mouse.click(x + (width - 4) / 4, y); // Without its border.
  await says(page, 'Volume 75');
  await page.mouse.click(x - width / 2 + 1, y);
  await says(page, 'Volume 0');
  await showsFocus(page, slider);
  await page.keyboard.press('ArrowUp');
  await says(page, 'Volume 1');
  await page.keyboard.press('End');
  await says(page, 'Volume 100');
});

onPage('TextInput', '/behavior/text-input/', async (page) => {
  const name = page.getByRole('textbox', { name: 'Name' });
  await name.click();
  await page.keyboard.type('Ada');
  await page.keyboard.press('Enter');
  await says(page, 'Hello, Ada');
  assert.equal(await name.inputValue(), '');
  const code = page.getByRole('textbox', { name: 'Code' });
  await code.click();
  await page.keyboard.type('12345678');
  await says(page, 'The app has: 123456');
});

onPage('FocusGroup', '/behavior/focus-group/', async (page) => {
  const size = (name) => page.getByRole('radio', { name, exact: true });
  await size('M').focus();
  await page.keyboard.press('ArrowRight');
  assert.equal(await size('L').getAttribute('aria-checked'), 'true');
  await page.keyboard.press('ArrowRight');
  assert.equal(await size('S').getAttribute('aria-checked'), 'true');
  assert.ok(await isFocused(size('S')));
});

onPage('Popup', '/behavior/popup/', async (page) => {
  const inside = page.locator('nx-program').getByText('This is over the page', { exact: false });
  const about = page.getByRole('button', { name: 'About', exact: true });
  await about.click();
  await inside.waitFor();
  await page.keyboard.press('Escape');
  await inside.waitFor({ state: 'detached' });
  assert.ok(await isFocused(about));
  await page.getByRole('button', { name: 'Delete all', exact: true }).click();
  const dialog = page.getByRole('dialog', { name: 'Delete all files?' });
  await dialog.waitFor();
  await page.keyboard.press('Control+k');
  await page.waitForFunction(() => document.querySelector('site-search dialog').open);
  await page.keyboard.press('Escape');
  await page.locator('site-search dialog').waitFor({ state: 'hidden' });
  await dialog.waitFor();
  await page.mouse.click(5, 5);
  await dialog.waitFor({ state: 'detached' });
  await says(page, '3 files');
});

onPage('Brand color', '/components/brand-color/', async (page) => {
  const field = page.getByRole('textbox', { name: 'Brand color' });
  const { x, y } = await middle(field);
  await page.mouse.click(x, y); // Not `click`, which would scroll or wait where a reader can't.
  assert.ok(await isFocused(field));
  await page.keyboard.press('Control+a');
  await page.keyboard.type('#1a56ba');
  await page.locator('brand-color').getByText('#1a56ba').first().waitFor();
  assert.equal(await page.locator('brand-color').getByText(/exact/i).count() >= 4, true);
});

onPage('An example shows before its script runs', '/behavior/press-area/', (page) => says(page, 'Pressed 0 times'), {
  javaScriptEnabled: false
});

onPage('The arc to play with shows NX that compiles', '/graphics/shapes/arc/', async (page) => {
  const code = page.locator('arc-lab code.nx');
  for (const movement of ['spring', 'tween', 'none']) {
    await page.locator('arc-lab [name=movement]').selectOption(movement);
    const source = `import "../nx/graphics.nx"\nimport "../../foundation/nx/foundation.nx"\n\n${await code.textContent()}\n`;
    assert.match(source, new RegExp(`Timing\\.${movement} `));
    const files = [...definition(parts[0]), { identity: 'graphics/examples/lab.nx', source }];
    const snapshot = host.createLanguageSnapshot(files.map((file) => ({ uri: `nx://lab/${file.identity}`, ...file })));
    const problems = snapshot.diagnostics().documents.flatMap(({ diagnostics }) => diagnostics.map(({ message }) => message));
    snapshot.dispose();
    assert.deepEqual(problems, []);
  }
});
