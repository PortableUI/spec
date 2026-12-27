import type { Element, Grid, GridLength, GridRow } from './types.ts';

/** The rules for grids on the site's page "How sizes are worked out": which cells each child is in, and how large they are. */

/** A child in a cell, or in several. Rows and columns count from 0. */
export interface Cell {
  child: Element;
  /** The `GridRow` it is in. */
  parent?: GridRow;
  /** Where it is in the grid's children, and then in the children of its `GridRow`. */
  path: number[];
  row: number;
  column: number;
  rowSpan: number;
  columnSpan: number;
}

export interface Cells {
  cells: Cell[];
  columns: GridLength[];
  rows: { height: GridLength; row?: GridRow }[];
}

export const isRow = (e: Element | GridRow): e is GridRow => e.type === 'GridRow';

/** Whether the space decides how many columns there are. */
export const isFlexible = (e: Grid): boolean => e.minColumnWidth !== undefined && !(e.children ?? []).some(isRow);

export const gaps = ({ gap = 0, columnGap = gap, rowGap = gap }: Grid) => ({ columnGap, rowGap });

/** No grid has more columns that fit, and no child covers more columns or rows. The schema has the same limit for spans. */
const limit = 1000;

/** How many equal columns fit, but at least one. */
export function fitting(e: Grid, width: number): number {
  const { columnGap } = gaps(e);
  return Math.min(limit, Math.max(1, Math.floor((width + columnGap) / (e.minColumnWidth! + columnGap) + 1e-6)));
}

const spanOf = (span = 1) => Math.min(limit, span);

/** The cells of each child, where `count` is how many columns fit if the space decides that. */
export function arrange(e: Grid, count = 1): Cells {
  const columns: GridLength[] = isFlexible(e) ? Array(count).fill('1fr') : [...(e.columns ?? ['auto'])];
  const reach = (count: number) => {
    while (columns.length < count) {
      columns.push('auto');
    }
  };
  // There are as many as each `GridRow` needs, so that a heading before it can cover them all.
  for (const child of (e.children ?? []).filter(isRow)) {
    reach((child.children ?? []).reduce((total, { columnSpan }) => total + spanOf(columnSpan), 0));
  }
  const rows: Cells['rows'] = [];
  const cells: Cell[] = [];
  /** For each column, the first row in which it is free again. The rows are filled in order, so one number is enough. */
  const freeFrom: number[] = [];
  const isFree = (row: number, column: number, span: number) => {
    for (let i = column; i < Math.min(column + span, freeFrom.length); i++) {
      if ((freeFrom[i] ?? 0) > row) {
        return false;
      }
    }
    return true;
  };
  const put = (cell: Cell) => {
    cells.push(cell);
    for (let row = cell.row; row < cell.row + cell.rowSpan; row++) {
      rows[row] ??= { height: 'auto' };
    }
    for (let column = cell.column; column < cell.column + cell.columnSpan; column++) {
      freeFrom[column] = cell.row + cell.rowSpan;
    }
  };

  /** The next cell for a child outside a `GridRow`, and the first row that no child or `GridRow` has started. */
  let [row, column, next] = [0, 0, 0];
  (e.children ?? []).forEach((child, i) => {
    if (isRow(child)) {
      row = next;
      rows[row] = { height: child.height ?? 'auto', row: child };
      column = 0;
      (child.children ?? []).forEach((inner, j) => {
        const [columnSpan, rowSpan] = [spanOf(inner.columnSpan), spanOf(inner.rowSpan)];
        while (!isFree(row, column, columnSpan)) {
          column++;
        }
        put({ child: inner, parent: child, path: [i, j], row, column, rowSpan, columnSpan });
        column += columnSpan;
      });
      // It needs more if children from rows above are in its way.
      reach(column);
      next = row + 1;
      [row, column] = [next, 0];
      return;
    }
    const rowSpan = spanOf(child.rowSpan);
    const columnSpan = Math.min(spanOf(child.columnSpan), columns.length);
    while (column + columnSpan > columns.length || !isFree(row, column, columnSpan)) {
      column++;
      if (column + columnSpan > columns.length) {
        [row, column] = [row + 1, 0];
      }
    }
    put({ child, path: [i], row, column, rowSpan, columnSpan });
    column += columnSpan;
    next = row + 1;
  });
  return { cells, columns, rows };
}

/** What a child needs of the columns or rows it covers. */
export interface Need {
  at: number;
  span: number;
  natural: number;
  least: number;
}

const sum = (values: number[]) => values.reduce((total, value) => total + value, 0);
const isShare = (size: GridLength): size is string => typeof size === 'string' && size.endsWith('fr');
const share = (size: GridLength) => (isShare(size) ? parseFloat(size) : 0);

/** The sizes with percentages worked out. Until the space is known, they are `auto`. */
const withoutParts = (sizes: GridLength[], space?: number): GridLength[] =>
  sizes.map((size) => {
    if (typeof size !== 'string' || !size.endsWith('%')) {
      return size;
    }
    return space === undefined ? 'auto' : (parseFloat(size) / 100) * space;
  });

/** The sizes of columns or rows, with what their content needs known. */
export class Tracks {
  readonly #sizes: GridLength[];
  readonly #gap: number;
  /** What each needs, with room to spare and at the least. Shares only have the least one here. */
  readonly #natural: number[];
  readonly #least: number[];
  /** The size of one share with room to spare. */
  readonly #share: number;

  /** Percentages are of `space`. No share is smaller than `smallest`. */
  constructor(lengths: GridLength[], gap: number, needs: Need[], space?: number, smallest = 0) {
    const sizes = withoutParts(lengths, space);
    this.#sizes = sizes;
    this.#gap = gap;
    const fixed = sizes.map((size) => (typeof size === 'number' ? size : isShare(size) ? smallest : 0));
    const [natural, least] = [[...fixed], [...fixed]];
    /** Which have had a child to fit. The others are the first to give room to one that covers several. */
    const settled = sizes.map((size) => size !== 'auto');
    const covered = ({ at, span }: Need) => sizes.map((_, i) => i).slice(at, at + span);
    const spans = [...new Set(needs.map(({ span }) => span))].sort((a, b) => a - b);
    for (const span of spans) {
      const group = needs.filter((need) => need.span === span && !covered(need).some((i) => isShare(sizes[i])));
      const grow = (result: number[], wanted: 'natural' | 'least') => {
        const most = result.map(() => 0);
        for (const need of group) {
          const tracks = covered(need);
          const open = tracks.filter((i) => sizes[i] === 'auto');
          const missing = need[wanted] - gap * (span - 1) - sum(tracks.map((i) => result[i]));
          const limits = open.map((i) => (settled[i] ? natural[i] - result[i] : Infinity));
          shared(limits, missing).forEach((extra, at) => (most[open[at]] = Math.max(most[open[at]], extra)));
        }
        most.forEach((extra, i) => (result[i] += extra));
      };
      grow(least, 'least');
      least.forEach((size, i) => (natural[i] = Math.max(natural[i], size)));
      grow(natural, 'natural');
      group.flatMap(covered).forEach((i) => (settled[i] = true));
    }
    [this.#natural, this.#least] = [natural, least];
    this.#share = Math.max(
      0,
      ...needs.map((need) => {
        const tracks = covered(need);
        const shares = sum(tracks.map((i) => share(sizes[i])));
        const rest = need.natural - gap * (need.span - 1) - sum(tracks.map((i) => (isShare(sizes[i]) ? 0 : natural[i])));
        return tracks.some((i) => isShare(sizes[i])) ? rest / Math.max(1, shares) : 0;
      })
    );
  }

  get #gaps(): number {
    return this.#gap * Math.max(0, this.#sizes.length - 1);
  }

  /** The sizes with room to spare. */
  get natural(): number[] {
    return this.#sizes.map((size, i) =>
      isShare(size) ? Math.max(share(size) * this.#share, this.#natural[i]) : this.#natural[i]
    );
  }

  /** What they all take up together, with room to spare and at the least. */
  get total(): number {
    return sum(this.natural) + this.#gaps;
  }
  get least(): number {
    return sum(this.#least) + this.#gaps;
  }

  /** The sizes in a space. */
  within(space: number): number[] {
    const free = space - this.#gaps;
    const extra = shared(this.#natural.map((size, i) => size - this.#least[i]), free - sum(this.#least), false);
    const sizes = this.#least.map((size, i) => size + extra[i]);
    const left = free - sum(sizes.filter((_, i) => !isShare(this.#sizes[i])));
    const one = Math.max(0, left) / Math.max(1, sum(this.#sizes.map(share)));
    return sizes.map((size, i) => (isShare(this.#sizes[i]) ? Math.max(share(this.#sizes[i]) * one, size) : size));
  }
}

/** Equal parts of an amount, but none past its limit until all are there. Then they share the rest, if `beyond` says so. */
function shared(limits: number[], amount: number, beyond = true): number[] {
  const result = limits.map(() => 0);
  let left = Math.max(0, amount);
  let open = limits.map((_, i) => i).filter((i) => limits[i] > 0);
  while (open.length > 0 && left > 0) {
    const part = Math.min(left / open.length, ...open.map((i) => limits[i] - result[i]));
    for (const i of open) {
      result[i] += part;
    }
    left -= part * open.length;
    open = open.filter((i) => limits[i] - result[i] > 1e-9);
  }
  return beyond && left > 0 ? result.map((part) => part + left / limits.length) : result;
}
