// Loads the NX compiler and the NX files in graphics.
import { readdirSync, readFileSync } from 'node:fs';
import { createNxHost, loadNxModule } from '@nx-lang/sdk-wasm';

export const graphics = new URL('../graphics/', import.meta.url);
export const host = createNxHost(await loadNxModule());

/** The NX files in a folder of graphics, named by their path from there. */
export const nxFiles = (folder) =>
  readdirSync(new URL(`${folder}/`, graphics))
    .filter((file) => file.endsWith('.nx'))
    .map((file) => ({ identity: `${folder}/${file}`, source: read(`${folder}/${file}`) }));

const read = (path) => readFileSync(new URL(path, graphics), 'utf8');
