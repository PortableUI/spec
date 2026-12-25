// Writes the demo as one HTML file, components/web/dist/index.html, which needs no server.
import { mkdirSync, writeFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { build } from 'vite';
import { host } from '../../scripts/nx.mjs';
import { compile } from './compile.mjs';

const { output } = (
  await build({
    configFile: false,
    logLevel: 'warn',
    build: { write: false, lib: { entry: fileURLToPath(new URL('demo.ts', import.meta.url)), formats: ['iife'], name: 'demo' } }
  })
)[0];
const images = compile('components/examples/demo.nx');
const modules = Object.fromEntries(Object.entries(images).map(([name, bytes]) => [name, Buffer.from(bytes).toString('base64')]));
const script = (code) => `<script>${code.replaceAll('</script', '<\\/script')}</script>`;

mkdirSync(new URL('dist/', import.meta.url), { recursive: true });
writeFileSync(
  new URL('dist/index.html', import.meta.url),
  `<!doctype html>
<html lang="en">
<meta charset="utf-8">
<meta name="viewport" content="width=device-width">
<title>PortableUI components</title>
<meta name="claude:search" content="A page to try PortableUI's trial components: buttons, switches, text inputs, radio buttons, sliders, selects and dialogs written in NX and running live. Switches at the top change between light and dark, two color themes and custom templates.">
<style>
  body { margin: 0; font-family: system-ui, sans-serif; }
  main { display: grid; grid-template-columns: minmax(0, 1fr); min-height: 100vh; }
  dialog::backdrop { background: var(--backdrop); }
  /* Only behavior takes presses. Without this, a focus ring drawn over an input would block it. */
  main div { pointer-events: none; }
  main :is(button, input, textarea, [data-drag], [data-popup], [data-scroll]) { pointer-events: auto; }
  ::placeholder { color: var(--placeholder); opacity: 1; }
</style>
<main></main>
${script(`var modules = ${JSON.stringify(modules)};`)}
${script(output[0].code)}
</html>
`
);
host.dispose();
