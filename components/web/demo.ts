import { ComponentHost } from './host.ts';
import { fromBase64 } from './program.ts';

declare const modules: Record<string, string>;

new ComponentHost(document.querySelector('main')!, fromBase64(modules), 'components/examples/demo.nx', { root: 'Demo' });
