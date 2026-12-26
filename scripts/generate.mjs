// Writes each part's JSON files from the NX files beside them. With --check, only reports whether they are up to date.
import { readFileSync, writeFileSync } from 'node:fs';
import { generateExamples } from './generate-examples.mjs';
import { generateSchema } from './generate-schema.mjs';
import { host, parts, root } from './nx.mjs';

for (const part of parts) {
  const schema = generateSchema(part);
  const outputs = [
    { path: `${part.name}/schema.json`, text: `${JSON.stringify(schema, null, 2)}\n` },
    ...(part.programs ? [] : generateExamples(part, schema))
  ];
  for (const { path, text } of outputs) {
    const url = new URL(path, root);
    if (!process.argv.includes('--check')) {
      writeFileSync(url, text);
    } else if (readFileSync(url, 'utf8') !== text) {
      console.error(`${path} is out of date. Run "npm run generate" and commit the result.`);
      process.exitCode = 1;
    }
  }
}
host.dispose();
