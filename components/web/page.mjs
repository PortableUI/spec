// Makes a page of an NX program: one HTML file that needs no server.
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { build } from 'vite';
import { compile } from './compile.mjs';

/** `entry` is a path from the top of the repository, and `root` the component in it to show. */
export async function page({ entry, root, title }) {
  const { output } = (
    await build({
      configFile: false,
      logLevel: 'warn',
      build: { write: false, lib: { entry: fileURLToPath(new URL('demo.ts', import.meta.url)), formats: ['iife'], name: 'demo' } }
    })
  )[0];
  const modules = Object.fromEntries(
    Object.entries(compile(entry)).map(([name, bytes]) => [name, Buffer.from(bytes).toString('base64')])
  );
  const script = (code) => `<script>${code.replaceAll('</script', '<\\/script')}</script>`;
  const values = Object.entries({ modules, entry, root }).map(([name, value]) => `var ${name} = ${JSON.stringify(value)};`);
  return `<!doctype html>
<html lang="en">
<meta charset="utf-8">
<meta name="viewport" content="width=device-width">
<title>${title}</title>
<style>
  body { margin: 0; font-family: system-ui, sans-serif; }
  main { display: grid; grid-template-columns: minmax(0, 1fr); min-height: 100vh; }
${readFileSync(new URL('host.css', import.meta.url), 'utf8')}</style>
<main></main>
${script(values.join('\n'))}
${script(output[0].code)}
</html>
`;
}
