import type { Drawing } from '@portableui/renderer/types.ts';
import lake from './assets/lake.png';

const files = import.meta.glob<Drawing>('../../graphics/examples/*.json', { eager: true, import: 'default' });

/** A drawing from graphics/examples, which the tests check against the schema. */
export function example(name: string): Drawing {
  const drawing = files[`../../graphics/examples/${name}.json`];
  if (!drawing) {
    throw new Error(`There is no example named ${name}`);
  }
  return drawing;
}

/** Where each image source in the examples is found. */
export const images = { lake: lake.src };
