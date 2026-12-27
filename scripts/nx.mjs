// Loads the NX compiler and the NX files that define each part of PortableUI.
import { readdirSync, readFileSync } from 'node:fs';
import { createNxHost, loadNxModule } from '@nx-lang/sdk-wasm';

export const root = new URL('../', import.meta.url);
export const host = createNxHost(await loadNxModule());

/** The parts an engine can support: the folders that define each one, and the type of what an engine receives. */
export const parts = [
  { name: 'graphics', title: 'PortableUI Graphics', folders: ['foundation', 'graphics'], receives: 'Canvas' },
  { name: 'layout', title: 'PortableUI Layout', folders: ['foundation', 'graphics', 'layout'], receives: 'UIElement' },
  {
    name: 'behavior', title: 'PortableUI Behavior', folders: ['foundation', 'graphics', 'layout', 'behavior'], receives: 'UIElement',
    // Its examples are programs, which keep a state and answer events, so they have no JSON.
    programs: true
  }
];

/** The NX files in a folder, named by their path from the top of the repository. */
export const nxFiles = (folder) =>
  readdirSync(new URL(`${folder}/`, root))
    .filter((file) => file.endsWith('.nx'))
    .map((file) => ({ identity: `${folder}/${file}`, source: readFileSync(new URL(`${folder}/${file}`, root), 'utf8') }));

/** The NX files that define a part. */
export const definition = ({ folders }) => folders.flatMap((folder) => nxFiles(`${folder}/nx`));
