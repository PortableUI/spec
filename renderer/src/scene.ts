import { fromLab, toLab } from './color.ts';
import { Track } from './motion.ts';
import { withoutPercentages } from './percentages.ts';
import type { Canvas, Element, Paint, Shadow, Timing, Transform } from './types.ts';

const none: Timing = { type: 'none' };

/** Numbers that say where something is or how big it is, with what each one is when left out. */
const measures: Record<string, number> = {
  x: 0, y: 0, width: NaN, height: NaN, cornerRadius: 0, cx: 0, cy: 0, r: 0, rx: 0, ry: 0, x1: 0, y1: 0, x2: 0, y2: 0,
  startAngle: 0, sweepAngle: 0, innerRadius: 0, outerRadius: 0, strokeWidth: 1, strokeMiterLimit: 4,
  strokeDashOffset: 0, fontSize: 16, fontWeight: 400, letterSpacing: 0
};
/** The measures that may not go below zero, or below one for a miter limit. */
const lowest: Record<string, number> = {
  width: 0, height: 0, cornerRadius: 0, r: 0, rx: 0, ry: 0, innerRadius: 0, outerRadius: 0, strokeWidth: 0,
  strokeMiterLimit: 1, fontSize: 0
};
/** Which measures each type has, beyond those of a stroke. */
const own: Record<Element['type'], string[]> = {
  Rectangle: ['x', 'y', 'width', 'height', 'cornerRadius'],
  Circle: ['cx', 'cy', 'r'],
  Ellipse: ['cx', 'cy', 'rx', 'ry'],
  Line: ['x1', 'y1', 'x2', 'y2'],
  Polyline: [],
  Polygon: [],
  Path: [],
  Arc: ['cx', 'cy', 'r', 'startAngle', 'sweepAngle'],
  Sector: ['cx', 'cy', 'outerRadius', 'innerRadius', 'startAngle', 'sweepAngle'],
  TextLine: ['x', 'y', 'fontSize', 'fontWeight', 'letterSpacing'],
  Image: ['x', 'y', 'width', 'height'],
  Group: [],
  // Not its padding or look yet.
  Canvas: ['x', 'y', 'width', 'height'],
  // Changes to a layout aren't animated here yet.
  Row: [],
  Column: [],
  Box: [],
  ZStack: [],
  Grid: [],
  Text: [],
  TextInput: [],
  PressArea: [],
  FocusGroup: [],
  DragArea: [],
  Popup: [],
  ScrollView: []
};
const stroked = ['strokeWidth', 'strokeMiterLimit', 'strokeDashOffset'];
const unstroked = [
  'TextLine', 'Image', 'Group', 'Canvas', 'Row', 'Column', 'Box', 'ZStack', 'Grid', 'Text', 'TextInput',
  'PressArea', 'FocusGroup', 'DragArea', 'Popup', 'ScrollView'
];

const clamp = (value: number, low: number, high: number) => Math.min(high, Math.max(low, value));

/** One property that can animate: its numbers, and how to put the numbers on screen back into the element. */
interface Part {
  /** Two values mix only if their names match, so the name says how the value is built. */
  name: string;
  group: 'movement' | 'appearance';
  values: number[];
  put(shown: number[]): void;
}

const gradientDefaults = {
  linearGradient: { x1: 0, y1: 0, x2: 1, y2: 0 },
  radialGradient: { cx: 0.5, cy: 0.5, r: 0.5 },
  conicGradient: { cx: 0.5, cy: 0.5, startAngle: 0 }
};

function paintPart(name: string, paint: Paint, put: (paint: Paint) => void): Part {
  if (typeof paint === 'string') {
    return { name, group: 'appearance', values: toLab(paint), put: (v) => put(fromLab(v)) };
  }
  const fields = Object.entries({ ...gradientDefaults[paint.type], ...paint }).filter(
    (entry): entry is [string, number] => typeof entry[1] === 'number'
  );
  return {
    name: `${name} ${paint.type} ${paint.units ?? 'box'} ${paint.stops.length}`,
    group: 'appearance',
    values: [
      ...fields.map(([, value]) => value),
      ...paint.stops.flatMap(({ offset, color }) => [offset, ...toLab(color)])
    ],
    put: (v) => {
      const stops = paint.stops.map((_, i) => {
        const [offset, ...lab] = v.slice(fields.length + i * 5, fields.length + i * 5 + 5);
        return { offset, color: fromLab(lab) };
      });
      put({ ...paint, ...Object.fromEntries(fields.map(([field], i) => [field, v[i]])), stops });
    }
  };
}

const transformDefaults: Record<Transform['type'], Record<string, number>> = {
  translate: { x: 0, y: 0 },
  scale: { x: 1, y: 1, cx: 0, cy: 0 },
  rotate: { degrees: 0, cx: 0, cy: 0 },
  matrix: {}
};

/** Every property of an element that can animate. `e` is a copy, which the parts write to. */
function parts(e: Element): Part[] {
  const out: Part[] = [];
  const target = e as unknown as Record<string, unknown>;
  for (const name of [...own[e.type], ...(unstroked.includes(e.type) ? [] : stroked)]) {
    const value = (target[name] as number | undefined) ?? measures[name];
    if (Number.isNaN(value)) {
      continue; // An image or a canvas can be without a width or height of its own.
    }
    const put = ([shown]: number[]) => {
      target[name] =
        name === 'sweepAngle' ? clamp(shown, -360, 360)
        : name === 'fontWeight' ? Math.round(clamp(shown, 1, 1000))
        : Math.max(lowest[name] ?? -Infinity, shown);
    };
    out.push({ name, group: 'movement', values: [value], put });
  }
  if ('points' in e) {
    const values = e.points.flatMap(({ x, y }) => [x, y]);
    const put = (v: number[]) => void (e.points = e.points.map((_, i) => ({ x: v[i * 2], y: v[i * 2 + 1] })));
    out.push({ name: `points ${values.length}`, group: 'movement', values, put });
  }
  if (e.type === 'Rectangle' && e.cornerRadii) {
    const { topLeft = 0, topRight = 0, bottomRight = 0, bottomLeft = 0 } = e.cornerRadii;
    const put = (v: number[]) => {
      const [topLeft, topRight, bottomRight, bottomLeft] = v.map((radius) => Math.max(0, radius));
      e.cornerRadii = { topLeft, topRight, bottomRight, bottomLeft };
    };
    out.push({ name: 'cornerRadii', group: 'movement', values: [topLeft, topRight, bottomRight, bottomLeft], put });
  }
  if (e.type === 'Canvas' && e.viewBox) {
    const { x = 0, y = 0, width, height } = e.viewBox;
    // A view box can't be empty, so a bounce stops just before that.
    const put = ([x, y, width, height]: number[]) =>
      void (e.viewBox = { x, y, width: Math.max(1e-6, width), height: Math.max(1e-6, height) });
    out.push({ name: 'viewBox', group: 'movement', values: [x, y, width, height], put });
  }
  if ('strokeDashArray' in e && e.strokeDashArray) {
    const values = e.strokeDashArray;
    const put = (v: number[]) => void (e.strokeDashArray = v.map((length) => Math.max(0, length)));
    out.push({ name: `strokeDashArray ${values.length}`, group: 'movement', values, put });
  }
  if (e.transform && e.transform.every(({ type }) => type !== 'matrix')) {
    const steps = e.transform.map((step) => {
      const uniform = step.type === 'scale' ? { y: step.x ?? 1 } : {};
      const numbers = { ...transformDefaults[step.type], ...uniform, ...step } as unknown as Record<string, number>;
      return { type: step.type, numbers };
    });
    const fields = steps.map(({ type }) => Object.keys(transformDefaults[type]));
    const values = steps.flatMap(({ numbers }, i) => fields[i].map((field) => numbers[field]));
    const put = (v: number[]) => {
      let at = 0;
      e.transform = steps.map(({ type }, i) =>
        ({ type, ...Object.fromEntries(fields[i].map((field) => [field, v[at++]])) }) as unknown as Transform
      );
    };
    out.push({ name: `transform ${steps.map(({ type }) => type).join(' ')}`, group: 'movement', values, put });
  }
  const fill = e.type === 'TextLine' ? (e.fill ?? '#000000') : 'fill' in e ? e.fill : undefined;
  if (fill) {
    out.push(paintPart('fill', fill, (paint) => void ((e as { fill?: Paint }).fill = paint)));
  }
  if ('stroke' in e && e.stroke) {
    out.push(paintPart('stroke', e.stroke, (paint) => void (e.stroke = paint)));
  }
  if ('shadows' in e && e.shadows) {
    const values = e.shadows.flatMap(({ color, x = 0, y = 0, blur = 0 }) => [x, y, blur, ...toLab(color)]);
    const put = (v: number[]) => {
      e.shadows = e.shadows!.map((_, i): Shadow => {
        const [x, y, blur, ...lab] = v.slice(i * 7, i * 7 + 7);
        return { x, y, blur: Math.max(0, blur), color: fromLab(lab) };
      });
    };
    out.push({ name: `shadows ${e.shadows.length}`, group: 'appearance', values, put });
  }
  const putOpacity = ([shown]: number[]) => void (e.opacity = clamp(shown, 0, 1));
  out.push({ name: 'opacity', group: 'appearance', values: [e.opacity ?? 1], put: putOpacity });
  return out;
}

type Tracks = Map<string, { track: Track; put: Part['put'] }>;

/**
 * The values on screen for one canvas: it takes new versions of it, and moves toward them as time passes. `enter` and `exit`
 * are not done yet, so elements come and go at once.
 */
export class Scene {
  /** The canvas as it looks now, partway through any animation. */
  shown: Canvas;
  reducedMotion = false;
  #tracks: Tracks = new Map();
  /** The time of the last tick, while something moves. */
  #now: number | undefined;

  constructor(canvas: Canvas) {
    this.shown = canvas;
    this.update(canvas);
  }

  /** Aims every value at the new version. */
  update(version: Canvas): void {
    const canvas = withoutPercentages(version);
    const next: Tracks = new Map();
    const visit = (e: Element, path: string): Element => {
      const copy = { ...e };
      for (const { name, group, values, put } of parts(copy)) {
        const id = `${path} ${name}`;
        const old = this.#tracks.get(id)?.track;
        const track = old ?? new Track(values);
        if (old) {
          const standard: Timing = group === 'movement' ? { type: 'spring' } : { type: 'tween' };
          const timing = e.transition ? (e.transition[group] ?? standard) : none;
          const delay = e.transition && (e.transition.delay ?? 0);
          track.aim(values, this.reducedMotion && group === 'movement' ? none : timing, this.#now, delay);
        }
        put(track.shown);
        next.set(id, { track, put });
      }
      if ('clip' in copy && copy.clip) {
        copy.clip = visit(copy.clip, `${path}/clip`) as typeof copy.clip;
      }
      if (copy.type === 'Group' || copy.type === 'Canvas') {
        copy.children = visitAll(copy.children, path);
      }
      return copy;
    };
    const visitAll = (children: Element[] | undefined, path: string) => {
      const keys = new Set<string>();
      return children?.map((child, i) => {
        const name = `${child.type}=${child.key}`;
        // Only the first with a key counts, and the others are matched by their positions.
        const isKeyed = child.key !== undefined && !keys.has(name);
        keys.add(name);
        return visit(child, `${path}/${isKeyed ? name : `${child.type}#${i}`}`);
      });
    };
    this.shown = visit(canvas, '') as Canvas;
    this.#tracks = next;
  }

  /** Moves every value to where it is at `now`, in ms. Returns whether anything is still moving. */
  tick(now: number): boolean {
    let active = false;
    for (const { track, put } of this.#tracks.values()) {
      if (track.active) {
        track.tick(now);
        put(track.shown);
        active ||= track.active;
      }
    }
    this.#now = active ? now : undefined;
    return active;
  }
}
