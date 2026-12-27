//! PortableUI's layout, for an engine to use.
//!
//! The rules are those on the site's page "How sizes are worked out", and the numbers in brackets are its steps.
//! `renderer/src/layout.ts` and `layout/csharp` have the same code in TypeScript and C#.
#![forbid(unsafe_code)]

mod grid;
mod pass;
mod settings;
mod tree;

pub use settings::{Alignment, Element, GridLength, JustifyContent, Kind, Size};
pub use tree::{Id, LayoutTree, Place};

/// What only an engine knows: how big some text is, or one of the engine's own controls.
pub trait Measure {
    /// The size in a space of this width, which is infinite when it asks for the natural width. Where an element gets the
    /// width it asked for, that is the same number again, without a rounding error, so a text can compare it exactly.
    fn measure(&mut self, id: Id, width: f64) -> Size;

    /// The narrowest it can get: the longest word of a text. It is only asked for when space is short.
    fn least_width(&mut self, id: Id) -> f64;

    /// From the top to the baseline of the first line, at this width. `None` if there is no text.
    fn baseline(&mut self, id: Id, width: f64) -> Option<f64>;
}
