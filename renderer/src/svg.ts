import { layoutHtml } from './html.ts';
import { isLayout } from './layout.ts';
import { arcPath, pointAt, rectanglePath, sectorPath } from './shapes.ts';
import type {
  ConicGradient, Drawing, Element, FilledShape, Fit, GradientStop, LayoutElement, Paint, Shadow, Transform, ViewBox
} from './types.ts';

type Attributes = Record<string, string | number | undefined>;
type Rect = [x: number, y: number, width: number, height: number];

export const escape = (text: string) => text.replace(/[&<>"]/g, (c) => `&#${c.charCodeAt(0)};`);
export const tag = (name: string, attributes: Attributes, content = '') => {
  const list = Object.entries(attributes).filter(([, value]) => value !== undefined);
  return `<${name}${list.map(([key, value]) => ` ${key}="${escape(String(value))}"`).join('')}>${content}</${name}>`;
};
export const aspect: Record<Fit, string | undefined> = { contain: undefined, cover: 'xMidYMid slice', fill: 'none' };

/**
 * The box around a shape, without its stroke or transform. Gradients and layout both use it. Undefined where only the
 * browser can tell. `view` is the space that a shape without a size of its own spans.
 */
export function shapeBox(e: Element, view: Required<ViewBox> = { x: 0, y: 0, width: 0, height: 0 }): Rect | undefined {
  switch (e.type) {
    case 'Rectangle':
    case 'Image': {
      const { x = 0, y = 0 } = e;
      // Without a size of its own, it leaves the same space on the far side as on the near side.
      return [x, y, e.width ?? view.width - 2 * (x - view.x), e.height ?? view.height - 2 * (y - view.y)];
    }
    case 'Drawing': {
      const { x = 0, y = 0, width, height, viewBox } = e;
      if (viewBox) {
        const ratio = viewBox.width / viewBox.height;
        const across = width ?? (height === undefined ? viewBox.width : height * ratio);
        return [x, y, across, height ?? across / ratio];
      }
      return [x, y, width ?? view.width - 2 * (x - view.x), height ?? view.height - 2 * (y - view.y)];
    }
    case 'Circle':
    case 'Arc':
      return [(e.cx ?? 0) - e.r, (e.cy ?? 0) - e.r, e.r * 2, e.r * 2];
    case 'Sector':
      return [(e.cx ?? 0) - e.outerRadius, (e.cy ?? 0) - e.outerRadius, e.outerRadius * 2, e.outerRadius * 2];
    case 'Ellipse':
      return [(e.cx ?? 0) - e.rx, (e.cy ?? 0) - e.ry, e.rx * 2, e.ry * 2];
    case 'Line':
      return around([[e.x1, e.y1], [e.x2, e.y2]]);
    case 'Polyline':
    case 'Polygon':
      return around(e.points.map(({ x, y }) => [x, y]));
    case 'Group': {
      const boxes = (e.children ?? []).map((child) => shapeBox(child, view));
      return boxes.every((box) => box !== undefined)
        ? around(boxes.flatMap(([x, y, width, height]) => [[x, y], [x + width, y + height]]))
        : undefined;
    }
    default:
      return undefined;
  }
}

function around(points: [x: number, y: number][]): Rect {
  const [xs, ys] = [points.map(([x]) => x), points.map(([, y]) => y)];
  const [x, y] = [Math.min(...xs), Math.min(...ys)];
  return [x, y, Math.max(...xs) - x, Math.max(...ys) - y];
}

/** Draws one drawing as SVG text. */
class Writer {
  readonly #definitions: string[] = [];
  readonly #view: Required<ViewBox>;
  readonly #prefix: string;
  readonly #images: Record<string, string>;
  /** How many drawings and layouts are inside this one. Each has its own ids. */
  #inner = 0;

  constructor(view: ViewBox, prefix: string, images: Record<string, string>) {
    this.#view = { x: 0, y: 0, ...view };
    this.#prefix = prefix;
    this.#images = images;
  }

  /** A whole drawing, with what it refers to in front. `attributes` come before its own. */
  drawing({ viewBox, fit = 'contain', clipToBounds, accessibility, children = [] }: Drawing, attributes: Attributes) {
    const content = children.map((child) => this.element(child)).join('');
    const definitions = this.#definitions.length > 0 ? tag('defs', {}, this.#definitions.join('')) : '';
    const { style, ...others } = attributes;
    const own: Attributes = {
      viewBox: viewBox && `${viewBox.x ?? 0} ${viewBox.y ?? 0} ${viewBox.width} ${viewBox.height}`,
      preserveAspectRatio: aspect[fit],
      style: [style, clipToBounds ? 'overflow:hidden' : 'overflow:visible'].filter(Boolean).join(';'),
      'aria-hidden': accessibility?.hidden ? 'true' : undefined,
      'aria-label': [accessibility?.label, accessibility?.description].filter(Boolean).join(': ') || undefined
    };
    return tag('svg', { ...others, ...own }, definitions + content);
  }

  /** Adds something the drawing refers to, and returns the reference. */
  #define(name: string, attributes: Attributes, content: string): string {
    const id = `${this.#prefix}-${this.#definitions.length}`;
    this.#definitions.push(tag(name, { id, ...attributes }, content));
    return `url(#${id})`;
  }

  #paint(paint: Paint | undefined, e: Element): string {
    if (paint === undefined || typeof paint === 'string') {
      return paint ?? 'none';
    }
    const stops = premultiplied(paint.stops)
      .map(({ offset, color }) => tag('stop', { offset, 'stop-color': color }))
      .join('');
    const box = shapeBox(e, this.#view);
    if (paint.type === 'radialGradient') {
      const { cx = 0.5, cy = 0.5, r = 0.5, units } = paint;
      return this.#define('radialGradient', { cx, cy, r, gradientUnits: svgUnits(units) }, stops);
    }
    if (paint.type === 'conicGradient') {
      return this.#conic(paint, box);
    }
    const { x1 = 0, y1 = 0, x2 = 1, y2 = 0, units } = paint;
    // SVG slants a gradient along with the box, so the two ends are worked out here instead. A path or text falls back
    // to SVG's way, because its box isn't known.
    const place = (x: number, y: number) =>
      box && units !== 'local' ? [box[0] + x * box[2], box[1] + y * box[3]] : [x, y];
    const [[ax, ay], [bx, by]] = [place(x1, y1), place(x2, y2)];
    const gradientUnits = box ? 'userSpaceOnUse' : svgUnits(units);
    return this.#define('linearGradient', { x1: ax, y1: ay, x2: bx, y2: by, gradientUnits }, stops);
  }

  /** SVG has no conic gradient, so this makes one from thin slices. */
  #conic({ cx = 0.5, cy = 0.5, startAngle = 0, stops, units }: ConicGradient, box: Rect | undefined): string {
    const view = this.#view;
    const [bx, by, width, height] = box ?? [view.x, view.y, view.width, view.height];
    const [x, y] = units === 'local' ? [cx, cy] : [bx + cx * width, by + cy * height];
    const radius = 2 * Math.hypot(view.width, view.height);
    const count = 180;
    const slices = Array.from({ length: count }, (_, i) => {
      const from = startAngle + (i * 360) / count;
      // Each slice reaches under the next one, so that no gap shows between them.
      const corners = [from, from + (i === count - 1 ? 360 / count : 720 / count)].map((a) => pointAt(x, y, radius, a));
      return tag('path', { d: `M${x} ${y}L${corners.join('L')}Z`, fill: colorAt(stops, (i + 0.5) / count) });
    });
    const area = { x: x - radius, y: y - radius, width: radius * 2, height: radius * 2 };
    const viewBox = Object.values(area).join(' ');
    return this.#define('pattern', { ...area, viewBox, patternUnits: 'userSpaceOnUse' }, slices.join(''));
  }

  #shadows(shadows: Shadow[]): string {
    const { x, y, width, height } = this.#view;
    const steps = shadows.map(
      ({ color, x: dx = 0, y: dy = 0, blur = 0 }, i) =>
        tag('feGaussianBlur', { in: 'SourceAlpha', stdDeviation: blur / 2 }) +
        tag('feOffset', { dx, dy, result: `b${i}` }) +
        tag('feFlood', { 'flood-color': color }) +
        tag('feComposite', { in2: `b${i}`, operator: 'in', result: `s${i}` })
    );
    const order = [...shadows.map((_, i) => `s${i}`).reverse(), 'SourceGraphic'];
    const merge = tag('feMerge', {}, order.map((layer) => tag('feMergeNode', { in: layer })).join(''));
    const area = { x: x - width, y: y - height, width: width * 3, height: height * 3 };
    return this.#define(
      'filter',
      { ...area, filterUnits: 'userSpaceOnUse', 'color-interpolation-filters': 'sRGB' },
      steps.join('') + merge
    );
  }

  /** The tag and geometry of a shape. Undefined when there is nothing to draw. */
  #geometry(
    e: Exclude<Element, LayoutElement | Drawing | { type: 'Group' }>
  ): [name: string, attributes: Attributes, content?: string] | undefined {
    switch (e.type) {
      case 'Rectangle': {
        const [x, y, width, height] = shapeBox(e, this.#view)!;
        if (width <= 0 || height <= 0) {
          return undefined;
        }
        return e.cornerRadii
          ? ['path', { d: rectanglePath(x, y, width, height, e.cornerRadii) }]
          : ['rect', { x, y, width, height, rx: Math.min(e.cornerRadius ?? 0, width / 2, height / 2) }];
      }
      case 'Circle':
        return ['circle', { cx: e.cx ?? 0, cy: e.cy ?? 0, r: e.r }];
      case 'Ellipse':
        return ['ellipse', { cx: e.cx ?? 0, cy: e.cy ?? 0, rx: e.rx, ry: e.ry }];
      case 'Line':
        return ['line', { x1: e.x1, y1: e.y1, x2: e.x2, y2: e.y2 }];
      case 'Polyline':
      case 'Polygon': {
        const points = e.points.map(({ x, y }) => `${x},${y}`).join(' ');
        return [e.type.toLowerCase(), { points, 'fill-rule': e.fillRule, 'clip-rule': e.fillRule }];
      }
      case 'Path':
        return ['path', { d: e.data, 'fill-rule': e.fillRule, 'clip-rule': e.fillRule }];
      case 'Arc':
        return ['path', { d: arcPath(e.cx ?? 0, e.cy ?? 0, e.r, e.startAngle ?? 0, e.sweepAngle) }];
      case 'Sector': {
        const d = sectorPath(e.cx ?? 0, e.cy ?? 0, e.outerRadius, e.innerRadius ?? 0, e.startAngle ?? 0, e.sweepAngle);
        return ['path', { d }];
      }
      case 'TextLine': {
        const attributes = {
          x: e.x ?? 0,
          y: e.y ?? 0,
          // SVG can't measure from the middle of a capital, so this uses the usual height of one.
          dy: e.verticalAnchor === 'middle' ? '0.36em' : undefined,
          'text-anchor': e.textAnchor,
          'font-size': e.fontSize ?? 16,
          'font-weight': e.fontWeight ?? 400,
          'font-family': e.fontFamily,
          'font-style': e.fontStyle,
          'letter-spacing': e.letterSpacing
        };
        return ['text', attributes, escape(e.text)];
      }
      case 'Image': {
        const [x, y, width, height] = shapeBox(e, this.#view)!;
        const { source, fit = 'contain' } = e;
        const href = this.#images[source] ?? source;
        return ['image', { x, y, width, height, href, preserveAspectRatio: aspect[fit] }];
      }
    }
  }

  element(e: Element): string {
    let drawn: string;
    if (e.type === 'Group') {
      drawn = (e.children ?? []).map((child) => this.element(child)).join('');
    } else if (e.type === 'Drawing') {
      const [x, y, width, height] = shapeBox(e, this.#view)!;
      if (width <= 0 || height <= 0) {
        return '';
      }
      const writer = new Writer(e.viewBox ?? { width, height }, `${this.#prefix}-${this.#inner++}`, this.#images);
      drawn = writer.drawing(e, { x, y, width, height });
    } else if (isLayout(e)) {
      const { x = 0, y = 0 } = e;
      const html = layoutHtml(e, `${this.#prefix}-${this.#inner++}`, this.#images);
      drawn = tag('foreignObject', { x, y, width: 1, height: 1, style: 'overflow:visible' }, html);
    } else {
      const shape = this.#geometry(e);
      if (!shape) {
        return '';
      }
      const [name, attributes, content] = shape;
      const paint: Attributes = {};
      if (e.type === 'TextLine') {
        paint.fill = this.#paint(e.fill ?? '#000000', e);
      } else if (e.type !== 'Image') {
        paint.fill = this.#paint('fill' in e ? e.fill : undefined, e);
        if (e.stroke) {
          paint.stroke = this.#paint(e.stroke, e);
          paint['stroke-width'] = e.strokeWidth;
          paint['stroke-linecap'] = e.strokeLineCap;
          paint['stroke-linejoin'] = e.strokeLineJoin;
          paint['stroke-miterlimit'] = e.strokeMiterLimit;
          paint['stroke-dasharray'] = e.strokeDashArray?.join(' ');
          paint['stroke-dashoffset'] = e.strokeDashOffset;
        }
      }
      const filter = 'shadows' in e && e.shadows ? this.#shadows(e.shadows) : undefined;
      drawn = tag(name, { ...attributes, ...paint, filter }, content);
    }
    const around: Attributes = {
      transform: e.transform?.map(svgTransform).join(' '),
      opacity: e.opacity === 1 ? undefined : e.opacity,
      'clip-path': 'clip' in e && e.clip ? this.#clip(e.clip) : undefined
    };
    const plain = Object.values(around).every((value) => value === undefined);
    return plain && e.type !== 'Group' ? drawn : tag('g', around, drawn);
  }

  #clip(clip: FilledShape): string {
    const [name, attributes] = this.#geometry(clip) ?? ['path', {}];
    const transform = clip.transform?.map(svgTransform).join(' ');
    const inner = clip.clip && this.#clip(clip.clip);
    return this.#define('clipPath', { 'clip-path': inner }, tag(name, { ...attributes, transform }));
  }
}

const svgUnits = (units: 'box' | 'local' = 'box') => (units === 'box' ? 'objectBoundingBox' : 'userSpaceOnUse');

function svgTransform(step: Transform): string {
  switch (step.type) {
    case 'translate':
      return `translate(${step.x ?? 0} ${step.y ?? 0})`;
    case 'scale': {
      const { x = 1, y = x, cx = 0, cy = 0 } = step;
      return `translate(${cx} ${cy}) scale(${x} ${y}) translate(${-cx} ${-cy})`;
    }
    case 'rotate':
      return `rotate(${step.degrees} ${step.cx ?? 0} ${step.cy ?? 0})`;
    case 'matrix':
      return `matrix(${step.a} ${step.b} ${step.c} ${step.d} ${step.e} ${step.f})`;
  }
}

const channels = (color: string) => [1, 3, 5, 7].map((i) => parseInt(color.slice(i, i + 2) || 'ff', 16) / 255);

/** Two colors mixed the way gradients mix them: in sRGB, with premultiplied alpha. */
function mix(from: string, to: string, t: number): string {
  const [a, b] = [channels(from), channels(to)];
  const alpha = a[3] + (b[3] - a[3]) * t;
  const mixed = a.slice(0, 3).map((c, i) => (alpha ? (c * a[3] * (1 - t) + b[i] * b[3] * t) / alpha : 0));
  return `#${[...mixed, alpha].map((c) => Math.round(c * 255).toString(16).padStart(2, '0')).join('')}`;
}

function colorAt(stops: GradientStop[], offset: number): string {
  const next = stops.findIndex((stop) => stop.offset > offset);
  if (next <= 0) {
    return stops.at(next)!.color;
  }
  const [from, to] = [stops[next - 1], stops[next]];
  return mix(from.color, to.color, (offset - from.offset) / (to.offset - from.offset));
}

/** SVG doesn't premultiply alpha, so stops with different transparency get more stops between them. */
function premultiplied(stops: GradientStop[]): GradientStop[] {
  return stops.flatMap((stop, i) => {
    const next = stops[i + 1];
    if (!next || stop.offset === next.offset || channels(stop.color)[3] === channels(next.color)[3]) {
      return [stop];
    }
    return Array.from({ length: 16 }, (_, step) => ({
      offset: stop.offset + ((next.offset - stop.offset) * step) / 16,
      color: mix(stop.color, next.color, step / 16)
    }));
  });
}

/**
 * A drawing as SVG text. `prefix` has to differ between drawings on one page, because SVG refers to gradients and clips
 * by page-wide ids. `images` says where each image source is found, and `style` adds CSS to the whole picture.
 */
export function drawingSvg(
  drawing: Drawing,
  prefix: string,
  images: Record<string, string> = {},
  style?: string
): string {
  if (!drawing.viewBox) {
    throw new Error('Only drawings with a view box can be drawn as SVG so far');
  }
  const role = drawing.accessibility?.hidden ? undefined : 'img';
  return new Writer(drawing.viewBox, prefix, images).drawing(drawing, { xmlns: 'http://www.w3.org/2000/svg', role, style });
}
