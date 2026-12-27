import { aspect, canvasSvg, escape, shapeBox, tag } from './svg.ts';
import { arrange, gaps, isFlexible } from './grid.ts';
import { canvasWidth, contents, isLayout, resizes, stretches } from './layout.ts';
import { innerSpace, withoutPercentages } from './percentages.ts';
import type {
  Alignment, Wrapper, Box, Canvas, Column, Container, CornerRadii, DragArea, Element, FocusGroup, Grid, GridLength,
  LayoutElement, Paint, Popup, PressArea, Row, ScrollView, Text, TextInput, TextLine, Timing, Transform, ZStack
} from './types.ts';

type Style = Record<string, string | number | undefined>;
type Parent = Container['type'];

const px = (value: number | undefined) => (value === undefined ? undefined : `${value}px`);
const css = (style: Style) =>
  Object.entries(style)
    .filter(([, value]) => value !== undefined)
    .map(([name, value]) => `${name}:${value}`)
    .join(';');
const div = (style: Style, content = '', said: Record<string, string | undefined> = {}) =>
  tag('div', { ...said, style: css(style) }, content);

/** What a screen reader says about an element: its label as a `role`, or nothing at all if it is hidden. */
function said({ accessibility: { label, description, hidden } = {} }: Element, role: 'group' | 'img'): Record<string, string | undefined> {
  const words = [label, description].filter(Boolean).join(': ');
  return hidden ? { 'aria-hidden': 'true' } : words ? { role, 'aria-label': words } : {};
}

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

/** How an element sits in its parent. Baseline only means something in a row, or in a row of a grid. */
function placement(e: Element, parent: Parent | undefined): Style {
  if (!parent) {
    return {};
  }
  const align = (value: Alignment | undefined, side: 'width' | 'height') => {
    const plain = value === 'baseline' && (side === 'width' || (parent !== 'Row' && parent !== 'Grid')) ? 'start' : value;
    return (plain ?? 'stretch') === 'stretch' && !stretches(e, side) ? 'start' : plain && alignments[plain];
  };
  if (parent === 'Box' || parent === 'ZStack' || parent === 'Grid') {
    return {
      'grid-area': parent === 'Grid' ? undefined : '1/1',
      'justify-self': align(e.justifySelf, 'width'),
      'align-self': align(e.alignSelf, 'height')
    };
  }
  // What scrolls can be shorter than its child.
  const scrolls = parent === 'Column' && e.type === 'ScrollView';
  const shrinks = scrolls || parent === 'Row' && isLayout(e) && e.type !== 'Canvas' && e.width === undefined;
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
    return div({ ...around, ...letters(e), 'white-space': 'pre' }, escape(e.text.replaceAll('\n', ' ')), said(e, 'img'));
  }
  const clamp = e.maxLines && { display: '-webkit-box', '-webkit-box-orient': 'vertical', '-webkit-line-clamp': e.maxLines };
  const style = { 'white-space': 'pre-wrap', 'overflow-wrap': 'break-word', 'text-align': e.textAlign };
  const text = clamp ? div({ ...clamp, overflow: 'hidden' }, escape(e.text)) : escape(e.text);
  return div({ ...around, ...sizes(e), ...letters(e), ...style }, text, said(e, 'img'));
}

/** What every container can have: padding, and a look. */
function look(e: Container): Style {
  const { padding = 0, paddingHorizontal = padding, paddingVertical = padding, borderWidth = 1 } = e;
  return {
    padding: `${px(paddingVertical)} ${px(paddingHorizontal)}`,
    background: color(e.background),
    border: e.border && `${px(borderWidth)} solid ${color(e.border)}`,
    'border-radius': e.cornerRadii ? corners(e.cornerRadii) : px(e.cornerRadius),
    'box-shadow': !e.background && !e.border ? undefined : e.shadows?.map(({ color, x = 0, y = 0, blur = 0 }) => `${px(x)} ${px(y)} ${px(blur)} ${color}`).join(),
    overflow: e.clipToBounds ? 'hidden' : undefined
  };
}

const trackSize = (size: GridLength, content: string) =>
  typeof size === 'number' ? px(size) : size === 'auto' ? content : size.endsWith('%') ? size : `minmax(0,${size})`;

function gridHtml(e: Grid, around: Style, prefix: string, images: Record<string, string>): string {
  const { columnGap, rowGap } = gaps(e);
  const flexible = isFlexible(e);
  // Where the space decides how many columns there are, the browser places the children. Only their spans count here.
  const { cells, columns, rows } = arrange(e, Math.max(1, ...(e.children ?? []).map((child) => child.columnSpan ?? 1)));
  const inside: Style = {
    display: 'grid',
    'grid-template-columns': flexible
      ? `repeat(auto-fill,minmax(${px(e.minColumnWidth)},1fr))`
      : columns.map((size) => trackSize(size, 'auto')).join(' '),
    'grid-template-rows': flexible ? undefined : rows.map(({ height }) => trackSize(height, 'max-content')).join(' '),
    'grid-auto-rows': flexible ? 'max-content' : undefined,
    gap: `${px(rowGap)} ${px(columnGap)}`,
    'place-content': 'start'
  };
  // Every row's background comes first, so that a child that covers several rows is on top of them all. With a position of
  // its own, it takes up no space.
  const backgrounds = rows.map(({ row }, i) => {
    const place = { position: 'absolute', inset: 0, 'grid-area': `${i + 1}/1/${i + 2}/-1` };
    return row?.background ? div({ ...place, background: color(row.background), opacity: row.opacity }) : '';
  });
  const children = cells.map(({ child, parent, path, row, column, rowSpan, columnSpan }) => {
    const placed = {
      ...child,
      alignSelf: child.alignSelf ?? parent?.alignItems ?? e.alignItems,
      justifySelf: child.justifySelf ?? e.justifyItems,
      opacity: parent?.opacity === undefined ? child.opacity : parent.opacity * (child.opacity ?? 1)
    };
    const [inRow, inColumn] = [[row, rowSpan], [column, columnSpan]].map(
      ([at, span]) => `${flexible ? '' : `${at + 1}/`}span ${span}`
    );
    return childHtml(placed, 'Grid', `${prefix}-${path.join('-')}`, images, { 'grid-row': inRow, 'grid-column': inColumn });
  });
  return div({ ...around, ...sizes(e), ...inside, ...look(e) }, [...backgrounds, ...children].join(''), said(e, 'group'));
}

function containerHtml(
  e: Row | Column | Box | ZStack, around: Style, prefix: string, images: Record<string, string>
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
  const children = (contents(e) as Element[]).map((child, i) => {
    // The parent's setting goes on each child, because one that can't stretch is placed at the start instead.
    const placed = { ...child, alignSelf: child.alignSelf ?? e.alignItems };
    if (e.type === 'Box' || e.type === 'ZStack') {
      placed.justifySelf ??= e.justifyItems;
    }
    return childHtml(placed, e.type, `${prefix}-${i}`, images);
  });
  return div({ ...around, ...sizes(e), ...inside, ...look(e) }, children.join(''), said(e, 'group'));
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
  const { opacity, transform, ...rest } = e;
  const isEmpty = !innerSpace(e) && !e.children?.length;
  const picture = isEmpty ? '' : canvasSvg({ ...rest, clipToBounds: false }, prefix, images, css(inside));
  // The first part gives the canvas its natural width, and the second the height that goes with its width.
  const space = viewBox
    ? div({ width: px(viewBox.width), height: 0 }) +
      (e.height === undefined ? div({ 'aspect-ratio': `${viewBox.width}/${viewBox.height}` }) : '')
    : '';
  // One side of a view box sets the other.
  const width = viewBox && e.height !== undefined ? canvasWidth(e) : e.width;
  // As an element without text, it sits on the baseline with its bottom edge.
  const noBaseline = { contain: 'layout' };
  return div({ ...around, ...sizes({ ...e, width }), ...noBaseline, ...look(e) }, space + picture, isEmpty ? said(e, 'img') : {});
}

/** What a browser gives its own controls, taken off again. */
const plain: Style = { margin: 0, padding: 0, border: 0, background: 'none', font: 'inherit', color: 'inherit', outline: 'none' };

/** How an element with one child holds it. */
const holding: Style = { display: 'grid', 'grid-template': 'minmax(0,1fr)/1fr' };
const held = (e: Wrapper, prefix: string, images: Record<string, string>) => childHtml(e.child, 'Box', `${prefix}-0`, images);

/** `data-node` says which element it is, for code that handles its events. */
function pressAreaHtml(e: PressArea, around: Style, prefix: string, images: Record<string, string>): string {
  const inside: Style = {
    ...plain, ...holding, 'text-align': 'start',
    cursor: e.enabled === false ? 'default' : 'pointer', 'touch-action': 'manipulation', 'user-select': 'none',
    '-webkit-tap-highlight-color': 'transparent'
  };
  const attributes = {
    type: 'button',
    'data-node': prefix,
    role: e.role === 'button' ? undefined : e.role?.toLowerCase(),
    'aria-label': e.accessibility?.label ?? e.label,
    [e.role === 'option' ? 'aria-selected' : 'aria-checked']:
      e.role === 'button' || e.checked === undefined ? undefined : String(e.checked),
    'aria-expanded': e.expanded === undefined ? undefined : String(e.expanded),
    disabled: e.enabled === false ? '' : undefined,
    style: css({ ...inside, ...around, ...sizes(e) })
  };
  return tag('button', attributes, held(e, prefix, images));
}

function focusGroupHtml(e: FocusGroup, around: Style, prefix: string, images: Record<string, string>): string {
  const attributes = {
    'data-node': prefix,
    'data-group': '',
    role: (e.role ?? 'toolbar').toLowerCase(),
    'aria-label': e.accessibility?.label ?? e.label,
    style: css({ ...holding, ...around, ...sizes(e) })
  };
  return tag('div', attributes, held(e, prefix, images));
}

function dragAreaHtml(e: DragArea, around: Style, prefix: string, images: Record<string, string>): string {
  const { range, axis = 'both', enabled = true } = e;
  const attributes = {
    'data-node': prefix,
    'data-drag': '',
    role: range ? 'slider' : 'group',
    'aria-label': e.accessibility?.label ?? e.label,
    'aria-valuenow': range?.value,
    'aria-valuemin': range?.minimum,
    'aria-valuemax': range?.maximum,
    'aria-valuetext': range?.text,
    'aria-disabled': enabled ? undefined : 'true',
    tabindex: enabled ? 0 : undefined,
    style: css({
      ...holding, outline: 'none', cursor: enabled ? 'pointer' : 'default', 'user-select': 'none',
      '-webkit-tap-highlight-color': 'transparent', 'touch-action': { horizontal: 'pan-y', vertical: 'pan-x', both: 'none' }[axis],
      ...around, ...sizes(e)
    })
  };
  return tag('div', attributes, held(e, prefix, images));
}

/** It is over everything only when a script shows it, which also places it: see `components/web/popups.ts`. */
function popupHtml(e: Popup, around: Style, prefix: string, images: Record<string, string>): string {
  const attributes = {
    'data-node': prefix,
    'data-popup': '',
    popover: e.modal ? undefined : 'manual',
    role: e.modal ? undefined : 'group',
    'aria-label': e.accessibility?.label ?? e.label,
    tabindex: -1,
    style: css({
      ...plain, ...holding, opacity: around.opacity, position: 'fixed', overflow: 'visible', ...sizes(e),
      ...(e.placement === 'window' ? { inset: 0, margin: 'auto', height: px(e.height) ?? 'fit-content' } : { inset: 'auto' }),
      'max-width': `min(${px(e.maxWidth) ?? '100vw'},100vw - 16px)`,
      'max-height': `min(${px(e.maxHeight) ?? '100vh'},100vh - 16px)`,
      '--backdrop': color(e.backdrop) ?? 'transparent'
    })
  };
  return tag(e.modal ? 'dialog' : 'div', attributes, held(e, prefix, images));
}

function scrollViewHtml(e: ScrollView, around: Style, prefix: string, images: Record<string, string>): string {
  const inside: Style = { display: 'grid', 'grid-template': 'auto/minmax(0,1fr)', 'overflow-y': 'auto', 'overscroll-behavior': 'contain' };
  const style = css({ ...inside, ...around, ...sizes(e), 'min-height': px(e.minHeight ?? 0) });
  return tag('div', { 'data-scroll': '', ...said(e, 'group'), style }, held(e, prefix, images));
}

function textInputHtml(e: TextInput, around: Style, prefix: string): string {
  const { paddingHorizontal = 0, paddingVertical = 0, kind } = e;
  // Only a browser's one-line input hides what is typed.
  const multiline = e.multiline && kind !== 'password';
  // A browser's own number input gives no text while it isn't a number yet, such as "-", and has no longest length.
  const digits = kind === 'number' ? 'numeric' : kind === 'decimal' ? 'decimal' : undefined;
  const attributes = {
    'data-node': prefix,
    type: multiline ? undefined : digits ? 'text' : kind,
    inputmode: digits ?? (multiline ? kind : undefined),
    maxlength: e.maxLength,
    value: multiline ? undefined : e.value,
    placeholder: e.placeholder,
    'aria-label': e.accessibility?.label ?? e.label,
    'aria-invalid': e.invalid ? 'true' : undefined,
    disabled: e.enabled === false ? '' : undefined,
    readonly: e.readOnly ? '' : undefined,
    style: css({
      ...plain, ...around, ...sizes(e),
      'min-width': px(e.minWidth ?? 0),
      padding: `${px(paddingVertical)} ${px(paddingHorizontal)}`,
      'font-size': px(e.fontSize ?? 16),
      'font-weight': e.fontWeight ?? 400,
      'font-family': e.fontFamily,
      'line-height': e.lineHeight ?? 1.5,
      color: color(e.fill) ?? '#000000',
      // A style can't reach the placeholder, so the page needs `::placeholder { color: var(--placeholder); opacity: 1 }`.
      '--placeholder': color(e.placeholderFill) ?? '#737373',
      ...(multiline ? { resize: 'none', 'field-sizing': 'content', 'min-height': px(e.minHeight ?? 72) } : {})
    })
  };
  return multiline ? tag('textarea', attributes, escape(e.value)) : tag('input', attributes).replace('</input>', '');
}

export function cssTransform(t: Transform): string {
  switch (t.type) {
    case 'translate':
      return `translate(${px(t.x ?? 0)},${px(t.y ?? 0)})`;
    case 'matrix':
      return `matrix(${[t.a, t.b, t.c, t.d, t.e, t.f].join()})`;
    default: {
      const { cx = 0, cy = 0 } = t;
      const change = t.type === 'rotate' ? `rotate(${t.degrees}deg)` : `scale(${t.x ?? 1},${t.y ?? t.x ?? 1})`;
      return `translate(${px(cx)},${px(cy)}) ${change} translate(${px(-cx)},${px(-cy)})`;
    }
  }
}

/** How a browser goes from one value of these to the next. It has no springs here, so a spring becomes a curve. */
function fades(names: string[], timing: Timing = { type: 'tween' }, delay = 0): string | undefined {
  if (timing.type === 'none') {
    return undefined;
  }
  const { x1, y1, x2, y2 } = (timing.type === 'tween' && timing.easing) || { x1: 0.2, y1: 0, x2: 0, y2: 1 };
  const how = `${timing.duration ?? (timing.type === 'tween' ? 200 : 400)}ms cubic-bezier(${x1},${y1},${x2},${y2}) ${delay}ms`;
  return names.map((name) => `${name} ${how}`).join();
}

function childHtml(
  e: Element, parent: Parent | undefined, prefix: string, images: Record<string, string>, cell: Style = {}
): string {
  // The browser draws elements with a position over those without. With one on each, later ones are on top.
  const around: Style = {
    ...placement(e, parent), ...cell, position: 'relative', opacity: e.opacity,
    transform: e.transform?.map(cssTransform).join(' '), 'transform-origin': e.transform && '0 0'
  };
  if (e.transition && e.type !== 'Popup') {
    const { appearance, movement = { type: 'spring' }, delay } = e.transition;
    const looks = ['opacity', 'background-color', 'border-color', 'color', 'box-shadow'];
    around.transition = [fades(looks, appearance, delay), fades(['transform'], movement, delay)].filter(Boolean).join();
    const { transition, ...still } = e;
    return drawnHtml(still as Element, around, prefix, images).replace(/^<\w+/, `$& data-moves="${prefix}"`);
  }
  return drawnHtml(e, around, prefix, images);
}

function drawnHtml(e: Element, around: Style, prefix: string, images: Record<string, string>): string {
  switch (e.type) {
    case 'Text':
    case 'TextLine':
      return textHtml(e, around);
    case 'Row':
    case 'Column':
    case 'Box':
    case 'ZStack':
      return containerHtml(e, around, prefix, images);
    case 'Grid':
      return gridHtml(e, around, prefix, images);
    case 'PressArea':
      return pressAreaHtml(e, around, prefix, images);
    case 'FocusGroup':
      return focusGroupHtml(e, around, prefix, images);
    case 'DragArea':
      return dragAreaHtml(e, around, prefix, images);
    case 'Popup':
      return popupHtml(e, around, prefix, images);
    case 'ScrollView':
      return scrollViewHtml(e, around, prefix, images);
    case 'TextInput':
      return textInputHtml(e, around, prefix);
    case 'Canvas':
      return canvasHtml(e, around, prefix, images);
    case 'Image': {
      const href = images[e.source] ?? e.source;
      const picture = { width: '100%', height: '100%', href, preserveAspectRatio: aspect[e.fit ?? 'contain'] };
      const words = said(e, 'img');
      const svg = tag('svg', { ...(words.role ? words : { 'aria-hidden': 'true' }), style: css(filling) }, tag('image', picture));
      return div({ ...around, width: px(e.width), height: px(e.height) }, svg);
    }
    default: {
      const box = shapeBox(e);
      if (!box) {
        throw new Error(`A ${e.type} can't be placed in a layout here yet`);
      }
      const [x, y, width, height] = box;
      // The element around the picture has these. They count from where the shape's own numbers do, not from its box.
      const { opacity, transform, accessibility, ...rest } = e;
      const { label, description, hidden } = accessibility ?? {};
      const picture = canvasSvg(
        {
          type: 'Canvas', viewBox: { x, y, width, height }, children: [rest as Element],
          accessibility: hidden || !(label || description) ? { hidden: true } : accessibility
        },
        prefix, images
      );
      around['transform-origin'] &&= `${px(-x)} ${px(-y)}`;
      return div({ ...around, width: px(width), height: px(height), 'line-height': 0 }, picture);
    }
  }
}

/** An element as HTML that the browser lays out. In place of a parent, it fills the width it is given. */
export const elementHtml = (e: Element, prefix: string, images: Record<string, string> = {}): string =>
  childHtml(withoutPercentages(e), undefined, prefix, images);

/** A layout inside a canvas. Without a width of its own, it is as wide as its content. */
export function layoutHtml(e: LayoutElement, prefix: string, images: Record<string, string>): string {
  // The canvas draws these around it.
  const { opacity, transform, ...rest } = e;
  const style = css({ width: e.width === undefined ? 'max-content' : undefined });
  return tag('div', { style }, childHtml(rest, undefined, prefix, images));
}
