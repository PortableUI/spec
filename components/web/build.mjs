// Writes the demo as one HTML file, components/web/dist/index.html, which needs no server.
import { mkdirSync, writeFileSync } from 'node:fs';
import { host } from '../../scripts/nx.mjs';
import { page } from './page.mjs';

const html = await page({ entry: 'components/examples/demo.nx', root: 'Demo', title: 'PortableUI components' });
mkdirSync(new URL('dist/', import.meta.url), { recursive: true });
writeFileSync(new URL('dist/index.html', import.meta.url), html);
host.dispose();
