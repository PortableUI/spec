import { edges, isWrapper, isLayout, limited } from './layout.ts';
import type { Canvas, Element } from './types.ts';

/** The part of a canvas that its children's coordinates count in. */
export interface Space {
  x: number;
  y: number;
  width: number;
  height: number;
}

/** What a percentage of each number counts from, and what it is a part of. */
const scales: Record<string, (space: Space) => [from: number, whole: number]> = {};
for (const name of ['x', 'cx', 'x1', 'x2']) {
  scales[name] = ({ x, width }) => [x, width];
}
for (const name of ['y', 'cy', 'y1', 'y2']) {
  scales[name] = ({ y, height }) => [y, height];
}
for (const name of ['width', 'rx']) {
  scales[name] = ({ width }) => [0, width];
}
for (const name of ['height', 'ry']) {
  scales[name] = ({ height }) => [0, height];
}
for (const name of ['r', 'outerRadius', 'innerRadius']) {
  scales[name] = ({ width, height }) => [0, Math.min(width, height)];
}

/** The space inside a canvas. Undefined where it depends on the layout around it. */
export function innerSpace(canvas: Canvas): Space | undefined {
  const { viewBox, width, height } = canvas;
  if (viewBox) {
    return { x: 0, y: 0, ...viewBox };
  }
  if (width === undefined || height === undefined) {
    return undefined;
  }
  const { across, down } = edges(canvas);
  return { x: 0, y: 0, width: limited(canvas, 'width', width) - across * 2, height: limited(canvas, 'height', height) - down * 2 };
}

/**
 * An element with a number in place of every percentage. `space` is that of the canvas around it. Without one, a width or
 * height is left out, and any other percentage is 0. What is in a canvas whose size isn't known yet stays as it is.
 */
export function withoutPercentages<T extends Element>(element: T, space?: Space): T {
  const fields = Object.entries(element).map(([name, value]) => [name, name in scales ? inUnits(name, value, space) : value]);
  const e = Object.fromEntries(fields) as Element;
  if ('points' in e) {
    e.points = e.points.map(({ x, y }) => ({ x: inUnits('x', x, space)!, y: inUnits('y', y, space)! }));
  }
  if ('clip' in e && e.clip) {
    e.clip = withoutPercentages(e.clip, space);
  }
  if (e.type === 'Canvas') {
    if (space && !e.viewBox) {
      e.width ??= space.width;
      e.height ??= space.height;
    }
    const inner = innerSpace(e);
    if (inner) {
      e.children = e.children?.map((child) => withoutPercentages(child, inner));
    }
  } else if (e.type === 'Box' || isWrapper(e)) {
    e.child &&= withoutPercentages(e.child);
  } else if (e.type === 'Grid') {
    // A row's height can be a string such as "1fr", which stays.
    e.children = e.children?.map((child) =>
      child.type === 'GridRow'
        ? { ...child, children: child.children?.map((inner) => withoutPercentages(inner)) }
        : withoutPercentages(child)
    );
  } else if ('children' in e) {
    e.children = e.children?.map((child) => withoutPercentages(child, isLayout(e) ? undefined : space));
  }
  return e as T;
}

/** The types only have numbers, because everything after this step does. The JSON can have a string such as "50%". */
function inUnits(name: string, value: number | string | undefined, space: Space | undefined): number | undefined {
  if (typeof value !== 'string') {
    return value;
  }
  if (!space) {
    return name === 'width' || name === 'height' ? undefined : 0;
  }
  const [from, whole] = scales[name](space);
  return from + (parseFloat(value) / 100) * whole;
}
