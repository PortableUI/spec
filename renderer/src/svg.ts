import { cssTransform, layoutHtml } from './html.ts';
import { canvasHeight, canvasWidth, isLayout, isWrapper, limited } from './layout.ts';
import { innerSpace, type Space, withoutPercentages } from './percentages.ts';
import { arcPath, pointAt, rectanglePath, sectorPath } from './shapes.ts';
import type {
  Canvas, ConicGradient, Element, FilledShape, Fit, GradientStop, LayoutElement, Paint, Shadow, Transform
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
 * browser can tell. `space` is that of the canvas around it, which an image without a size takes.
 */
export function shapeBox(e: Element, space: Space = { x: 0, y: 0, width: 0, height: 0 }): Rect | undefined {
  switch (e.type) {
    case 'Rectangle':
    case 'Image':
      return [e.x ?? 0, e.y ?? 0, e.width ?? space.width, e.height ?? space.height];
    case 'Canvas': {
      const width = limited(e, 'width', canvasWidth(e));
      return [e.x ?? 0, e.y ?? 0, width, limited(e, 'height', canvasHeight(e, width))];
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
      const boxes = (e.children ?? []).map((child) => shapeBox(child, space));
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

/** Whether a canvas has a look of its own, and not only what it holds. */
export const hasLook = (e: Canvas): boolean =>
  ['padding', 'paddingHorizontal', 'paddingVertical', 'background', 'border', 'cornerRadius', 'cornerRadii', 'shadows'].some(
    (name) => name in e
  );

/** Draws one canvas as SVG text. */
class Writer {
  readonly #definitions: string[] = [];
  readonly #space: Space;
  readonly #prefix: string;
  readonly #images: Record<string, string>;
  /** How many canvases and layouts are inside this one. Each has its own ids. */
  #inner = 0;

  constructor(space: Space, prefix: string, images: Record<string, string>) {
    this.#space = space;
    this.#prefix = prefix;
    this.#images = images;
  }

  /** What is inside a canvas, with what it refers to in front. `attributes` come before its own. */
  canvas({ fit = 'contain', clipToBounds, children = [] }: Canvas, attributes: Attributes) {
    const { x, y, width, height } = this.#space;
    const content = children.map((child) => this.element(child)).join('');
    const definitions = this.#definitions.length > 0 ? tag('defs', {}, this.#definitions.join('')) : '';
    const { style, ...others } = attributes;
    const own: Attributes = {
      viewBox: [x, y, width, height].join(' '),
      preserveAspectRatio: aspect[fit],
      style: [style, clipToBounds ? 'overflow:hidden' : 'overflow:visible'].filter(Boolean).join(';')
    };
    return tag('svg', { ...others, ...own }, definitions + content);
  }

  /** Adds something the canvas refers to, and returns the reference. */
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
    const box = shapeBox(e, this.#space);
    if (paint.type === 'radialGradient') {
      const { cx = 0.5, cy = 0.5, r = 0.5, units } = paint;
      if (!box || units === 'local') {
        return this.#define('radialGradient', { cx, cy, r, gradientUnits: svgUnits(units) }, stops);
      }
      // SVG's own box is that of what is drawn, which for an arc or a sector isn't the whole circle.
      const [x, y, width, height] = box;
      if (width === 0 || height === 0) {
        return paint.stops.at(-1)!.color;
      }
      const gradientTransform = `matrix(${width} 0 0 ${height} ${x} ${y})`;
      return this.#define('radialGradient', { cx, cy, r, gradientUnits: 'userSpaceOnUse', gradientTransform }, stops);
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
    const space = this.#space;
    const [bx, by, width, height] = box ?? [space.x, space.y, space.width, space.height];
    const [x, y] = units === 'local' ? [cx, cy] : [bx + cx * width, by + cy * height];
    // Far enough to reach every corner of the canvas and of the shape, with its stroke.
    const corners = [[space.x, space.y, space.width, space.height], [bx, by, width, height]].flatMap(([left, top, w, h]) =>
      [left, left + w].flatMap((cornerX) => [top, top + h].map((cornerY) => Math.hypot(cornerX - x, cornerY - y)))
    );
    const radius = 2 * Math.max(...corners);
    const count = 180;
    const colors = Array.from({ length: count }, (_, i) => colorAt(stops, (i + 0.5) / count));
    const wedge = (from: number, sweep: number, fill: string) => {
      const ends = [from, from + sweep].map((a) => pointAt(x, y, radius, a));
      return tag('path', { d: `M${x} ${y}L${ends.join('L')}Z`, fill });
    };
    const area = { x: x - radius, y: y - radius, width: radius * 2, height: radius * 2 };
    // Each slice reaches under the next one, and the last color under the first slice, so that no gap shows between them.
    // At the center all are too thin to cover it, so there is one color under them.
    const slices = (fill: (color: string) => string) =>
      tag('rect', { ...area, fill: fill(colors[count / 2]) }) +
      wedge(startAngle - 1, 2, fill(colors.at(-1)!)) +
      colors.map((color, i) => wedge(startAngle + (i * 360) / count, (i === count - 1 ? 360 : 720) / count, fill(color))).join('');
    const viewBox = Object.values(area).join(' ');
    let content = slices((color) => color.slice(0, 7));
    if (colors.some((color) => channels(color)[3] < 1)) {
      // Where slices overlap, a see-through color would be there twice. A mask of grays has the transparency instead.
      const mask = slices((color) => `#${(color.slice(7) || 'ff').repeat(3)}`);
      content = tag('g', { mask: this.#define('mask', { ...area, maskUnits: 'userSpaceOnUse' }, mask) }, content);
    }
    return this.#define('pattern', { ...area, viewBox, patternUnits: 'userSpaceOnUse' }, content);
  }

  #shadows(shadows: Shadow[], e: Element): string {
    const steps = shadows.map(
      ({ color, x: dx = 0, y: dy = 0, blur = 0 }, i) =>
        tag('feGaussianBlur', { in: 'SourceAlpha', stdDeviation: blur / 2 }) +
        tag('feOffset', { dx, dy, result: `b${i}` }) +
        tag('feFlood', { 'flood-color': color }) +
        tag('feComposite', { in2: `b${i}`, operator: 'in', result: `s${i}` })
    );
    const order = [...shadows.map((_, i) => `s${i}`).reverse(), 'SourceGraphic'];
    const merge = tag('feMerge', {}, order.map((layer) => tag('feMergeNode', { in: layer })).join(''));
    // The filter draws the shape too, and nothing outside its area. So the area holds the shape, its stroke with the
    // longest corner, and every shadow. Where the shape's box isn't known, it is far larger than the canvas.
    const [x, y, width, height] = shapeBox(e, this.#space) ?? [-1e5, -1e5, 2e5, 2e5];
    const stroke = 'stroke' in e && e.stroke ? (e.strokeWidth ?? 1) * Math.max(1, (e.strokeMiterLimit ?? 4) / 2) : 0;
    const spread = shadows.map(({ x = 0, y = 0, blur = 0 }) => Math.max(Math.abs(x), Math.abs(y)) + blur * 2);
    const edge = stroke + Math.max(...spread) + 1;
    const area = { x: x - edge, y: y - edge, width: width + edge * 2, height: height + edge * 2 };
    return this.#define(
      'filter',
      { ...area, filterUnits: 'userSpaceOnUse', 'color-interpolation-filters': 'sRGB' },
      steps.join('') + merge
    );
  }

  /** The tag and geometry of a shape. Undefined when there is nothing to draw. */
  #geometry(
    e: Exclude<Element, LayoutElement | { type: 'Group' }>
  ): [name: string, attributes: Attributes, content?: string] | undefined {
    switch (e.type) {
      case 'Rectangle': {
        const [x, y, width, height] = shapeBox(e, this.#space)!;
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
        if (e.points.length < (e.type === 'Polygon' ? 3 : 2)) {
          return undefined;
        }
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
          'letter-spacing': e.letterSpacing,
          style: 'white-space:pre'
        };
        return ['text', attributes, escape(e.text.replace(/\r\n|\r|\n/g, ' '))];
      }
      case 'Image': {
        const [x, y, width, height] = shapeBox(e, this.#space)!;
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
    } else if (e.type === 'Canvas' && !hasLook(e)) {
      const [x, y, width, height] = shapeBox(e)!;
      if (width <= 0 || height <= 0) {
        return '';
      }
      const writer = new Writer(innerSpace({ ...e, width, height })!, `${this.#prefix}-${this.#inner++}`, this.#images);
      drawn = writer.canvas(e, { x, y, width, height, ...said(e) });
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
      const filter = 'shadows' in e && e.shadows ? this.#shadows(e.shadows, e) : undefined;
      drawn = tag(name, { ...attributes, ...paint, filter }, content);
    }
    const around: Attributes = {
      // The other elements have these on their own tags.
      ...(e.type === 'Canvas' || isLayout(e) ? {} : said(e)),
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

const words = ({ accessibility: { label, description } = {} }: Element) => [label, description].filter(Boolean).join(': ');
const inside = (e: Element) =>
  [...('children' in e ? (e.children ?? []) : []), ...('child' in e && e.child ? [e.child] : [])] as Element[];

/**
 * Whether a screen reader has something to say or to use inside an element, as far as it isn't hidden. The text in one with a
 * label doesn't count, because the label is there in its place.
 */
export function saysMore(e: Element, texts = words(e) === ''): boolean {
  const speaks = (child: Element) =>
    child.type === 'TextInput' || isWrapper(child) || words(child) !== '' ||
    (texts && (child.type === 'Text' || child.type === 'TextLine')) || saysMore(child, texts);
  return inside(e).some((child) => !child.accessibility?.hidden && speaks(child));
}

/** What a screen reader says about an element: its label, or nothing at all if it is hidden. */
export function said(e: Element): Attributes {
  if (e.accessibility?.hidden) {
    return { role: undefined, 'aria-hidden': 'true' };
  }
  // It takes a picture as one thing, and would miss what is in it.
  const isGroup = saysMore(e) || (isLayout(e) && e.type !== 'Text' && e.type !== 'Canvas');
  return words(e) ? { role: isGroup ? 'group' : 'img', 'aria-label': words(e) } : {};
}

/**
 * A canvas as SVG text, without its background, border and padding. `prefix` has to differ between canvases on one page,
 * because SVG refers to gradients and clips by page-wide ids. `images` says where each image source is found, and `style`
 * adds CSS to the whole picture.
 */
export function canvasSvg(canvas: Canvas, prefix: string, images: Record<string, string> = {}, style?: string): string {
  const e = withoutPercentages(canvas);
  const space = innerSpace(e);
  if (!space) {
    throw new Error('Only canvases with a view box or a size can be drawn as SVG so far');
  }
  const around = [
    e.opacity !== undefined && e.opacity < 1 && `opacity:${e.opacity}`,
    e.transform && `transform:${e.transform.map(cssTransform).join(' ')};transform-origin:0 0`,
    style
  ];
  const attributes = { xmlns: 'http://www.w3.org/2000/svg', role: saysMore(e) ? 'group' : 'img', ...said(e), style: around.filter(Boolean).join(';') || undefined };
  return new Writer(space, prefix, images).canvas(e, attributes);
}
