// A Vite plugin that compiles the examples that run on the site. Each virtual module has compiled NX, as base64 by name,
// which `start` and `ComponentHost` run.
import { nxFiles } from '../../scripts/nx.mjs';
import { compile } from './compile.mjs';

const brandColor = 'components/examples/brand-color.nx';

/** What each virtual module holds. */
const programs = {
  // Whichever is the entry, the result has every file in the folder. None of these uses a component.
  'virtual:nx-programs': () =>
    Object.entries(compile(nxFiles('behavior/examples')[0].identity)).filter(([name]) => !name.startsWith('components/')),
  'virtual:nx-brand-color': () =>
    Object.entries(compile(brandColor)).filter(([name]) => name === brandColor || !name.includes('/examples/'))
};

export const nxPrograms = () => ({
  name: 'nx-programs',
  resolveId: (source) => (source in programs ? `\0${source}` : undefined),
  load(resolved) {
    const modules = programs[resolved.slice(1)]?.();
    if (modules) {
      const texts = modules.map(([name, bytes]) => [name, Buffer.from(bytes).toString('base64')]);
      return `export default ${JSON.stringify(Object.fromEntries(texts))};`;
    }
  }
});
