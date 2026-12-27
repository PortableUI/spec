use crate::tree::{Id, Node};
use crate::{GridLength, Kind};

/// A child of a grid in its cell, or in several. Rows and columns count from 0.
#[derive(Clone, Copy)]
pub(crate) struct Cell {
    pub id: Id,
    /// The `GridRow` it is in.
    pub parent: Option<Id>,
    pub row: usize,
    pub column: usize,
    pub row_span: usize,
    pub column_span: usize,
}

/// No grid has more columns that fit, and no child covers more columns or rows. The schema has the same limit for spans.
pub(crate) const LIMIT: usize = 1000;

/// Which cells each child of a grid is in.
#[derive(Default)]
pub(crate) struct Cells {
    pub all: Vec<Cell>,
    pub columns: Vec<GridLength>,
    pub rows: Vec<GridLength>,
    /// Which of the rows each `GridRow` is.
    pub grid_rows: Vec<(Id, usize)>,
    /// For each column, the first row in which it is free again. The rows are filled in order, so one number is enough.
    free_from: Vec<usize>,
}

/// Whether the space decides how many columns there are.
pub(crate) fn is_flexible(nodes: &[Node], grid: Id) -> bool {
    let node = &nodes[grid.0];
    node.element.min_column_width.is_some()
        && !node.children.iter().any(|child| nodes[child.0].element.kind == Kind::GridRow)
}

impl Cells {
    /// `count` is how many columns fit, if the space decides that.
    pub fn new(nodes: &[Node], grid: Id, count: usize) -> Self {
        let mut cells = Cells {
            columns: if is_flexible(nodes, grid) {
                vec![GridLength::Fr(1.0); count]
            } else {
                nodes[grid.0].element.columns.clone().unwrap_or_else(|| vec![GridLength::Auto])
            },
            ..Default::default()
        };
        // There are as many as each row needs, so that a heading before it can cover them all.
        for &child in &nodes[grid.0].children {
            if nodes[child.0].element.kind == Kind::GridRow {
                let spans = nodes[child.0].children.iter().map(|id| nodes[id.0].element.column_span.clamp(1, LIMIT));
                reach(&mut cells.columns, spans.sum());
            }
        }

        // The next cell for a child outside a row, and the first row that no child or row has started.
        let (mut row, mut column, mut next) = (0, 0, 0);
        for &child in &nodes[grid.0].children {
            let e = &nodes[child.0].element;
            if e.kind == Kind::GridRow {
                row = next;
                column = 0;
                reach(&mut cells.rows, row + 1);
                cells.rows[row] = e.row_height;
                cells.grid_rows.push((child, row));
                for &id in &nodes[child.0].children {
                    let e = &nodes[id.0].element;
                    let (row_span, column_span) = (e.row_span.clamp(1, LIMIT), e.column_span.clamp(1, LIMIT));
                    while !cells.is_free(row, column, column_span) {
                        column += 1;
                    }
                    cells.put(Cell { id, parent: Some(child), row, column, row_span, column_span });
                    column += column_span;
                }
                // It needs more if children from rows above are in its way.
                reach(&mut cells.columns, column);
                next = row + 1;
                (row, column) = (next, 0);
                continue;
            }
            let column_span = e.column_span.clamp(1, LIMIT).min(cells.columns.len());
            while column + column_span > cells.columns.len() || !cells.is_free(row, column, column_span) {
                column += 1;
                if column + column_span > cells.columns.len() {
                    (row, column) = (row + 1, 0);
                }
            }
            let row_span = e.row_span.clamp(1, LIMIT);
            cells.put(Cell { id: child, parent: None, row, column, row_span, column_span });
            column += column_span;
            next = row + 1;
        }
        cells
    }

    fn is_free(&self, row: usize, column: usize, span: usize) -> bool {
        (column..column + span).all(|column| self.free_from.get(column).is_none_or(|&free| free <= row))
    }

    fn put(&mut self, cell: Cell) {
        self.all.push(cell);
        let (end, right) = (cell.row + cell.row_span, cell.column + cell.column_span);
        reach(&mut self.rows, end);
        self.free_from.resize(self.free_from.len().max(right), 0);
        self.free_from[cell.column..right].fill(end);
    }
}

/// Adds columns or rows until there are at least this many.
fn reach(tracks: &mut Vec<GridLength>, count: usize) {
    tracks.resize(tracks.len().max(count), GridLength::Auto);
}

/// What a child needs of the columns or rows it covers.
#[derive(Clone, Copy)]
pub(crate) struct Need {
    pub at: usize,
    pub span: usize,
    pub natural: f64,
    pub least: f64,
}

impl Need {
    fn covered(&self) -> std::ops::Range<usize> {
        self.at..self.at + self.span
    }
}

/// The sizes of columns or rows, with what their content needs known.
pub(crate) struct Tracks {
    sizes: Vec<GridLength>,
    gap: f64,
    /// What each needs, with room to spare and at the least. Shares only have the least one here.
    natural: Vec<f64>,
    least: Vec<f64>,
    /// The size of one share with room to spare.
    share: f64,
}

impl Tracks {
    /// Percentages are of `space`, and `auto` until that is known. No share is smaller than `smallest`.
    pub fn new(lengths: &[GridLength], gap: f64, needs: &[Need], space: Option<f64>, smallest: f64) -> Self {
        let sizes: Vec<GridLength> = lengths
            .iter()
            .map(|&length| match (length, space) {
                (GridLength::Percent(part), Some(whole)) => GridLength::Units(part / 100.0 * whole),
                (GridLength::Percent(_), None) => GridLength::Auto,
                _ => length,
            })
            .collect();
        let fixed: Vec<f64> = sizes
            .iter()
            .map(|size| match size {
                GridLength::Units(units) => *units,
                GridLength::Fr(_) => smallest,
                _ => 0.0,
            })
            .collect();
        let mut tracks = Tracks { sizes, gap, natural: fixed.clone(), least: fixed, share: 0.0 };

        // Which have had a child to fit. The others are the first to give room to one that covers several.
        let mut settled: Vec<bool> = tracks.sizes.iter().map(|&size| size != GridLength::Auto).collect();
        let mut span = 0;
        while let Some(larger) = needs.iter().map(|need| need.span).filter(|&other| other > span).min() {
            span = larger;
            let group: Vec<Need> =
                needs.iter().copied().filter(|need| need.span == span && !tracks.covers_share(need)).collect();
            let least = tracks.grown(&tracks.least, &group, &settled, |need| need.least);
            tracks.least = least;
            for i in 0..tracks.least.len() {
                tracks.natural[i] = tracks.natural[i].max(tracks.least[i]);
            }
            let natural = tracks.grown(&tracks.natural, &group, &settled, |need| need.natural);
            tracks.natural = natural;
            for need in &group {
                settled[need.covered()].fill(true);
            }
        }

        for need in needs {
            if tracks.covers_share(need) {
                let covered = || need.covered().map(|i| (tracks.sizes[i], tracks.natural[i]));
                let shares: f64 = covered().map(|(size, _)| size.share()).sum();
                let others: f64 = covered().filter(|(size, _)| !size.is_share()).map(|(_, natural)| natural).sum();
                let rest = need.natural - gap * (need.span - 1) as f64 - others;
                tracks.share = tracks.share.max(rest / shares.max(1.0));
            }
        }
        tracks
    }

    /// The sizes with room for the children that cover the same number of them.
    fn grown(&self, sizes: &[f64], group: &[Need], settled: &[bool], needed: impl Fn(&Need) -> f64) -> Vec<f64> {
        let mut most = vec![0.0f64; sizes.len()];
        for need in group {
            let missing = needed(need) - self.gap * (need.span - 1) as f64 - sizes[need.covered()].iter().sum::<f64>();
            let open: Vec<usize> = need.covered().filter(|&i| self.sizes[i] == GridLength::Auto).collect();
            let limits: Vec<f64> =
                open.iter().map(|&i| if settled[i] { self.natural[i] - sizes[i] } else { f64::INFINITY }).collect();
            for (&i, part) in open.iter().zip(share_out(&limits, missing, true)) {
                most[i] = most[i].max(part);
            }
        }
        sizes.iter().zip(most).map(|(size, extra)| size + extra).collect()
    }

    fn covers_share(&self, need: &Need) -> bool {
        self.sizes[need.covered()].iter().any(|size| size.is_share())
    }

    fn gaps(&self) -> f64 {
        self.gap * self.sizes.len().saturating_sub(1) as f64
    }

    /// What they all take up together, with room to spare.
    pub fn total(&self) -> f64 {
        let sizes = self.sizes.iter().zip(&self.natural);
        sizes.map(|(size, natural)| (size.share() * self.share).max(*natural)).sum::<f64>() + self.gaps()
    }

    /// What they all take up together, at the least.
    pub fn least(&self) -> f64 {
        self.least.iter().sum::<f64>() + self.gaps()
    }

    /// The sizes in a space.
    pub fn within(&self, space: f64) -> Vec<f64> {
        let free = space - self.gaps();
        let limits: Vec<f64> = self.natural.iter().zip(&self.least).map(|(natural, least)| natural - least).collect();
        let mut sizes = share_out(&limits, free - self.least.iter().sum::<f64>(), false);
        let (mut left, mut shares) = (free, 0.0);
        for (i, size) in sizes.iter_mut().enumerate() {
            *size += self.least[i];
            shares += self.sizes[i].share();
            left -= if self.sizes[i].is_share() { 0.0 } else { *size };
        }
        let one = left.max(0.0) / shares.max(1.0);
        for (i, size) in sizes.iter_mut().enumerate().filter(|(i, _)| self.sizes[*i].is_share()) {
            *size = size.max(self.sizes[i].share() * one);
        }
        sizes
    }
}

/// Equal parts of an amount, but none past its limit until all are there. Then they share the rest, if `beyond` says so.
fn share_out(limits: &[f64], amount: f64, beyond: bool) -> Vec<f64> {
    let mut parts = vec![0.0; limits.len()];
    let mut left = amount.max(0.0);
    let mut open: Vec<usize> = (0..limits.len()).filter(|&i| limits[i] > 0.0).collect();
    while !open.is_empty() && left > 0.0 {
        let part = open.iter().map(|&i| limits[i] - parts[i]).fold(left / open.len() as f64, f64::min);
        for &i in &open {
            parts[i] += part;
        }
        left -= part * open.len() as f64;
        open.retain(|&i| limits[i] - parts[i] > 1e-9);
    }
    if beyond && left > 0.0 {
        for part in &mut parts {
            *part += left / limits.len() as f64;
        }
    }
    parts
}
