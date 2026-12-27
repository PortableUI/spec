// Opens pages for tests in Chrome: the one that is installed, or the one that CHROME_PATH names.
import assert from 'node:assert/strict';
import { after, before } from 'node:test';
import { chromium } from 'playwright-core';

/** Starts one browser for a test file, and gives a function that opens a page in it. */
export function browser() {
  let chrome;
  before(async () => {
    const executablePath = process.env.CHROME_PATH;
    chrome = await chromium.launch(executablePath ? { executablePath } : { channel: 'chrome' });
  });
  after(() => chrome?.close());

  /** Opens a page, does something with it, and checks that nothing went wrong in its scripts. */
  return async (url, use, options = {}) => {
    const context = await chrome.newContext({ viewport: { width: 1280, height: 900 }, ...options });
    context.setDefaultTimeout(5000);
    const page = await context.newPage();
    const errors = [];
    page.on('pageerror', (error) => errors.push(error.message));
    await page.goto(url);
    await use(page);
    assert.deepEqual(errors, []);
    await context.close();
  };
}

/** Touches a page with several fingers, each `{ id, x, y }`. `touchEnd` lifts those it lists. */
export async function fingers(page) {
  const client = await page.context().newCDPSession(page);
  return (type, points) => client.send('Input.dispatchTouchEvent', { type, touchPoints: points });
}

/** The middle of an element. */
export async function middle(locator) {
  await locator.scrollIntoViewIfNeeded();
  const { x, y, width, height } = await locator.boundingBox();
  return { x: x + width / 2, y: y + height / 2, width, height };
}
