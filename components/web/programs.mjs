// A Vite plugin that compiles the examples of behavior for the site. `virtual:nx-programs` has their compiled modules, as
// base64 by name, which `start` and `ComponentHost` run.
import { nxFiles } from '../../scripts/nx.mjs';
import { compile } from './compile.mjs';

const id = 'virtual:nx-programs';

export const nxPrograms = () => ({
  name: 'nx-programs',
  resolveId: (source) => (source === id ? `\0${id}` : undefined),
  load(resolved) {
    if (resolved === `\0${id}`) {
      // Whichever is the entry, the result has every file in the folder. None of them uses a component.
      const modules = Object.entries(compile(nxFiles('behavior/examples')[0].identity));
      const texts = modules.filter(([name]) => !name.startsWith('components/'))
        .map(([name, bytes]) => [name, Buffer.from(bytes).toString('base64')]);
      return `export default ${JSON.stringify(Object.fromEntries(texts))};`;
    }
  }
});
