use crate::Layout;
use portableui_layout::{Alignment, GridLength, Id, JustifyContent, Kind};

/// Random numbers that are the same each time for a seed.
pub struct Random(u64);

impl Random {
    pub fn new(test: u64, change: u64) -> Self {
        Random(test * 100 + change)
    }

    /// A number from 0 up to, but not including, `end`.
    pub fn below(&mut self, end: usize) -> usize {
        // SplitMix64
        self.0 = self.0.wrapping_add(0x9E37_79B9_7F4A_7C15);
        let mut z = self.0;
        z = (z ^ (z >> 30)).wrapping_mul(0xBF58_476D_1CE4_E5B9);
        z = (z ^ (z >> 27)).wrapping_mul(0x94D0_49BB_1331_11EB);
        ((z ^ (z >> 31)) % end as u64) as usize
    }
}

/// A random change to some element of a layout.
pub fn once(layout: &mut Layout, random: &mut Random) {
    use Alignment::*;
    let tree = &mut layout.tree;
    let mut all = vec![layout.root];
    let mut at = 0;
    while at < all.len() {
        all.extend(tree.children(all[at]));
        at += 1;
    }
    let id = all[random.below(all.len())];
    let size = if random.below(2) == 0 { None } else { Some(random.below(150) as f64) };
    let small = random.below(12) as f64;
    let alignment = [Stretch, Start, Center, End, Baseline][random.below(5)];
    let maybe_alignment = if random.below(3) == 0 { None } else { Some(alignment) };
    let length = length(random);
    let some = random.below(6);
    let keeps_size = matches!(tree.element(id).kind, Kind::Shape | Kind::Canvas);
    match (random.below(28), tree.parent(id)) {
        (0, _) if !keeps_size => tree.change(id, |e| e.width = size),
        (1, _) if !keeps_size => tree.change(id, |e| e.height = size),
        (2, _) => tree.change(id, |e| e.min_width = size),
        (3, _) => tree.change(id, |e| e.max_width = size),
        (4, _) => tree.change(id, |e| e.min_height = size),
        (5, _) => tree.change(id, |e| e.max_height = size),
        (6, _) => tree.change(id, |e| e.grow = some as f64 / 2.0),
        (7, _) => tree.change(id, |e| e.align_self = maybe_alignment),
        (8, _) => tree.change(id, |e| e.justify_self = maybe_alignment),
        (9, _) => tree.change(id, |e| e.align_items = alignment),
        (10, _) => tree.change(id, |e| e.justify_items = alignment),
        (11, _) => tree.change(id, |e| e.row_align_items = maybe_alignment),
        (12, _) => {
            use JustifyContent::*;
            let justify = [Start, Center, End, SpaceBetween, SpaceAround, SpaceEvenly][some];
            tree.change(id, |e| e.justify_content = justify);
        }
        (13, _) => tree.change(id, |e| e.padding_horizontal = small),
        (14, _) => tree.change(id, |e| e.padding_vertical = small),
        (15, _) => tree.change(id, |e| e.border_width = small),
        (16, _) => tree.change(id, |e| e.gap = small),
        (17, _) => tree.change(id, |e| e.column_gap = Some(small)),
        (18, _) => tree.change(id, |e| e.row_gap = Some(small)),
        (19, _) => tree.change(id, |e| e.wrap = !e.wrap),
        (20, _) => {
            let columns = [None, Some(vec![length]), Some(vec![length, GridLength::Auto, GridLength::Fr(1.0)])];
            tree.change(id, |e| e.columns = columns[some % 3].clone());
        }
        (21, _) => tree.change(id, |e| e.min_column_width = size.map(|size| size + 1.0)),
        (22, _) => tree.change(id, |e| e.row_height = length),
        (23, _) => tree.change(id, |e| e.column_span = 1 + some % 3),
        (24, _) => tree.change(id, |e| e.row_span = 1 + some % 3),
        (25, Some(_)) => tree.delete(id),
        (26, Some(parent)) => {
            let index = random.below(tree.children(parent).len());
            tree.insert(parent, index, id);
        }
        // What most changes are: another text.
        _ => {
            let texts: Vec<Id> = all.into_iter().filter(|id| layout.texts.0.contains_key(id)).collect();
            if !texts.is_empty() {
                let id = texts[random.below(texts.len())];
                let words: Vec<String> = (0..1 + random.below(7)).map(|_| "x".repeat(1 + random.below(8))).collect();
                layout.texts.0.get_mut(&id).unwrap().text = words.join(" ");
                tree.invalidate(id);
            }
        }
    }
}

fn length(random: &mut Random) -> GridLength {
    let size = 1 + random.below(80);
    match random.below(5) {
        0 => GridLength::Units(size as f64),
        1 => GridLength::Percent(size as f64),
        2 => GridLength::Fr(size as f64 / 40.0),
        _ => GridLength::Auto,
    }
}
