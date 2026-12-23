// Writes the JSON files in graphics from the NX files beside them. With --check, only reports whether they are up to date.
import { readFileSync, writeFileSync } from 'node:fs';
import { generateExamples } from './generate-examples.mjs';
import { schema } from './generate-schema.mjs';
import { graphics, host } from './nx.mjs';

const outputs = [{ path: 'schema.json', text: `${JSON.stringify(schema, null, 2)}\n` }, ...generateExamples(schema)];
for (const { path, text } of outputs) {
  const url = new URL(path, graphics);
  if (!process.argv.includes('--check')) {
    writeFileSync(url, text);
  } else if (readFileSync(url, 'utf8') !== text) {
    console.error(`graphics/${path} is out of date. Run "npm run generate" and commit the result.`);
    process.exitCode = 1;
  }
}
host.dispose();
