import type { Canvas, Element } from '@portableui/renderer/types.ts';
import lake from './assets/lake.png';

const files = import.meta.glob<Element>('../../{graphics,layout}/examples/*.json', { eager: true, import: 'default' });

/** An example, which the tests check against the schema. */
export function example(name: string): Element {
  const element = Object.entries(files).find(([path]) => path.endsWith(`/examples/${name}.json`))?.[1];
  if (!element) {
    throw new Error(`There is no example named ${name}`);
  }
  return element;
}

/** An example that is a canvas. */
export function canvas(name: string): Canvas {
  const element = example(name);
  if (element.type !== 'Canvas') {
    throw new Error(`The example ${name} isn't a canvas`);
  }
  return element;
}

/** Where each image source in the examples is found. */
export const images = { lake: lake.src };
