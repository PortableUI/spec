use crate::grid::{is_flexible, Cell, Cells, Need, Tracks, LIMIT};
use crate::tree::{Id, Node};
use crate::{Alignment, Element, JustifyContent, Kind, Measure};
use std::ops::Range;

/// One time that a layout is worked out.
pub(crate) struct Pass<'a> {
    pub nodes: &'a mut [Node],
    pub measure: &'a mut dyn Measure,
}

impl Pass<'_> {
    pub fn layout(&mut self, root: Id, width: f64, height: Option<f64>) {
        self.refresh(root);
        let place = &mut self.node(root).place;
        (place.x, place.y) = (0.0, 0.0); // It may have had a place in a parent before.
        let e = self.e(root);
        let width = if e.stretches_across() { e.limit_width(width) } else { self.natural_width(root) };
        self.set_width(root, width);
        let height = match height {
            Some(height) if self.e(root).stretches_down() => self.e(root).limit_height(height),
            _ => self.natural_height(root),
        };
        self.set_height(root, height);
    }

    fn e(&self, id: Id) -> &Element {
        &self.nodes[id.0].element
    }

    fn node(&mut self, id: Id) -> &mut Node {
        &mut self.nodes[id.0]
    }

    fn width(&self, id: Id) -> f64 {
        self.nodes[id.0].place.width
    }

    fn height(&self, id: Id) -> f64 {
        self.nodes[id.0].place.height
    }

    fn count(&self, id: Id) -> usize {
        self.nodes[id.0].children.len()
    }

    fn child(&self, id: Id, index: usize) -> Id {
        self.nodes[id.0].children[index]
    }

    /// Redoes what changed, from the innermost elements out, and stops at each element whose own size stays the same.
    /// Returns whether its parent has to be redone too.
    pub fn refresh(&mut self, id: Id) -> bool {
        if !self.nodes[id.0].dirty {
            return false;
        }
        let mut redo = self.nodes[id.0].changed;
        for i in 0..self.count(id) {
            redo |= self.refresh(self.child(id, i));
        }
        let node = self.node(id);
        if node.changed {
            node.cells = None;
        }
        (node.dirty, node.changed) = (false, false);
        if !redo {
            return false;
        }
        let (natural, least, height) = (node.natural.take(), node.least.take(), node.needed_height.take());
        let (placed, place) = (node.placed, node.place);
        (node.spread, node.placed) = (false, false);
        if !placed
            || node.baseline_used
            || node.element.kind == Kind::GridRow
            || natural.is_some_and(|natural| natural != self.natural_width(id))
            || least.is_some_and(|least| least != self.least_width(id))
        {
            return true;
        }
        self.set_width(id, place.width);
        if height.is_some_and(|height| height != self.natural_height(id)) {
            return true;
        }
        self.set_height(id, place.height);
        false
    }

    // ---- [1] Natural widths, from the innermost elements out

    /// The width with room to spare.
    pub fn natural_width(&mut self, id: Id) -> f64 {
        if let Some(natural) = self.nodes[id.0].natural {
            return natural;
        }
        let content = self.content_width(id, false);
        let natural = self.e(id).limit_width(content);
        self.node(id).natural = Some(natural);
        natural
    }

    /// The narrowest that its content fits in.
    pub fn least_width(&mut self, id: Id) -> f64 {
        if let Some(least) = self.nodes[id.0].least {
            return least;
        }
        let content = self.content_width(id, true);
        let least = self.e(id).limit_width(content);
        self.node(id).least = Some(least);
        least
    }

    fn content_width(&mut self, id: Id, least: bool) -> f64 {
        let e = self.e(id);
        let (kind, across, gap) = (e.kind, e.across(), e.gap);
        if let Some(width) = e.width {
            return width;
        }
        if kind == Kind::Canvas {
            return across * 2.0
                + match (e.view_box, e.height) {
                    (None, _) => 0.0,
                    (Some(view), None) => view.width,
                    (Some(view), Some(height)) => (height - e.down() * 2.0).max(0.0) * view.width / view.height,
                };
        }
        match kind {
            Kind::Content if least => return self.measure.least_width(id),
            Kind::Content | Kind::Image | Kind::Shape => return self.measure.measure(id, f64::INFINITY).width,
            Kind::GridRow => return 0.0, // Its grid decides.
            Kind::Grid => {
                let tracks = self.place_in_cells(id, None);
                return if least { tracks.least() } else { tracks.total() } + across * 2.0;
            }
            _ => {}
        }
        let along = kind == Kind::Row && !(least && e.wrap);
        let (mut sum, mut most) = (0.0, 0.0f64);
        let count = self.count(id);
        for i in 0..count {
            let child = self.child(id, i);
            let size = if least { self.least_width(child) } else { self.natural_width(child) };
            sum += size;
            most = most.max(size);
        }
        across * 2.0 + if along { sum + gap * count.saturating_sub(1) as f64 } else { most }
    }

    /// The narrowest that a row makes it. A canvas keeps its size, like the shapes in it.
    fn floor(&mut self, id: Id) -> f64 {
        let e = self.e(id);
        if !e.is_layout() || e.kind == Kind::Canvas || e.width.is_some() {
            return self.natural_width(id);
        }
        let across = e.across();
        match e.min_width {
            Some(width) => width.max(across * 2.0),
            None => self.least_width(id),
        }
    }

    // ---- [2] Widths, from the outermost element in

    fn set_width(&mut self, id: Id, width: f64) {
        let node = self.node(id);
        let width = exactly(node.natural, exactly(node.least, width));
        if node.spread && width == node.place.width {
            return;
        }
        node.place.width = width;
        (node.spread, node.placed) = (true, false);
        node.needed_height = None;
        let e = &node.element;
        let (kind, layered, gap) = (e.kind, e.is_layered(), e.gap);
        let (align_items, justify_items) = (e.align_items, e.justify_items);
        let inner = width - e.across() * 2.0;
        match kind {
            Kind::Row => {
                let mut line = 0..0;
                while self.next_line(id, &mut line) {
                    self.spread(id, line.clone(), inner - gap * (line.len() - 1) as f64);
                }
            }
            Kind::Grid => {
                let widths = self.place_in_cells(id, Some(inner)).within(inner);
                let between = self.e(id).between_columns();
                let cells = self.node(id).cells.take().unwrap();
                for cell in &cells.all {
                    let alignment = self.e(cell.id).justify_self.unwrap_or(justify_items);
                    self.set_width_in(cell.id, covering(&widths, between, cell.column, cell.column_span), alignment);
                }
                for &(row, _) in &cells.grid_rows {
                    self.node(row).place.width = covering(&widths, between, 0, widths.len());
                }
                let node = self.node(id);
                (node.cells, node.widths) = (Some(cells), widths);
            }
            Kind::Column | Kind::Box | Kind::ZStack => {
                for i in 0..self.count(id) {
                    let child = self.child(id, i);
                    let e = self.e(child);
                    let alignment = if layered {
                        e.justify_self.unwrap_or(justify_items)
                    } else {
                        e.align_self.unwrap_or(align_items)
                    };
                    self.set_width_in(child, inner, alignment);
                }
            }
            _ => {}
        }
    }

    /// Sets the width within a space that holds nothing else.
    fn set_width_in(&mut self, id: Id, space: f64, alignment: Alignment) {
        let e = self.e(id);
        let width = if alignment == Alignment::Stretch && e.stretches_across() {
            e.limit_width(space)
        } else {
            let natural = self.natural_width(id);
            if natural <= space {
                natural
            } else {
                natural.min(self.least_width(id).max(space))
            }
        };
        self.set_width(id, width);
    }

    /// Shares out the space a line of a row has left, or takes back what it lacks.
    fn spread(&mut self, row: Id, line: Range<usize>, space: f64) {
        let mut free = space;
        for i in line.clone() {
            let child = self.child(row, i);
            let natural = self.natural_width(child);
            self.node(child).size = natural;
            free -= natural;
        }
        if free < 0.0 {
            self.narrow(row, line.clone(), -free);
        } else {
            self.grow(row, line.clone(), free, true);
        }
        for i in line {
            let child = self.child(row, i);
            self.set_width(child, self.nodes[child.0].size);
        }
    }

    /// Changes the sizes along a row or column, so that the children that grow take their share.
    fn grow(&mut self, parent: Id, line: Range<usize>, free: f64, across: bool) {
        let mut total = 0.0;
        for i in line.clone() {
            let child = self.child(parent, i);
            let node = self.node(child);
            node.open = node.element.resizes() && node.element.grow > 0.0;
            total += if node.open { node.element.grow } else { 0.0 };
        }
        let space = free.max(0.0);
        let mut left = space;
        while total > 0.0 {
            // With a total below 1, some of the space stays free, so that `grow` can change smoothly from 0.
            let given = left.min(space * total);
            let mut is_full = false;
            for i in line.clone() {
                let child = self.child(parent, i);
                let node = self.node(child);
                if node.open {
                    node.wanted = node.size + given * (node.element.grow / total);
                    let limited = if across {
                        node.element.limit_width(node.wanted)
                    } else {
                        node.element.limit_height(node.wanted)
                    };
                    if limited < node.wanted {
                        (is_full, node.open) = (true, false);
                        left -= limited - node.size;
                        node.size = limited;
                    }
                }
            }
            total = self.settle(parent, line.clone(), is_full, |node| node.element.grow);
            if !is_full {
                return;
            }
        }
    }

    /// Narrows a row that doesn't fit, where text and containers give way as far as they can.
    fn narrow(&mut self, row: Id, line: Range<usize>, mut left: f64) {
        // As in CSS, each gives way in proportion to the width inside its padding and border.
        let inside = |node: &Node| node.natural.unwrap() - node.element.across() * 2.0;
        let mut total = 0.0;
        for i in line.clone() {
            let child = self.child(row, i);
            let open = self.e(child).is_layout() && self.natural_width(child) > self.floor(child);
            let node = self.node(child);
            node.open = open;
            total += if open { inside(node) } else { 0.0 };
        }
        while total > 0.0 {
            let missing = left;
            let mut is_stuck = false;
            for i in line.clone() {
                let child = self.child(row, i);
                if self.nodes[child.0].open {
                    let floor = self.floor(child);
                    let node = self.node(child);
                    let natural = node.natural.unwrap();
                    node.wanted = natural - missing * (inside(node) / total);
                    if node.wanted < floor {
                        (is_stuck, node.open) = (true, false);
                        node.size = floor;
                        left -= natural - floor;
                    }
                }
            }
            total = self.settle(row, line.clone(), is_stuck, inside);
            if !is_stuck {
                return;
            }
        }
    }

    /// Gives the children that are still open what they want, unless another round is needed. Returns their total weight.
    fn settle(&mut self, parent: Id, line: Range<usize>, again: bool, weight: impl Fn(&Node) -> f64) -> f64 {
        let mut total = 0.0;
        for i in line {
            let child = self.child(parent, i);
            let node = self.node(child);
            if node.open {
                total += weight(node);
                node.size = if again { node.size } else { node.wanted };
            }
        }
        total
    }

    /// Goes from one line of a row to the next. Returns whether there was one.
    fn next_line(&mut self, row: Id, line: &mut Range<usize>) -> bool {
        let e = self.e(row);
        let (wrap, gap, inner) = (e.wrap, e.gap, self.width(row) - e.across() * 2.0);
        let count = self.count(row);
        *line = line.end..line.end;
        if !wrap {
            line.end = count;
            return line.start < line.end;
        }
        let mut used = 0.0;
        while line.end < count {
            let natural = self.natural_width(self.child(row, line.end));
            if line.start < line.end && used + natural > inner + 1e-6 {
                break;
            }
            used += natural + gap;
            line.end += 1;
        }
        line.start < line.end
    }

    // ---- [3] The height it needs at the width it now has

    fn natural_height(&mut self, id: Id) -> f64 {
        if let Some(height) = self.nodes[id.0].needed_height {
            return height;
        }
        let content = self.content_height(id);
        let height = self.e(id).limit_height(content);
        self.node(id).needed_height = Some(height);
        height
    }

    fn content_height(&mut self, id: Id) -> f64 {
        let e = self.e(id);
        let (kind, across, down, gap) = (e.kind, e.across(), e.down(), e.gap);
        if let Some(height) = e.height {
            return height;
        }
        let mut total = 0.0;
        match kind {
            Kind::Canvas => {
                if let Some(view) = e.view_box {
                    total = (self.width(id) - across * 2.0).max(0.0) * view.height / view.width;
                }
            }
            Kind::Content | Kind::Shape | Kind::Image => return self.measure.measure(id, self.width(id)).height,
            Kind::GridRow => return self.height(id),
            Kind::Grid => total = self.row_tracks(id, None).total(),
            Kind::Row => {
                let mut line = 0..0;
                while self.next_line(id, &mut line) {
                    total += self.line_height(id, line.clone()) + if line.start > 0 { gap } else { 0.0 };
                }
            }
            Kind::Column => {
                let count = self.count(id);
                for i in 0..count {
                    total += self.natural_height(self.child(id, i));
                }
                total += gap * count.saturating_sub(1) as f64;
            }
            Kind::Box | Kind::ZStack => {
                for i in 0..self.count(id) {
                    total = total.max(self.natural_height(self.child(id, i)));
                }
            }
        }
        total + down * 2.0
    }

    /// The height of a line, with room for children that hang from the same baseline.
    fn line_height(&mut self, row: Id, line: Range<usize>) -> f64 {
        let (mut above, mut below, mut most) = (0.0f64, 0.0f64, 0.0f64);
        for i in line {
            let child = self.child(row, i);
            if self.is_on_baseline(row, child) {
                let baseline = self.settled_baseline(child);
                above = above.max(baseline);
                below = below.max(self.height(child) - baseline);
            }
            most = most.max(self.natural_height(child));
        }
        most.max(above + below)
    }

    fn is_on_baseline(&self, row: Id, child: Id) -> bool {
        self.e(child).align_self.unwrap_or(self.e(row).align_items) == Alignment::Baseline
    }

    // ---- [4] Heights, and then places, from the outermost element in

    fn set_height(&mut self, id: Id, height: f64) {
        let node = self.node(id);
        if node.placed && height == node.place.height {
            return;
        }
        node.place.height = height;
        node.placed = true;
        let e = &node.element;
        let (kind, across, down, gap, wrap) = (e.kind, e.across(), e.down(), e.gap, e.wrap);
        let (align_items, justify_items) = (e.align_items, e.justify_items);
        let inner = height - down * 2.0;
        let wide = node.place.width - across * 2.0;
        let count = node.children.len();
        match kind {
            Kind::Row => {
                let mut y = down;
                let mut line = 0..0;
                while self.next_line(id, &mut line) {
                    let tall = if wrap { self.line_height(id, line.clone()) } else { inner };
                    let mut top = 0.0f64;
                    for i in line.clone() {
                        let child = self.child(id, i);
                        if self.is_on_baseline(id, child) {
                            top = top.max(self.settled_baseline(child));
                        }
                    }
                    for i in line.clone() {
                        let child = self.child(id, i);
                        let alignment = self.e(child).align_self.unwrap_or(align_items);
                        let used = self.align_down(child, alignment, tall);
                        let used = if alignment == Alignment::Baseline { top - self.baseline(child) } else { used };
                        self.node(child).place.y = y + used;
                    }
                    self.place_along(id, line.clone(), across, wide, true);
                    y += tall + gap;
                }
            }
            Kind::Column => {
                let mut free = inner - gap * count.saturating_sub(1) as f64;
                for i in 0..count {
                    let child = self.child(id, i);
                    let height = self.natural_height(child);
                    self.node(child).size = height;
                    free -= height;
                }
                self.grow(id, 0..count, free, false);
                for i in 0..count {
                    let child = self.child(id, i);
                    self.set_height(child, self.nodes[child.0].size);
                    let node = self.node(child);
                    let alignment = node.element.align_self.unwrap_or(align_items);
                    node.place.x = across + offset(alignment, wide - node.place.width);
                }
                self.place_along(id, 0..count, down, inner, false);
            }
            Kind::Grid => self.place_rows(id, inner),
            Kind::Box | Kind::ZStack => {
                for i in 0..count {
                    let child = self.child(id, i);
                    let alignment = self.e(child).align_self.unwrap_or(align_items);
                    let y = down + self.align_down(child, alignment, inner);
                    let node = self.node(child);
                    let alignment = node.element.justify_self.unwrap_or(justify_items);
                    node.place.x = across + offset(alignment, wide - node.place.width);
                    node.place.y = y;
                }
            }
            _ => {}
        }
    }

    /// Sets the height within a space, and returns how far down it starts.
    fn align_down(&mut self, id: Id, alignment: Alignment, space: f64) -> f64 {
        let e = self.e(id);
        let height = if alignment == Alignment::Stretch && e.stretches_down() {
            e.limit_height(space)
        } else {
            self.natural_height(id)
        };
        self.set_height(id, height);
        offset(alignment, space - height)
    }

    /// Puts children one after another.
    fn place_along(&mut self, parent: Id, line: Range<usize>, from: f64, space: f64, across: bool) {
        let e = self.e(parent);
        let (gap, how, count) = (e.gap, e.justify_content, line.len() as f64);
        let mut free = space - gap * (count - 1.0);
        for i in line.clone() {
            let child = self.child(parent, i);
            free -= if across { self.width(child) } else { self.height(child) };
        }
        let (before, between) = if free <= 0.0 { (0.0, 0.0) } else { justify(how, free, count) };
        let mut at = from + before;
        for i in line {
            let child = self.child(parent, i);
            let place = &mut self.node(child).place;
            if across {
                place.x = at;
                at += place.width + gap + between;
            } else {
                place.y = at;
                at += place.height + gap + between;
            }
        }
    }

    fn settled_baseline(&mut self, id: Id) -> f64 {
        let height = self.natural_height(id);
        self.set_height(id, height);
        self.baseline(id)
    }

    /// From the top to the first line of a text, to that of a container's first child, or else to the bottom edge.
    fn baseline(&mut self, id: Id) -> f64 {
        let node = self.node(id);
        node.baseline_used = true;
        let place = node.place;
        let first = match node.element.kind {
            Kind::Canvas => None,
            Kind::Content | Kind::Image | Kind::Shape => {
                return self.measure.baseline(id, place.width).unwrap_or(place.height);
            }
            Kind::Grid => node.cells.as_ref().unwrap().all.first().map(|cell| (cell.id, cell.parent)),
            _ => node.children.first().map(|&child| (child, None)),
        };
        let Some((child, row)) = first else {
            return place.height;
        };
        let top = row.map_or(0.0, |row| self.nodes[row.0].place.y) + self.nodes[child.0].place.y;
        top + self.baseline(child)
    }

    // ---- Grids

    /// Puts a grid's children in cells, and works out what the columns need, in a space if that is known.
    fn place_in_cells(&mut self, id: Id, space: Option<f64>) -> Tracks {
        let flexible = is_flexible(self.nodes, id);
        let e = self.e(id);
        let between = e.between_columns();
        let smallest = if flexible { e.min_column_width.unwrap() } else { 0.0 };
        // How many equal columns fit, but at least one.
        let count = match space {
            Some(space) if flexible => {
                ((space + between) / (smallest + between) + 1e-6).floor().clamp(1.0, LIMIT as f64) as usize
            }
            _ => 1,
        };
        let known = self.node(id).cells.take();
        // While the space isn't known, the cells of a flexible grid are only for this.
        let (cells, known) = match known {
            Some(known) if !flexible || known.columns.len() == count => (known, None),
            known => (Cells::new(self.nodes, id, count), known.filter(|_| space.is_none())),
        };
        let mut needs = Vec::with_capacity(cells.all.len());
        for cell in &cells.all {
            let (natural, least) = (self.natural_width(cell.id), self.floor(cell.id));
            needs.push(Need { at: cell.column, span: cell.column_span, natural, least });
        }
        let tracks = Tracks::new(&cells.columns, between, &needs, space, smallest);
        self.node(id).cells = known.or(Some(cells));
        tracks
    }

    /// The heights of a grid's rows, with what their children need, in a space if that is known.
    fn row_tracks(&mut self, id: Id, space: Option<f64>) -> Tracks {
        let cells = self.node(id).cells.take().unwrap();
        let lines = self.baselines(id, &cells);
        let mut needs = Vec::with_capacity(cells.all.len());
        for cell in &cells.all {
            let mut needed = self.natural_height(cell.id);
            if self.hangs(id, cell) {
                needed += lines[cell.row] - self.settled_baseline(cell.id);
            }
            needs.push(Need { at: cell.row, span: cell.row_span, natural: needed, least: needed });
        }
        let tracks = Tracks::new(&cells.rows, self.e(id).between_rows(), &needs, space, 0.0);
        self.node(id).cells = Some(cells);
        tracks
    }

    fn alignment_in(&self, grid: Id, cell: &Cell) -> Alignment {
        let row = cell.parent.and_then(|row| self.e(row).row_align_items);
        self.e(cell.id).align_self.or(row).unwrap_or(self.e(grid).align_items)
    }

    fn hangs(&self, grid: Id, cell: &Cell) -> bool {
        self.alignment_in(grid, cell) == Alignment::Baseline
    }

    /// How far below the top of each of a grid's rows its baseline is.
    fn baselines(&mut self, grid: Id, cells: &Cells) -> Vec<f64> {
        let mut lines = vec![0.0f64; cells.rows.len()];
        for cell in &cells.all {
            if self.hangs(grid, cell) {
                lines[cell.row] = lines[cell.row].max(self.settled_baseline(cell.id));
            }
        }
        lines
    }

    /// Places a grid's children in their cells, at the heights its rows get in a space.
    fn place_rows(&mut self, id: Id, space: f64) {
        let heights = self.row_tracks(id, Some(space)).within(space);
        let node = self.node(id);
        let cells = node.cells.take().unwrap();
        let lines = self.baselines(id, &cells);
        let node = self.node(id);
        let widths = std::mem::take(&mut node.widths);
        let e = &node.element;
        let (across, down, justify_items) = (e.across(), e.down(), e.justify_items);
        let (between_columns, between_rows) = (e.between_columns(), e.between_rows());
        for &(row, at) in &cells.grid_rows {
            let place = &mut self.node(row).place;
            (place.x, place.y) = (across, down + start(&heights, between_rows, at));
            place.height = heights[at];
        }
        for cell in &cells.all {
            let tall = covering(&heights, between_rows, cell.row, cell.row_span);
            let used = self.align_down(cell.id, self.alignment_in(id, cell), tall);
            let y = if self.hangs(id, cell) { lines[cell.row] - self.settled_baseline(cell.id) } else { used };
            let wide = covering(&widths, between_columns, cell.column, cell.column_span);
            let node = self.node(cell.id);
            let alignment = node.element.justify_self.unwrap_or(justify_items);
            let x = offset(alignment, wide - node.place.width) + start(&widths, between_columns, cell.column);
            // The place of a child counts from its parent, which is the row if it is in one.
            (node.place.x, node.place.y) = match cell.parent {
                Some(_) => (x, y),
                None => (x + across, y + down + start(&heights, between_rows, cell.row)),
            };
        }
        let node = self.node(id);
        (node.cells, node.widths) = (Some(cells), widths);
    }
}

/// What an element asked for, if the width is that but for a rounding error. A text that gets a hair less would need
/// another line.
fn exactly(asked: Option<f64>, width: f64) -> f64 {
    asked.filter(|asked| (width - asked).abs() < 1e-6).unwrap_or(width)
}

fn offset(alignment: Alignment, free: f64) -> f64 {
    match alignment {
        Alignment::Center => free / 2.0,
        Alignment::End => free,
        _ => 0.0,
    }
}

/// The space before the first child, and the space added between children.
fn justify(how: JustifyContent, free: f64, count: f64) -> (f64, f64) {
    match how {
        JustifyContent::Start => (0.0, 0.0),
        JustifyContent::Center => (free / 2.0, 0.0),
        JustifyContent::End => (free, 0.0),
        JustifyContent::SpaceBetween => (0.0, if count > 1.0 { free / (count - 1.0) } else { 0.0 }),
        JustifyContent::SpaceAround => (free / count / 2.0, free / count),
        JustifyContent::SpaceEvenly => (free / (count + 1.0), free / (count + 1.0)),
    }
}

/// The size of the columns or rows from one on, with the gaps between them.
fn covering(sizes: &[f64], gap: f64, at: usize, span: usize) -> f64 {
    sizes.iter().skip(at).take(span).sum::<f64>() + gap * span.saturating_sub(1) as f64
}

fn start(sizes: &[f64], gap: f64, at: usize) -> f64 {
    covering(sizes, gap, 0, at) + if at > 0 { gap } else { 0.0 }
}
