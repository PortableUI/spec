use crate::grid::Cells;
use crate::pass::Pass;
use crate::{Element, Kind, Measure, Size};

/// An element of a [`LayoutTree`].
#[derive(Clone, Copy, Debug, PartialEq, Eq, Hash)]
pub struct Id(pub(crate) usize);

impl Id {
    /// A small number that no other element of the tree has, for an engine to look up what it has for an element.
    pub fn index(self) -> usize {
        self.0
    }
}

/// Where [`LayoutTree::layout`] puts an element, from the top left of its parent.
#[derive(Clone, Copy, Debug, Default, PartialEq)]
pub struct Place {
    pub x: f64,
    pub y: f64,
    pub width: f64,
    pub height: f64,
}

/// One element, with what is known about it so far.
pub(crate) struct Node {
    pub element: Element,
    pub parent: Option<Id>,
    pub children: Vec<Id>,
    pub place: Place,

    pub natural: Option<f64>,
    pub least: Option<f64>,
    pub needed_height: Option<f64>,
    /// Whether its children have their widths, and whether they have their heights and places.
    pub spread: bool,
    pub placed: bool,
    /// Whether something in it changed since the last layout, and whether that was the element itself.
    pub dirty: bool,
    pub changed: bool,
    /// Whether its parent depends on its baseline too, and not only on its size.
    pub baseline_used: bool,

    /// Its size along a row or column while that shares out its space, and whether that size can still change.
    pub size: f64,
    pub wanted: f64,
    pub open: bool,

    /// In a grid, the cells of its children, and how wide its columns are.
    pub cells: Option<Cells>,
    pub widths: Vec<f64>,
}

/// The elements of a layout. An engine keeps this for as long as it shows them, and calls [`layout`](Self::layout) on the
/// outermost one. Each remembers its sizes, so a change only redoes the elements that it affects.
#[derive(Default)]
pub struct LayoutTree {
    pub(crate) nodes: Vec<Node>,
    /// The elements that were deleted, whose numbers can be used again.
    deleted: Vec<Id>,
}

impl LayoutTree {
    pub fn new() -> Self {
        Self::default()
    }

    /// Makes an element that has no parent yet.
    pub fn add(&mut self, element: Element) -> Id {
        let node = Node {
            element,
            parent: None,
            children: Vec::new(),
            place: Place::default(),
            natural: None,
            least: None,
            needed_height: None,
            spread: false,
            placed: false,
            dirty: true,
            changed: true,
            baseline_used: false,
            size: 0.0,
            wanted: 0.0,
            open: false,
            cells: None,
            widths: Vec::new(),
        };
        if let Some(id) = self.deleted.pop() {
            self.nodes[id.0] = node;
            id
        } else {
            self.nodes.push(node);
            Id(self.nodes.len() - 1)
        }
    }

    pub fn append(&mut self, parent: Id, child: Id) {
        self.remove(child);
        self.insert(parent, self.children(parent).len(), child);
    }

    /// Takes the child out of the parent it has first, so `index` counts without it.
    pub fn insert(&mut self, parent: Id, index: usize, child: Id) {
        self.remove(child);
        self.nodes[parent.0].children.insert(index, child);
        self.nodes[child.0].parent = Some(parent);
        self.invalidate(parent);
    }

    /// Takes an element out of its parent. It can go into another one, or be deleted.
    pub fn remove(&mut self, child: Id) {
        if let Some(parent) = self.nodes[child.0].parent.take() {
            self.nodes[parent.0].children.retain(|&other| other != child);
            self.invalidate(parent);
        }
    }

    /// Takes an element out of its parent, and forgets it and everything in it.
    pub fn delete(&mut self, id: Id) {
        self.remove(id);
        for child in std::mem::take(&mut self.nodes[id.0].children) {
            self.nodes[child.0].parent = None;
            self.delete(child);
        }
        self.deleted.push(id);
    }

    pub fn element(&self, id: Id) -> &Element {
        &self.nodes[id.0].element
    }

    /// Changes the settings of an element.
    pub fn change(&mut self, id: Id, change: impl FnOnce(&mut Element)) {
        let before = self.element(id).clone();
        change(&mut self.nodes[id.0].element);
        if before != *self.element(id) {
            self.invalidate(id);
            if let Some(parent) = self.parent(id) {
                self.invalidate(parent);
            }
        }
    }

    /// Says that what an element measures is different now, such as its text.
    pub fn invalidate(&mut self, id: Id) {
        self.nodes[id.0].changed = true;
        let mut next = Some(id);
        while let Some(at) = next.filter(|at| !self.nodes[at.0].dirty) {
            self.nodes[at.0].dirty = true;
            next = self.parent(at);
        }
        if self.element(id).kind == Kind::GridRow {
            if let Some(grid) = self.parent(id) {
                self.invalidate(grid);
            }
        }
    }

    pub fn parent(&self, id: Id) -> Option<Id> {
        self.nodes[id.0].parent
    }

    pub fn children(&self, id: Id) -> &[Id] {
        &self.nodes[id.0].children
    }

    pub fn place(&self, id: Id) -> Place {
        self.nodes[id.0].place
    }

    /// How wide the outermost element would like to be, for an engine whose own layout is around it.
    pub fn natural_width(&mut self, root: Id, measure: &mut dyn Measure) -> f64 {
        let mut pass = Pass { nodes: &mut self.nodes, measure };
        pass.refresh(root);
        pass.natural_width(root)
    }

    /// How narrow the outermost element can get.
    pub fn least_width(&mut self, root: Id, measure: &mut dyn Measure) -> f64 {
        let mut pass = Pass { nodes: &mut self.nodes, measure };
        pass.refresh(root);
        pass.least_width(root)
    }

    /// Works out where everything goes in the space that an app gives the outermost element. Without a height, it is as
    /// tall as it needs to be. The space has to be finite. This does nothing if nothing changed since the last time.
    pub fn layout(&mut self, root: Id, width: f64, height: Option<f64>, measure: &mut dyn Measure) -> Size {
        let mut pass = Pass { nodes: &mut self.nodes, measure };
        pass.layout(root, width, height);
        let Place { width, height, .. } = self.place(root);
        Size { width, height }
    }
}
