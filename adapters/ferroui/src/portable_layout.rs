//! Lays out FerroUI controls with PortableUI's shared layout code. FerroUI measures the texts and its own controls, and
//! draws them. To FerroUI, this is one panel, so it can be in any of FerroUI's panels, and any FerroUI control can be in it.
use ferroui_base::input::InputElementImpl;
use ferroui_base::interactivity::InteractiveImpl;
use ferroui_base::layout::{HorizontalAlignment, LayoutableImpl, VerticalAlignment};
use ferroui_base::media::{CharacterHit, TextWrapping};
use ferroui_base::{
    ferro_class, ferro_impl_classes, instantiate, FerroObjectImpl, Rect, Ref, Size, StyledElementImpl, VisualImpl,
};
use ferroui_controls::{Control, ControlImpl, Panel, PanelImpl, TextBlock};
use portableui_layout::{Element, Id, Kind, LayoutTree, Measure, Size as LayoutSize};
use std::cell::RefCell;

#[repr(C)]
pub struct PortableLayout {
    base: Panel,
    state: RefCell<State>,
}

#[derive(Default)]
struct State {
    tree: LayoutTree,
    root: Option<Id>,
    items: Items,
    /// What the controls were measured for.
    size: LayoutSize,
}

/// The controls, at the numbers of their elements.
#[derive(Default)]
struct Items(Vec<Option<(Id, Item)>>);

struct Item {
    control: Ref<Control>,
    kind: ItemKind,
    /// The size it would like, while that is known.
    natural: Option<Size>,
    /// The size it had after the last layout. FerroUI only tells a panel that some child has another one.
    desired: Size,
}

enum ItemKind {
    /// It fills the place of an element, such as a container's background.
    Fill,
    Text(Ref<TextBlock>),
    /// A control of FerroUI's own.
    Control,
}

ferro_class!(PortableLayout: Panel);
ferroui_base::ferro_class_info!(PortableLayout { new: PortableLayout::new });
ferro_impl_classes!(
    PortableLayout: FerroObjectImpl,
    StyledElementImpl,
    VisualImpl,
    InteractiveImpl,
    InputElementImpl,
    ControlImpl,
    PanelImpl
);

impl PortableLayout {
    pub fn new() -> Ref<Self> {
        instantiate(PortableLayout { base: Panel::construct(), state: RefCell::default() })
    }

    /// Changes the elements.
    pub fn change<T>(&self, change: impl FnOnce(&mut LayoutTree) -> T) -> T {
        let result = change(&mut self.state.borrow_mut().tree);
        self.invalidate_measure();
        result
    }

    pub fn set_root(&self, root: Id) {
        self.state.borrow_mut().root = Some(root);
        self.invalidate_measure();
    }

    /// Text that FerroUI measures. It returns its element.
    pub fn text(&self, text: &Ref<TextBlock>) -> Id {
        text.set_vertical_alignment(VerticalAlignment::Top);
        // A new text can want another width without a new size, which FerroUI doesn't tell a panel.
        let layout = self.to_ref().downgrade();
        let weak = text.downgrade();
        text.property_changed(move |_| {
            if let (Some(layout), Some(text)) = (layout.upgrade(), weak.upgrade()) {
                if !text.is_measure_valid() {
                    layout.invalidate_measure();
                }
            }
        })
        .detach();
        self.attach(Element::new(Kind::Content), text.clone().upcast(), ItemKind::Text(text.clone()))
    }

    /// A control of FerroUI's own, which FerroUI measures. It returns its element.
    pub fn control(&self, control: &Ref<Control>) -> Id {
        control.set_horizontal_alignment(HorizontalAlignment::Stretch);
        control.set_vertical_alignment(VerticalAlignment::Stretch);
        self.attach(Element::new(Kind::Content), control.clone(), ItemKind::Control)
    }

    /// An element with a control that fills its place, such as a container and its background. Those added first are
    /// behind.
    pub fn fill(&self, element: Element, control: &Ref<Control>) -> Id {
        self.attach(element, control.clone(), ItemKind::Fill)
    }

    fn attach(&self, element: Element, control: Ref<Control>, kind: ItemKind) -> Id {
        let id = {
            let state = &mut *self.state.borrow_mut();
            let id = state.tree.add(element);
            let items = &mut state.items.0;
            items.resize_with(items.len().max(id.index() + 1), || None);
            let item = Item { control: control.clone(), kind, natural: None, desired: Size::default() };
            items[id.index()] = Some((id, item));
            id
        };
        self.children().add(control);
        id
    }
}

impl LayoutableImpl for PortableLayout {
    fn measure_override(this: &Self, available: Size) -> Size {
        let State { tree, root: Some(root), items, size } = &mut *this.state.borrow_mut() else {
            return Size::default();
        };
        items.find_changes(tree);

        // It is as wide as FerroUI will make it, but only says that it wants its natural width.
        let natural = tree.natural_width(*root, items);
        let width = if available.width.is_finite() && this.horizontal_alignment() == HorizontalAlignment::Stretch {
            available.width
        } else if natural <= available.width {
            natural
        } else {
            available.width.max(tree.least_width(*root, items))
        };
        *size = tree.layout(*root, width, None, items);
        items.settle(tree, *root);
        Size::new(natural.min(size.width), size.height)
    }

    fn arrange_override(this: &Self, available: Size) -> Size {
        let State { tree, root: Some(root), items, size } = &mut *this.state.borrow_mut() else {
            return available;
        };
        if (size.width, size.height) != (available.width, available.height) {
            *size = tree.layout(*root, available.width, Some(available.height), items);
            items.settle(tree, *root);
        }
        items.arrange(tree, *root, 0.0, 0.0);
        available
    }
}

impl Items {
    /// Tells the layout which of the controls have changed.
    fn find_changes(&mut self, tree: &mut LayoutTree) {
        for (id, item) in self.0.iter_mut().flatten() {
            let changed = !item.control.is_measure_valid() || item.control.desired_size() != item.desired;
            if changed && !matches!(item.kind, ItemKind::Fill) {
                item.natural = None;
                tree.invalidate(*id);
            }
        }
    }

    /// Measures every control for the place it got. FerroUI does nothing for those that were measured like that already.
    fn settle(&mut self, tree: &LayoutTree, id: Id) {
        if let Some(Some((_, item))) = self.0.get_mut(id.index()) {
            let place = tree.place(id);
            match item.kind {
                ItemKind::Fill => item.control.measure(Size::new(place.width, place.height)),
                ItemKind::Text(_) => {
                    let width = item.natural.filter(|&natural| fits(natural, place.width)).map_or(place.width, |natural| natural.width.max(place.width));
                    item.control.measure(Size::new(width, f64::INFINITY));
                }
                ItemKind::Control => {
                    // FerroUI cuts off a size at the space that it was measured in, and so doesn't tell when a control
                    // wants more later. One that fits is measured without a limit for that reason.
                    let fits = item.natural.is_some_and(|natural| fits(natural, place.width));
                    let width = if fits { f64::INFINITY } else { place.width };
                    item.control.measure(Size::new(width, f64::INFINITY));
                    if item.control.desired_size().height > place.height {
                        item.control.measure(Size::new(width, place.height));
                    }
                }
            }
            item.desired = item.control.desired_size();
        }
        for &child in tree.children(id) {
            self.settle(tree, child);
        }
    }

    fn arrange(&self, tree: &LayoutTree, id: Id, x: f64, y: f64) {
        let place = tree.place(id);
        let (x, y) = (x + place.x, y + place.y);
        if let Some(Some((_, item))) = self.0.get(id.index()) {
            item.control.arrange(Rect::new(x, y, place.width, place.height));
        }
        for &child in tree.children(id) {
            self.arrange(tree, child, x, y);
        }
    }

    fn natural(&mut self, id: Id) -> Size {
        let Some(Some((_, item))) = self.0.get_mut(id.index()) else {
            return Size::default();
        };
        *item.natural.get_or_insert_with(|| {
            item.control.measure(Size::INFINITY);
            item.control.desired_size()
        })
    }
}

/// Whether a text or a control fits. The layout's sums are rounded, so it may be a hair too wide.
fn fits(size: Size, width: f64) -> bool {
    size.width <= width + 1e-6
}

impl Measure for Items {
    fn measure(&mut self, id: Id, width: f64) -> LayoutSize {
        let mut size = self.natural(id);
        if let Some(Some((_, item))) = self.0.get(id.index()) {
            // A text that fits is as high in a wider space.
            if width.is_finite() && !(matches!(item.kind, ItemKind::Text(_)) && fits(size, width)) {
                item.control.measure(Size::new(width, f64::INFINITY));
                size = item.control.desired_size();
            }
        }
        LayoutSize { width: size.width, height: size.height }
    }

    /// FerroUI's controls can't say how narrow they can get, so they don't give way. A text can.
    fn least_width(&mut self, id: Id) -> f64 {
        let natural = self.natural(id).width;
        match self.0.get(id.index()) {
            Some(Some((_, Item { kind: ItemKind::Text(text), .. })))
                if text.text_wrapping() != TextWrapping::NoWrap =>
            {
                longest_word(text).min(natural)
            }
            _ => natural,
        }
    }

    fn baseline(&mut self, id: Id, _width: f64) -> Option<f64> {
        match self.0.get(id.index()) {
            Some(Some((_, Item { kind: ItemKind::Text(text), .. }))) => Some(text.text_layout().baseline()),
            _ => None,
        }
    }
}

/// The width of the longest word, which FerroUI can tell from the text on one line.
fn longest_word(block: &TextBlock) -> f64 {
    let Some(text) = block.text().filter(|text| text.contains(char::is_whitespace)) else {
        return f64::INFINITY;
    };
    block.measure(Size::INFINITY);
    let units: Vec<u16> = text.encode_utf16().collect();
    let mut most = 0.0f64;
    for line in block.text_layout().text_lines() {
        let x = |at: usize| line.get_distance_from_character_hit(CharacterHit::new(at as i32));
        let mut start = line.first_text_source_index() as usize;
        let end = (start + line.length() as usize).min(units.len());
        for at in start..=end {
            if at == end || units[at] <= b' ' as u16 {
                most = most.max(x(at) - x(start));
                start = at + 1;
            }
        }
    }
    most
}
