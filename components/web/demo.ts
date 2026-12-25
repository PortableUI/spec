import { ComponentHost } from './host.ts';

declare const modules: Record<string, string>;

const bytes = Object.entries(modules).map(([name, base64]) => [name, Uint8Array.from(atob(base64), (c) => c.charCodeAt(0))]);
new ComponentHost(document.querySelector('main')!, Object.fromEntries(bytes), 'components/examples/demo.nx', { root: 'Demo' });
