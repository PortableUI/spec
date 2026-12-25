use crate::Layout;
use portableui_layout::{Alignment, Id, Kind};

/// Random numbers that are the same each time for a seed.
pub struct Random(u64);

impl Random {
    pub fn new(test: u64, change: u64) -> Self {
        Random(test * 100 + change)
    }

    /// A number from 0 up to, but not including, `end`.
    fn below(&mut self, end: usize) -> usize {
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
    let tree = &mut layout.tree;
    let mut all = vec![layout.root];
    let mut at = 0;
    while at < all.len() {
        all.extend(tree.children(all[at]));
        at += 1;
    }
    let id = all[random.below(all.len())];
    let size = if random.below(2) == 0 { None } else { Some(10.0 + random.below(140) as f64) };
    let keeps_size = matches!(tree.element(id).kind, Kind::Shape | Kind::Canvas);
    let parent = tree.parent(id);
    match (random.below(9), parent) {
        (0, _) if !keeps_size => tree.change(id, |e| e.width = size),
        (1, _) if !keeps_size => tree.change(id, |e| e.height = size),
        (2, _) => tree.change(id, |e| e.min_width = size),
        (3, _) => {
            let grow = random.below(3) as f64;
            tree.change(id, |e| e.grow = grow);
        }
        (4, _) => {
            use Alignment::*;
            let alignment = [Stretch, Start, Center, End, Baseline][random.below(5)];
            tree.change(id, |e| e.align_self = Some(alignment));
        }
        (5, _) => {
            let padding = random.below(12) as f64;
            tree.change(id, |e| e.padding_horizontal = padding);
        }
        (6, _) => {
            let gap = random.below(12) as f64;
            tree.change(id, |e| e.gap = gap);
        }
        (7, Some(_)) => tree.delete(id),
        (8, Some(parent)) => {
            tree.remove(id);
            let index = random.below(tree.children(parent).len() + 1);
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
