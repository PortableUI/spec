/// What an element is, as far as its size and its children's places go.
#[derive(Clone, Copy, Debug, PartialEq, Eq)]
pub enum Kind {
    Row,
    Column,
    Box,
    ZStack,
    Grid,
    GridRow,
    Canvas,
    /// Text, or a control of the engine's own. It stretches, and gives way in a row that is too narrow.
    Content,
    /// It stretches, but doesn't give way.
    Image,
    /// A shape, a group or a `TextLine`. It keeps its own size.
    Shape,
}

#[derive(Clone, Copy, Debug, Default, PartialEq, Eq)]
pub enum Alignment {
    #[default]
    Stretch,
    Start,
    Center,
    End,
    Baseline,
}

#[derive(Clone, Copy, Debug, Default, PartialEq, Eq)]
pub enum JustifyContent {
    #[default]
    Start,
    Center,
    End,
    SpaceBetween,
    SpaceAround,
    SpaceEvenly,
}

/// The width of a grid's column, or the height of its row: `40`, `30%`, `1fr` or `auto`.
#[derive(Clone, Copy, Debug, Default, PartialEq)]
pub enum GridLength {
    #[default]
    Auto,
    Units(f64),
    Percent(f64),
    Fr(f64),
}

impl GridLength {
    pub(crate) fn share(self) -> f64 {
        match self {
            GridLength::Fr(share) => share,
            _ => 0.0,
        }
    }

    pub(crate) fn is_share(self) -> bool {
        matches!(self, GridLength::Fr(_))
    }
}

#[derive(Clone, Copy, Debug, Default, PartialEq)]
pub struct Size {
    pub width: f64,
    pub height: f64,
}

/// The settings of an element.
#[derive(Clone, Debug, PartialEq)]
pub struct Element {
    pub kind: Kind,

    // What every element can have.
    pub width: Option<f64>,
    pub height: Option<f64>,
    pub min_width: Option<f64>,
    pub max_width: Option<f64>,
    pub min_height: Option<f64>,
    pub max_height: Option<f64>,
    pub grow: f64,
    pub align_self: Option<Alignment>,
    pub justify_self: Option<Alignment>,
    pub column_span: usize,
    pub row_span: usize,

    // What containers can have.
    pub padding_horizontal: f64,
    pub padding_vertical: f64,
    pub border_width: f64,
    pub align_items: Alignment,
    pub justify_items: Alignment,
    pub justify_content: JustifyContent,
    pub wrap: bool,
    pub gap: f64,
    /// The size of a canvas's view box.
    pub view_box: Option<Size>,

    // What a grid and its rows can have.
    pub columns: Option<Vec<GridLength>>,
    pub min_column_width: Option<f64>,
    pub column_gap: Option<f64>,
    pub row_gap: Option<f64>,
    /// The height of a `GridRow`.
    pub row_height: GridLength,
    /// How a `GridRow` aligns its children, if not as its grid does.
    pub row_align_items: Option<Alignment>,
}

impl Element {
    pub fn new(kind: Kind) -> Self {
        Element {
            kind,
            width: None,
            height: None,
            min_width: None,
            max_width: None,
            min_height: None,
            max_height: None,
            grow: 0.0,
            align_self: None,
            justify_self: None,
            column_span: 1,
            row_span: 1,
            padding_horizontal: 0.0,
            padding_vertical: 0.0,
            border_width: 0.0,
            align_items: Alignment::Stretch,
            justify_items: Alignment::Stretch,
            justify_content: JustifyContent::Start,
            wrap: false,
            gap: 0.0,
            view_box: None,
            columns: None,
            min_column_width: None,
            column_gap: None,
            row_gap: None,
            row_height: GridLength::Auto,
            row_align_items: None,
        }
    }

    pub(crate) fn is_container(&self) -> bool {
        !matches!(self.kind, Kind::GridRow | Kind::Content | Kind::Image | Kind::Shape)
    }

    /// A box places its child as a `ZStack` places each of its children.
    pub(crate) fn is_layered(&self) -> bool {
        matches!(self.kind, Kind::Box | Kind::ZStack)
    }

    pub(crate) fn is_layout(&self) -> bool {
        self.is_container() || self.kind == Kind::Content
    }

    /// Whether it can take a size that its parent gives it.
    pub(crate) fn resizes(&self) -> bool {
        self.is_layout() || self.kind == Kind::Image
    }

    /// Whether it takes the width its parent offers. A canvas with a view box keeps its proportions.
    pub(crate) fn stretches_across(&self) -> bool {
        self.resizes() && self.width.is_none() && !(self.view_box.is_some() && self.height.is_some())
    }

    pub(crate) fn stretches_down(&self) -> bool {
        self.resizes() && self.height.is_none() && !(self.view_box.is_some() && self.width.is_some())
    }

    /// What the border and padding take up on each side.
    pub(crate) fn across(&self) -> f64 {
        self.border_width + self.padding_horizontal
    }

    pub(crate) fn down(&self) -> f64 {
        self.border_width + self.padding_vertical
    }

    /// A width within the element's own limits. The lower limit wins if they disagree.
    /// A size within its own limits. The lower limit wins if they disagree, and the padding and border always fit.
    pub(crate) fn limit_width(&self, value: f64) -> f64 {
        self.limit(value, self.across() * 2.0, self.min_width, self.max_width)
    }

    pub(crate) fn limit_height(&self, value: f64) -> f64 {
        self.limit(value, self.down() * 2.0, self.min_height, self.max_height)
    }

    fn limit(&self, value: f64, edges: f64, low: Option<f64>, high: Option<f64>) -> f64 {
        if self.is_layout() {
            value.min(high.unwrap_or(f64::INFINITY)).max(low.unwrap_or(0.0)).max(edges)
        } else {
            value
        }
    }

    pub(crate) fn between_columns(&self) -> f64 {
        self.column_gap.unwrap_or(self.gap)
    }

    pub(crate) fn between_rows(&self) -> f64 {
        self.row_gap.unwrap_or(self.gap)
    }
}
