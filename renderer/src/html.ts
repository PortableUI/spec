import { aspect, canvasSvg, escape, shapeBox, tag } from './svg.ts';
import { canvasWidth, contents, isLayout, resizes, stretches } from './layout.ts';
import { withoutPercentages } from './percentages.ts';
import type { Alignment, Canvas, Container, CornerRadii, Element, LayoutElement, Paint, Text, TextLine } from './types.ts';

type Style = Record<string, string | number | undefined>;
type Parent = Container['type'];

const px = (value: number | undefined) => (value === undefined ? undefined : `${value}px`);
const css = (style: Style) =>
  Object.entries(style)
    .filter(([, value]) => value !== undefined)
    .map(([name, value]) => `${name}:${value}`)
    .join(';');
const div = (style: Style, content = '') => tag('div', { style: css(style) }, content);

const alignments: Record<Alignment, string> = {
  stretch: 'stretch', start: 'start', center: 'center', end: 'end', baseline: 'baseline'
};
const spreads = {
  start: 'start', center: 'safe center', end: 'safe end',
  spaceBetween: 'space-between', spaceAround: 'space-around', spaceEvenly: 'space-evenly'
};

function color(paint: Paint | undefined): string | undefined {
  if (typeof paint === 'object') {
    throw new Error('Only colors are supported here so far');
  }
  return paint;
}

const corners = ({ topLeft = 0, topRight = 0, bottomRight = 0, bottomLeft = 0 }: CornerRadii) =>
  [topLeft, topRight, bottomRight, bottomLeft].map(px).join(' ');

/** How an element sits in its parent. Baseline only means something in a row. */
function placement(e: Element, parent: Parent | undefined): Style {
  if (!parent) {
    return {};
  }
  const align = (value: Alignment | undefined, side: 'width' | 'height') => {
    const plain = value === 'baseline' && parent !== 'Row' ? 'start' : value;
    return (plain ?? 'stretch') === 'stretch' && !stretches(e, side) ? 'start' : plain && alignments[plain];
  };
  if (parent === 'Box' || parent === 'ZStack') {
    return {
      'grid-area': '1/1',
      'justify-self': align(e.justifySelf, 'width'),
      'align-self': align(e.alignSelf, 'height')
    };
  }
  const shrinks = parent === 'Row' && isLayout(e) && e.type !== 'Canvas' && e.width === undefined;
  return {
    flex: `${resizes(e) ? (e.grow ?? 0) : 0} ${shrinks ? 1 : 0} auto`,
    'align-self': align(e.alignSelf, parent === 'Row' ? 'height' : 'width')
  };
}

const sizes = (e: LayoutElement): Style => ({
  'box-sizing': 'border-box',
  width: px(e.width),
  height: px(e.height),
  'min-width': px(e.minWidth),
  'max-width': px(e.maxWidth),
  'min-height': px(e.minHeight),
  'max-height': px(e.maxHeight)
});

const letters = (e: Text | TextLine): Style => ({
  'font-size': px(e.fontSize ?? 16),
  'font-weight': e.fontWeight ?? 400,
  'font-family': e.fontFamily,
  'font-style': e.fontStyle,
  'letter-spacing': px(e.letterSpacing),
  'line-height': e.type === 'Text' ? (e.lineHeight ?? 1.5) : 1.5,
  color: color(e.fill) ?? '#000000'
});

function textHtml(e: Text | TextLine, around: Style): string {
  if (e.type === 'TextLine') {
    return div({ ...around, ...letters(e), 'white-space': 'nowrap' }, escape(e.text));
  }
  const clamp = e.maxLines && { display: '-webkit-box', '-webkit-box-orient': 'vertical', '-webkit-line-clamp': e.maxLines };
  const style = { 'white-space': 'pre-line', 'overflow-wrap': 'break-word', 'text-align': e.textAlign };
  const text = clamp ? div({ ...clamp, overflow: 'hidden' }, escape(e.text)) : escape(e.text);
  return div({ ...around, ...sizes(e), ...letters(e), ...style }, text);
}

/** What every container can have: padding, and a look. */
function look(e: Container): Style {
  const { padding = 0, paddingHorizontal = padding, paddingVertical = padding, borderWidth = 1 } = e;
  return {
    padding: `${px(paddingVertical)} ${px(paddingHorizontal)}`,
    background: color(e.background),
    border: e.border && `${px(borderWidth)} solid ${color(e.border)}`,
    'border-radius': e.cornerRadii ? corners(e.cornerRadii) : px(e.cornerRadius),
    'box-shadow': e.shadows?.map(({ color, x = 0, y = 0, blur = 0 }) => `${px(x)} ${px(y)} ${px(blur)} ${color}`).join(),
    overflow: e.clipToBounds ? 'hidden' : undefined
  };
}

function containerHtml(
  e: Exclude<Container, Canvas>, around: Style, prefix: string, images: Record<string, string>
): string {
  const inside: Style =
    e.type === 'Box' || e.type === 'ZStack'
      ? {
          display: 'grid',
          // If a child is too wide, this also widens the space for the others, which the spec doesn't.
          'grid-template': 'minmax(0,1fr)/1fr',
          'justify-items': e.justifyItems && alignments[e.justifyItems]
        }
      : {
          display: 'flex',
          'flex-direction': e.type === 'Row' ? 'row' : 'column',
          'flex-wrap': e.type === 'Row' && e.wrap ? 'wrap' : undefined,
          'align-content': e.type === 'Row' && e.wrap ? 'start' : undefined,
          gap: px(e.gap),
          'justify-content': e.justifyContent && spreads[e.justifyContent]
        };
  const children = contents(e).map((child, i) => {
    // The parent's setting goes on each child, because one that can't stretch is placed at the start instead.
    const placed = { ...child, alignSelf: child.alignSelf ?? e.alignItems };
    if (e.type === 'Box' || e.type === 'ZStack') {
      placed.justifySelf ??= e.justifyItems;
    }
    return childHtml(placed, e.type, `${prefix}-${i}`, images);
  });
  return div({ ...around, ...sizes(e), ...inside, ...look(e) }, children.join(''));
}

/** Fills the element it is in, whatever size that turns out to be. */
const filling: Style = { position: 'absolute', inset: 0, width: '100%', height: '100%', overflow: 'visible' };

function canvasHtml(e: Canvas, around: Style, prefix: string, images: Record<string, string>): string {
  const { viewBox, padding = 0, paddingHorizontal = padding, paddingVertical = padding } = e;
  const inside: Style = {
    position: 'absolute',
    left: px(paddingHorizontal),
    top: px(paddingVertical),
    width: `calc(100% - ${px(paddingHorizontal * 2)})`,
    height: `calc(100% - ${px(paddingVertical * 2)})`
  };
  // The canvas clips, not the picture in it, so that what is over the padding still shows.
  const picture = canvasSvg({ ...e, clipToBounds: false }, prefix, images, css(inside));
  // The first part gives the canvas its natural width, and the second the height that goes with its width.
  const space = viewBox
    ? div({ width: px(viewBox.width), height: 0 }) +
      (e.height === undefined ? div({ 'aspect-ratio': `${viewBox.width}/${viewBox.height}` }) : '')
    : '';
  // One side of a view box sets the other.
  const width = viewBox && e.height !== undefined ? canvasWidth(e) : e.width;
  // As an element without text, it sits on the baseline with its bottom edge.
  const noBaseline = { contain: 'layout' };
  return div({ ...around, ...sizes({ ...e, width }), ...noBaseline, ...look(e) }, space + picture);
}

function childHtml(e: Element, parent: Parent | undefined, prefix: string, images: Record<string, string>): string {
  // The browser draws elements with a position over those without. With one on each, later ones are on top.
  const around: Style = { ...placement(e, parent), position: 'relative', opacity: e.opacity };
  switch (e.type) {
    case 'Text':
    case 'TextLine':
      return textHtml(e, around);
    case 'Row':
    case 'Column':
    case 'Box':
    case 'ZStack':
      return containerHtml(e, around, prefix, images);
    case 'Canvas':
      return canvasHtml(e, around, prefix, images);
    case 'Image': {
      const href = images[e.source] ?? e.source;
      const picture = { width: '100%', height: '100%', href, preserveAspectRatio: aspect[e.fit ?? 'contain'] };
      const svg = tag('svg', { style: css(filling) }, tag('image', picture));
      return div({ ...around, width: px(e.width), height: px(e.height) }, svg);
    }
    default: {
      const box = shapeBox(e);
      if (!box) {
        throw new Error(`A ${e.type} can't be placed in a layout here yet`);
      }
      const [x, y, width, height] = box;
      const picture = canvasSvg({ type: 'Canvas', viewBox: { x, y, width, height }, children: [e] }, prefix, images);
      return div({ ...around, width: px(width), height: px(height), 'line-height': 0 }, picture);
    }
  }
}

/** An element as HTML that the browser lays out. In place of a parent, it fills the width it is given. */
export const elementHtml = (e: Element, prefix: string, images: Record<string, string> = {}): string =>
  childHtml(withoutPercentages(e), undefined, prefix, images);

/** A layout inside a canvas. Without a width of its own, it is as wide as its content. */
export function layoutHtml(e: LayoutElement, prefix: string, images: Record<string, string>): string {
  const { opacity, ...rest } = e;
  const style = css({ width: e.width === undefined ? 'max-content' : undefined });
  return tag('div', { style }, childHtml(rest, undefined, prefix, images));
}
