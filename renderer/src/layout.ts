import { arrange, fitting, gaps, isFlexible, isRow, Tracks, type Cells, type Need } from './grid.ts';
import { withoutPercentages } from './percentages.ts';
import { shapeBox } from './svg.ts';
import type {
  Alignment, Wrapper, Box, Canvas, Column, Container, Element, Grid, GridRow, JustifyContent, LayoutElement, Row, Text, TextLine,
  ZStack
} from './types.ts';

/** The rules on the site's page "How sizes are worked out", step by step. The numbers in brackets are its steps. */

export interface Place {
  x: number;
  y: number;
  width: number;
  height: number;
}

/** What only an engine knows: how big some text is, in lines no wider than `width`. */
export interface MeasuredText {
  width: number;
  height: number;
  longestWord: number;
  /** From the top to the baseline of the first line. */
  baseline: number;
}
/** How big a text is in lines of some width. One that is up to 0.000001 too long still fits, because sums are rounded. */
export type Measure = (text: Text | TextLine, width: number) => MeasuredText;

type Side = 'width' | 'height';
const containers = ['Row', 'Column', 'Box', 'ZStack', 'Grid', 'Canvas'];
const isContainer = (e: Element | GridRow): e is Container => containers.includes(e.type);
/** A box places its child as a `ZStack` places each of its children. */
const isLayered = (e: Element | GridRow): e is Box | ZStack => e.type === 'Box' || e.type === 'ZStack';
export const isWrapper = (e: { type: string }): e is Wrapper =>
  ['PressArea', 'FocusGroup', 'DragArea', 'Popup', 'ScrollView'].includes(e.type);
/** What a container arranges. A canvas has nothing to arrange, because its children have places of their own. */
export function contents(e: Container | GridRow | Wrapper): (Element | GridRow)[] {
  if (e.type === 'Canvas') {
    return [];
  }
  return e.type === 'Box' || isWrapper(e) ? (e.child ? [e.child] : []) : (e.children ?? []);
}
export const isLayout = (e: Element | GridRow): e is LayoutElement =>
  isContainer(e) || isWrapper(e) || e.type === 'Text' || e.type === 'TextInput';

/** Whether an element can take a size that its parent gives it. A shape, a group and a `TextLine` keep their own. */
export const resizes = (e: Element | GridRow): boolean => isLayout(e) || e.type === 'Image';

/** Whether an element without this size takes the one its parent offers. */
export function stretches(e: Element | GridRow, side: Side): boolean {
  if (e.type === 'Canvas' && e.viewBox && (e.width ?? e.height) !== undefined) {
    return false; // The view box keeps its proportions.
  }
  return resizes(e) && (e as LayoutElement)[side] === undefined;
}

/** What the border and padding of a container take up on each side. */
export function edges(e: Container): { across: number; down: number } {
  const border = e.border ? (e.borderWidth ?? 1) : 0;
  return {
    across: border + (e.paddingHorizontal ?? e.padding ?? 0),
    down: border + (e.paddingVertical ?? e.padding ?? 0)
  };
}

/** A size within the limits of its element. The lower limit wins if they disagree, and the padding and border always fit. */
export function limited(e: LayoutElement, side: Side, value: number): number {
  const [low = 0, high = Infinity] = side === 'width' ? [e.minWidth, e.maxWidth] : [e.minHeight, e.maxHeight];
  const edge = isContainer(e) ? edges(e)[side === 'width' ? 'across' : 'down'] : 0;
  return Math.max(edge * 2, low, Math.min(high, value));
}

/** The width of a canvas with room to spare, and the height it needs at some width. */
export function canvasWidth(e: Canvas): number {
  const { across, down } = edges(e);
  const { width, height } = e.viewBox ?? { width: 0, height: 1 };
  if (e.width !== undefined || e.height === undefined) {
    return e.width ?? across * 2 + width;
  }
  return across * 2 + ((limited(e, 'height', e.height) - down * 2) * width) / height;
}
export function canvasHeight(e: Canvas, width: number): number {
  const { across, down } = edges(e);
  const { width: units, height } = e.viewBox ?? { width: 1, height: 0 };
  return e.height ?? down * 2 + (Math.max(0, width - across * 2) * height) / units;
}

/** The box around a shape. */
function ownBox(e: Element): [x: number, y: number, width: number, height: number] {
  const box = shapeBox(e);
  if (!box || isWrapper(e) || e.type === 'TextInput') {
    throw new Error(`The size of a ${e.type} can't be worked out here`);
  }
  return box;
}

const sum = (values: number[]) => values.reduce((total, value) => total + value, 0);
const most = (values: number[]) => Math.max(0, ...values);

/** One element, with what is known about it so far. */
class Node {
  readonly e: Element | GridRow;
  readonly children: Node[];
  /** The edges and what the border and padding take up, across and down. */
  readonly across: number = 0;
  readonly down: number = 0;
  /** The width with room to spare, and the narrowest one that its content fits in. */
  readonly natural: number;
  readonly least: number;
  readonly #measure: Measure;
  x = 0;
  y = 0;
  width = 0;
  height = 0;
  /** In a grid, the cells of its children at its width, and how wide the columns are. */
  #grid?: Placed;
  /** The height it needs at its width, once that is worked out, and whether its children have their places. */
  #needed?: number;
  #isPlaced = false;

  /** [1] Natural widths, from the innermost elements out. */
  constructor(e: Element | GridRow, measure: Measure) {
    this.e = e;
    this.#measure = measure;
    this.children = isContainer(e) || isRow(e) ? contents(e).map((child) => new Node(child, measure)) : [];
    if (isContainer(e)) {
      ({ across: this.across, down: this.down } = edges(e));
    }
    const [natural, least] = this.#widths();
    this.natural = this.limited('width', natural);
    this.least = this.limited('width', least);
  }

  /** A size within its own limits, if it has any. */
  limited(side: Side, value: number): number {
    return isLayout(this.e) ? limited(this.e, side, value) : value;
  }

  #widths(): [natural: number, least: number] {
    const { e, children } = this;
    if (e.type === 'Canvas') {
      return [canvasWidth(e), canvasWidth(e)];
    }
    if ((isLayout(e) || e.type === 'Image') && e.width !== undefined) {
      return [e.width, e.width];
    }
    if (e.type === 'Text' || e.type === 'TextLine') {
      const { width, longestWord } = this.#measure(e, Infinity);
      return e.type === 'Text' ? [width, longestWord] : [width, width];
    }
    if (e.type === 'Grid') {
      const { tracks } = this.#placed(e);
      const { total, least } = tracks;
      return [total + this.across * 2, least + this.across * 2];
    }
    if (isRow(e)) {
      return [0, 0]; // Its grid decides.
    }
    if (!isContainer(e)) {
      const [, , width] = ownBox(e);
      return [width, width];
    }
    const [naturals, leasts] = [children.map(({ natural }) => natural), children.map(({ least }) => least)];
    const gaps = e.type === 'Row' ? (e.gap ?? 0) * Math.max(0, children.length - 1) : 0;
    const along = e.type === 'Row' ? sum : most;
    const alongLeast = e.type === 'Row' && !e.wrap ? sum : most;
    const leastGaps = e.type === 'Row' && !e.wrap ? gaps : 0;
    return [along(naturals) + gaps + this.across * 2, alongLeast(leasts) + leastGaps + this.across * 2];
  }

  /** The narrowest that a row makes it, or a column of a grid. */
  get floor(): number {
    return isLayout(this.e) && stretches(this.e, 'width')
      ? Math.max(this.e.minWidth ?? this.least, this.across * 2)
      : this.natural;
  }

  /** [2] Widths, from the outermost element in. */
  setWidth(width: number): void {
    this.width = width;
    this.#needed = undefined;
    this.#isPlaced = false;
    const { e, children } = this;
    const inner = width - this.across * 2;
    if (e.type === 'Row') {
      for (const line of this.#lines(e)) {
        spread(line, inner - (e.gap ?? 0) * (line.length - 1));
      }
    } else if (e.type === 'Grid') {
      this.#grid = this.#placed(e, inner);
      const { cells, tracks, columns } = this.#grid;
      const widths = (this.#grid.widths = tracks.within(inner));
      const { columnGap } = gaps(e);
      for (const { node, column, columnSpan } of cells) {
        node.#setWidthIn(covering(widths, columnGap, column, columnSpan), node.e.justifySelf ?? e.justifyItems);
      }
      for (const child of children.filter(({ e }) => isRow(e))) {
        child.width = covering(widths, columnGap, 0, columns.length);
      }
    } else if (isContainer(e) && e.type !== 'Canvas') {
      for (const child of children) {
        child.#setWidthIn(inner, isLayered(e) ? (child.e.justifySelf ?? e.justifyItems) : (child.e.alignSelf ?? e.alignItems));
      }
    }
  }

  /** Sets the width within a space that holds nothing else. */
  #setWidthIn(space: number, alignment: Alignment = 'stretch'): void {
    this.setWidth(
      alignment === 'stretch' && stretches(this.e, 'width')
        ? this.limited('width', space)
        : Math.min(this.natural, Math.max(this.least, space))
    );
  }

  /** A grid's children in their cells, and what the columns need, in a space if that is known. */
  #placed(e: Grid, space?: number): Placed {
    const arranged = arrange(e, isFlexible(e) && space !== undefined ? fitting(e, space) : 1);
    const cells = arranged.cells.map((cell) => {
      const [i, j] = cell.path;
      return { ...cell, node: j === undefined ? this.children[i] : this.children[i].children[j] };
    });
    const needs = cells.map(({ node, column, columnSpan }) => ({
      at: column, span: columnSpan, natural: node.natural, least: node.floor
    }));
    const tracks = new Tracks(arranged.columns, gaps(e).columnGap, needs, space, isFlexible(e) ? e.minColumnWidth : 0);
    return { ...arranged, cells, tracks, widths: [] };
  }

  /** The heights of a grid's rows, with what their children need, in a space if that is known. */
  #rowTracks(e: Grid, space?: number): Tracks {
    const { cells, rows } = this.#grid!;
    const lines = this.#baselines(e);
    const needs: Need[] = cells.map((cell) => {
      const height = cell.node.naturalHeight();
      const needed = hangs(cell, e) ? lines[cell.row] - cell.node.#settledBaseline() + height : height;
      return { at: cell.row, span: cell.rowSpan, natural: needed, least: needed };
    });
    return new Tracks(rows.map(({ height }) => height), gaps(e).rowGap, needs, space);
  }

  /** How far below the top of each of a grid's rows its baseline is. */
  #baselines(e: Grid): number[] {
    const { cells, rows } = this.#grid!;
    const lines = rows.map(() => 0);
    for (const { node, row } of cells.filter((cell) => hangs(cell, e))) {
      lines[row] = Math.max(lines[row], node.#settledBaseline());
    }
    return lines;
  }

  /** The children of a row, line by line. */
  #lines({ wrap, gap = 0 }: Row): Node[][] {
    const inner = this.width - this.across * 2;
    const lines: Node[][] = [[]];
    let used = 0;
    for (const child of this.children) {
      if (wrap && lines.at(-1)!.length > 0 && used + child.natural > inner + 1e-6) {
        lines.push([]);
        used = 0;
      }
      lines.at(-1)!.push(child);
      used += child.natural + gap;
    }
    return lines;
  }

  /** [3] The height an element needs at the width it now has. */
  naturalHeight(): number {
    if (isRow(this.e)) {
      return this.height; // Its grid decides.
    }
    return (this.#needed ??= this.limited('height', this.#neededHeight()));
  }

  #neededHeight(): number {
    const { e, children } = this;
    if (e.type === 'Canvas') {
      return canvasHeight(e, this.width);
    }
    if ((isLayout(e) || e.type === 'Image') && e.height !== undefined) {
      return e.height;
    }
    if (e.type === 'Text' || e.type === 'TextLine') {
      return this.#measure(e, this.width).height;
    }
    if (e.type === 'Row') {
      const lines = this.#lines(e);
      return sum(lines.map((line) => lineHeight(line, e.alignItems))) + (e.gap ?? 0) * (lines.length - 1) + this.down * 2;
    }
    if (e.type === 'Grid') {
      return this.#rowTracks(e).total + this.down * 2;
    }
    if (isContainer(e)) {
      const heights = children.map((child) => child.naturalHeight());
      const gaps = e.type === 'Column' ? (e.gap ?? 0) * Math.max(0, children.length - 1) : 0;
      return (e.type === 'Column' ? sum(heights) + gaps : most(heights)) + this.down * 2;
    }
    return ownBox(e as Element)[3];
  }

  /** [4] Heights, and then places, from the outermost element in. */
  setHeight(height: number): void {
    if (this.#isPlaced && height === this.height) {
      return;
    }
    this.#isPlaced = true;
    this.height = height;
    const { e, children } = this;
    const inner = height - this.down * 2;
    if (e.type === 'Row') {
      let y = this.down;
      for (const line of this.#lines(e)) {
        const tall = e.wrap ? lineHeight(line, e.alignItems) : inner;
        const top = most(line.filter(({ e: child }) => onBaseline(child, e.alignItems)).map((child) => child.#settledBaseline()));
        for (const child of line) {
          const used = child.#align('height', child.e.alignSelf ?? e.alignItems, tall);
          child.y = y + (onBaseline(child.e, e.alignItems) ? top - child.baseline() : used);
        }
        place(line, 'width', this.across, this.width - this.across * 2, e);
        y += tall + (e.gap ?? 0);
      }
    } else if (e.type === 'Column') {
      const free = inner - sum(children.map((child) => child.naturalHeight())) - (e.gap ?? 0) * (children.length - 1);
      const heights = grown(children, children.map((child) => child.naturalHeight()), 'height', free);
      children.forEach((child, i) => {
        child.setHeight(heights[i]);
        child.x = this.across + child.#across(child.e.alignSelf ?? e.alignItems, this.width - this.across * 2);
      });
      place(children, 'height', this.down, inner, e);
    } else if (e.type === 'Grid') {
      this.#setRows(e, inner);
    } else if (isLayered(e)) {
      for (const child of children) {
        child.x = this.across + child.#across(child.e.justifySelf ?? e.justifyItems, this.width - this.across * 2);
        child.y = this.down + child.#align('height', child.e.alignSelf ?? e.alignItems, inner);
      }
    }
  }

  /** Places a grid's children in their cells, at the heights its rows get in a space. */
  #setRows(e: Grid, space: number): void {
    const { cells, widths, rows } = this.#grid!;
    const { columnGap, rowGap } = gaps(e);
    const heights = this.#rowTracks(e, space).within(space);
    const lines = this.#baselines(e);
    const left = (column: number) => covering(widths, columnGap, 0, column) + (column > 0 ? columnGap : 0);
    const top = (row: number) => covering(heights, rowGap, 0, row) + (row > 0 ? rowGap : 0);
    for (const child of this.children.filter(({ e }) => isRow(e))) {
      const at = rows.findIndex(({ row }) => row === child.e);
      child.height = heights[at];
      [child.x, child.y] = [this.across, this.down + top(at)];
    }
    for (const cell of cells) {
      const { node, row, column, rowSpan, columnSpan, parent } = cell;
      const used = node.#align('height', alignmentIn(cell, e), covering(heights, rowGap, row, rowSpan));
      const y = hangs(cell, e) ? lines[row] - node.#settledBaseline() : used;
      const x = node.#across(node.e.justifySelf ?? e.justifyItems, covering(widths, columnGap, column, columnSpan));
      // The place of a child counts from its parent, which is the row if it is in one.
      node.x = x + left(column) + (parent ? 0 : this.across);
      node.y = y + (parent ? 0 : this.down + top(row));
    }
  }

  /** Sets the height within a space, and returns how far down it starts. */
  #align(side: 'height', alignment: Alignment = 'stretch', space: number): number {
    const natural = this.naturalHeight();
    const stretched = alignment === 'stretch' && stretches(this.e, side);
    this.setHeight(stretched ? this.limited(side, space) : natural);
    return offset(alignment, space - this.height);
  }

  #across(alignment: Alignment = 'stretch', space: number): number {
    return offset(alignment, space - this.width);
  }

  #settledBaseline(): number {
    this.setHeight(this.naturalHeight());
    return this.baseline();
  }

  /** From the top to the first line of a text, to that of a container's first child, or else to the bottom edge. */
  baseline(): number {
    if (this.e.type === 'Text' || this.e.type === 'TextLine') {
      return this.#measure(this.e, this.width).baseline;
    }
    const [first] = this.children;
    if (this.#grid) {
      const cell = this.#grid.cells.at(0);
      const row = cell?.parent && this.children[cell.path[0]];
      return cell ? (row?.y ?? 0) + cell.node.y + cell.node.baseline() : this.height;
    }
    return first ? first.y + first.baseline() : this.height;
  }

  places(path = '', x = this.x, y = this.y): [path: string, place: Place][] {
    return [
      [path, { x, y, width: this.width, height: this.height }],
      ...this.children.flatMap((child, i) => child.places(this.e.type === 'Box' ? `${path}/child` : `${path}/children/${i}`, x + child.x, y + child.y))
    ];
  }

  /** The height of a line, with room for children that hang from the same baseline. */
  static line(line: Node[], alignItems: Alignment | undefined): number {
    const hanging = line.filter(({ e }) => onBaseline(e, alignItems));
    const above = most(hanging.map((child) => child.#settledBaseline()));
    const below = most(hanging.map((child) => child.naturalHeight() - child.#settledBaseline()));
    return Math.max(above + below, ...line.map((child) => child.naturalHeight()));
  }
}

interface Placed extends Cells {
  cells: (Cells['cells'][number] & { node: Node })[];
  tracks: Tracks;
  widths: number[];
}

const alignmentIn = ({ child, parent }: Cells['cells'][number], e: Grid) =>
  child.alignSelf ?? parent?.alignItems ?? e.alignItems;
const hangs = (cell: Cells['cells'][number], e: Grid) => alignmentIn(cell, e) === 'baseline';
/** The size of the columns or rows from `at` on, with the gaps between them. */
const covering = (sizes: number[], gap: number, at: number, span: number) =>
  sum(sizes.slice(at, at + span)) + gap * Math.max(0, span - 1);

const lineHeight = Node.line;
const onBaseline = ({ alignSelf }: Element | GridRow, alignItems?: Alignment) => (alignSelf ?? alignItems) === 'baseline';
const offset = (alignment: Alignment, free: number) =>
  alignment === 'center' ? free / 2 : alignment === 'end' ? free : 0;

/** Shares out the space a line of a row has left, or takes back what it lacks. */
function spread(line: Node[], space: number): void {
  const widths = line.map(({ natural }) => natural);
  const free = space - sum(widths);
  const shared = free < 0 ? narrowed(line, widths, -free) : grown(line, widths, 'width', free);
  line.forEach((child, i) => child.setWidth(shared[i]));
}

/** Sizes along a row or column once those that grow have taken their share. */
function grown(line: Node[], sizes: number[], side: Side, free: number): number[] {
  const weights = line.map(({ e }) => (resizes(e) ? (e.grow ?? 0) : 0));
  const space = Math.max(0, free);
  let left = space;
  const result = [...sizes];
  let open = line.map((_, i) => i).filter((i) => weights[i] > 0);
  while (open.length > 0) {
    const total = sum(open.map((i) => weights[i]));
    // With a total below 1, some of the space stays free, so that `grow` can change smoothly from 0.
    const given = Math.min(left, space * total);
    const wanted = open.map((i) => sizes[i] + given * (weights[i] / total));
    const full = open.filter((i, at) => line[i].limited(side, wanted[at]) < wanted[at]);
    if (full.length === 0) {
      open.forEach((i, at) => (result[i] = wanted[at]));
      break;
    }
    for (const i of full) {
      result[i] = line[i].limited(side, Infinity);
      left -= result[i] - sizes[i];
    }
    open = open.filter((i) => !full.includes(i));
  }
  return result;
}

/** Whether a full row makes a child narrower. A canvas keeps its size, like the shapes in it. */
const givesWay = ({ e, natural, floor }: Node) => isLayout(e) && e.type !== 'Canvas' && natural > floor;

/** Widths in a row that doesn't fit, once text and containers have given way as far as they can. */
function narrowed(line: Node[], widths: number[], missing: number): number[] {
  const result = [...widths];
  let open = line.map((_, i) => i).filter((i) => givesWay(line[i]));
  let left = missing;
  while (open.length > 0) {
    // As in CSS, each gives way in proportion to the width inside its padding and border.
    const inside = (i: number) => widths[i] - line[i].across * 2;
    const total = sum(open.map(inside));
    const wanted = open.map((i) => widths[i] - left * (inside(i) / total));
    const stuck = open.filter((i, at) => wanted[at] < line[i].floor);
    if (stuck.length === 0) {
      open.forEach((i, at) => (result[i] = wanted[at]));
      break;
    }
    for (const i of stuck) {
      result[i] = line[i].floor;
      left -= widths[i] - result[i];
    }
    open = open.filter((i) => !stuck.includes(i));
  }
  return result;
}

/** Puts children one after another. */
function place(line: Node[], side: Side, from: number, space: number, { gap = 0, justifyContent }: Row | Column): void {
  const free = space - sum(line.map((child) => child[side])) - gap * (line.length - 1);
  const [before, between] = free > 0 ? justify(justifyContent ?? 'start', free, line.length) : [0, 0];
  let at = from + before;
  for (const child of line) {
    child[side === 'width' ? 'x' : 'y'] = at;
    at += child[side] + gap + between;
  }
}

function justify(how: JustifyContent, free: number, count: number): [before: number, between: number] {
  switch (how) {
    case 'start':
      return [0, 0];
    case 'center':
      return [free / 2, 0];
    case 'end':
      return [free, 0];
    case 'spaceBetween':
      return [0, count > 1 ? free / (count - 1) : 0];
    case 'spaceAround':
      return [free / count / 2, free / count];
    case 'spaceEvenly':
      return [free / (count + 1), free / (count + 1)];
  }
}

/** Where everything in a layout goes, by JSON Pointer, in the space that an app gives it, which has to be finite. */
export function layout(e: Element, space: { width: number; height?: number }, measure: Measure): Map<string, Place> {
  const node = new Node(withoutPercentages(e), measure);
  node.setWidth(stretches(e, 'width') ? node.limited('width', space.width) : node.natural);
  const natural = node.naturalHeight();
  node.setHeight(space.height !== undefined && stretches(e, 'height') ? node.limited('height', space.height) : natural);
  return new Map(node.places());
}
