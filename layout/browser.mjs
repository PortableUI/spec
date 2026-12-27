/**
 * Compares the rules with a browser's own flexbox and grid, for random layouts:
 *
 *   CHROME_PATH=/usr/bin/chromium node layout/browser.mjs 5000
 *
 * The second argument is a seed, to get other layouts. With `tests` as the first one, it compares those in layout/tests.
 *
 * It prints the simplest layouts that differ and aren't among the
 * exceptions on the site's page "How sizes are worked out", which `isException` below knows. Not all of those that differ
 * for another reason have to be mistakes: a browser rounds to 1/64 of a pixel, which can move a word to another line.
 */
import { readdirSync, readFileSync } from 'node:fs';
import { chromium } from 'playwright-core';
import { contents, edges, layout, resizes } from '../renderer/src/layout.ts';
import { elementHtml } from '../renderer/src/html.ts';
import { measure } from '../renderer/src/made-up-font.ts';
import { randomLayouts } from './random.mjs';

const font = readFileSync(new URL('tests/made-up-font.ttf', import.meta.url)).toString('base64');
const page = `<!doctype html>
<style>
  @font-face { font-family: Made; src: url(data:font/ttf;base64,${font}) }
  * { margin: 0 }
  body { font-family: Made }
</style>
<div id="space" style="position: relative"></div>`;

const inside = (e) => (['Row', 'Column', 'Box', 'ZStack', 'Grid', 'GridRow'].includes(e.type) ? contents(e) : []);
/** Only what the page needs to find each element again: its type and its children. */
const shape = (e) => ({ type: e.type, children: inside(e).map(shape) });

/** A transform changes what is drawn, but not the place in the layout. */
const withoutTransforms = (e) => JSON.parse(JSON.stringify(e), (name, value) => (name === 'transform' ? undefined : value));

/** Runs in the page. Where everything is, by JSON Pointer. */
function placesInBrowser(tests) {
  const space = document.getElementById('space');
  return tests.map(({ width, height, html, root }) => {
    space.style.width = `${width}px`;
    space.style.height = height === undefined ? '' : `${height}px`;
    space.innerHTML = html;
    const outer = space.getBoundingClientRect();
    const places = {};
    const visit = (e, node, path) => {
      const box = node.getBoundingClientRect();
      places[path] = [box.x - outer.x, box.y - outer.y, box.width, box.height];
      const nodes = [...node.children].filter((child) => child.style.position !== 'absolute').values();
      const enter = ({ type, children }, path) =>
        children.forEach((child, i) => {
          const at = `${path}/${type === 'Box' ? 'child' : `children/${i}`}`;
          if (child.type === 'GridRow') {
            enter(child, at);
          } else {
            visit(child, nodes.next().value, at);
          }
        });
      if (e.children.length > 0) {
        enter(e, path);
      }
    };
    visit(root, space.firstElementChild, '');
    return places;
  });
}

/** An element and everything in it, each with its place. */
const all = (e, places, browser, path = '') => [
  { e, place: places.get(path), children: inside(e).map((child, i) => ({ child, inBrowser: browser[pathOf(e, path, i)] })) },
  ...inside(e).flatMap((child, i) => all(child, places, browser, pathOf(e, path, i)))
];
const pathOf = (e, path, i) => `${path}/${e.type === 'Box' ? 'child' : `children/${i}`}`;

/** Whether a layout has something that is known to differ, as listed on the site. */
function isException(root, places, browser) {
  const elements = all(root, places, browser);
  const has = (e, ...names) => names.some((name) => e[name] !== undefined);
  const spans = (e) => inside(e).some((child) => child.columnSpan > 1 || spans(child));
  return elements.some(({ e, place, children }) => {
    const isLayered = e.type === 'Box' || e.type === 'ZStack';
    const rows = children.map(({ child }) => child).filter(({ type }) => type === 'GridRow');
    const cells = e.type === 'Grid' ? children.flatMap(({ child }) => (child.type === 'GridRow' ? inside(child) : [child])) : [];
    return (
      (isLayered && children.some(({ inBrowser }) => inBrowser[2] > place.width - 2 * edges(e).across + 0.05)) ||
      (e.grow && has(e, 'minWidth', 'minHeight')) ||
      (e.minColumnWidth !== undefined && (spans(e) || has(e, 'minWidth', 'maxWidth'))) ||
      (e.type === 'Row' && children.some(({ child }) => has(child, 'maxWidth'))) ||
      (isLayered && children.some(({ child }) => has(child, 'minWidth'))) ||
      cells.some((child) => has(child, 'minWidth')) ||
      new Set(cells.filter(({ rowSpan }) => rowSpan > 1).map((child) => resizes(child) && !has(child, 'height'))).size > 1 ||
      [...rows.map(({ height }) => height), ...(e.columns ?? [])].includes('0fr') ||
      // Only for a container does it matter where its own baseline comes from.
      (inside(e).length > 0 && (e.alignSelf === 'baseline' || children.some(({ child }) => child.alignItems === 'baseline'))) ||
      (e.alignItems === 'baseline' && [...children.map(({ child }) => child), ...cells].some((child) => inside(child).length > 0))
    );
  });
}

const [, , count = 1000, seed = 1] = process.argv;
const folder = new URL('tests/', import.meta.url);
const files = readdirSync(folder).filter((name) => name.endsWith('.json'));
const tests = count === 'tests'
  ? files.map((name) => ({ name, ...JSON.parse(readFileSync(new URL(name, folder), 'utf8')) }))
  : randomLayouts(Number(count), Number(seed));
const executablePath = process.env.CHROME_PATH;
const chrome = await chromium.launch(executablePath ? { executablePath } : { channel: 'chrome' });
const tab = await chrome.newPage({ viewport: { width: 1400, height: 900 } });
await tab.setContent(page);
await tab.evaluate(() => document.fonts.load('16px Made'));

/** A browser rounds sizes, and also how wide each letter is, so the more letters, the more it can differ. */
const tolerance = (size) => 0.5 + Math.abs(size) * 0.002;
const totals = { same: 0, exceptions: 0, others: 0 };
const others = [];
for (let from = 0; from < tests.length; from += 500) {
  const some = tests.slice(from, from + 500);
  const data = some.map(({ width, height, element }) => ({
    width, height, root: shape(element),
    // The space that an app gives is the size of the outermost element, if that has none of its own.
    html: elementHtml(withoutTransforms(height === undefined ? element : { height, ...element }), 'e')
  }));
  const found = await tab.evaluate(placesInBrowser, data);
  some.forEach(({ name, width, height, element }, i) => {
    const places = layout(element, { width, height }, measure);
    const different = Object.entries(found[i]).find(([path, browser]) => {
      const { x, y, width, height } = places.get(path);
      return [x, y, width, height].some((value, at) => Math.abs(value - browser[at]) > tolerance(value));
    });
    const kind = !different ? 'same' : isException(element, places, found[i]) ? 'exceptions' : 'others';
    totals[kind]++;
    if (kind === 'others') {
      const { x, y, width: w, height: h } = places.get(different[0]);
      others.push({ name, width, height, element, path: different[0], rules: [x, y, w, h], browser: different[1] });
    }
  });
}
await chrome.close();

console.log(`${totals.same} are the same, ${totals.exceptions} differ and have a known exception, and ${totals.others} differ without one`);
const size = (test) => JSON.stringify(test.element).length;
for (const test of others.sort((a, b) => size(a) - size(b)).slice(0, 5)) {
  console.log(JSON.stringify(test));
}
if (count === 'tests' && others.length > 0) {
  process.exitCode = 1;
}
