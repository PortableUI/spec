import { ComponentHost } from './host.ts';
import { fromBase64 } from './program.ts';

declare const modules: Record<string, string>;
declare const entry: string;
declare const root: string;

new ComponentHost(document.querySelector('main')!, fromBase64(modules), entry, { root });
