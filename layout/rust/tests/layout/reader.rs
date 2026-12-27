use portableui_layout::{Alignment, Element, GridLength, Id, JustifyContent, Kind, LayoutTree, Measure, Size};
use serde_json::Value;
use std::collections::HashMap;

/// Makes a layout from the JSON that an engine receives.
pub fn read(e: &Value, tree: &mut LayoutTree, texts: &mut TestTexts) -> Id {
    let kind = kind(e);
    let number = |name: &str| e[name].as_f64();
    let padding = number("padding").unwrap_or(0.0);
    let mut element = Element {
        width: number("width"),
        height: number("height").filter(|_| kind != Kind::GridRow),
        min_width: number("minWidth"),
        max_width: number("maxWidth"),
        min_height: number("minHeight"),
        max_height: number("maxHeight"),
        grow: number("grow").unwrap_or(0.0),
        align_self: alignment(&e["alignSelf"]),
        justify_self: alignment(&e["justifySelf"]),
        column_span: e["columnSpan"].as_u64().unwrap_or(1) as usize,
        row_span: e["rowSpan"].as_u64().unwrap_or(1) as usize,
        border_width: if e["border"].is_null() { 0.0 } else { number("borderWidth").unwrap_or(1.0) },
        padding_horizontal: number("paddingHorizontal").unwrap_or(padding),
        padding_vertical: number("paddingVertical").unwrap_or(padding),
        align_items: alignment(&e["alignItems"]).unwrap_or_default(),
        row_align_items: alignment(&e["alignItems"]),
        justify_items: alignment(&e["justifyItems"]).unwrap_or_default(),
        justify_content: justify_content(&e["justifyContent"]),
        wrap: e["wrap"].as_bool().unwrap_or(false),
        gap: number("gap").unwrap_or(0.0),
        column_gap: number("columnGap"),
        row_gap: number("rowGap"),
        min_column_width: number("minColumnWidth"),
        columns: e["columns"].as_array().map(|columns| columns.iter().map(length).collect()),
        row_height: if kind == Kind::GridRow { length(&e["height"]) } else { GridLength::Auto },
        view_box: e
            .get("viewBox")
            .map(|view| Size { width: view["width"].as_f64().unwrap(), height: view["height"].as_f64().unwrap() }),
        ..Element::new(kind)
    };
    if kind == Kind::Shape && e["type"] != "TextLine" {
        let (width, height) = shape_size(e);
        (element.width, element.height) = (Some(width), Some(height));
    }
    let id = tree.add(element);
    if e["text"].is_string() {
        texts.0.insert(id, TestText::new(e));
    }
    for (_, child) in contents(e) {
        let child = read(child, tree, texts);
        tree.append(id, child);
    }
    id
}

/// What a layout arranges in an element, with the JSON Pointer from one to the other.
pub fn contents(e: &Value) -> Vec<(String, &Value)> {
    match kind(e) {
        Kind::Box => e.get("child").map(|child| ("/child".to_string(), child)).into_iter().collect(),
        Kind::Row | Kind::Column | Kind::ZStack | Kind::Grid | Kind::GridRow => {
            let children = e["children"].as_array().into_iter().flatten().enumerate();
            children.map(|(i, child)| (format!("/children/{i}"), child)).collect()
        }
        _ => Vec::new(),
    }
}

fn kind(e: &Value) -> Kind {
    match e["type"].as_str().unwrap() {
        "Text" => Kind::Content,
        "Row" => Kind::Row,
        "Column" => Kind::Column,
        "Box" => Kind::Box,
        "ZStack" => Kind::ZStack,
        "Grid" => Kind::Grid,
        "GridRow" => Kind::GridRow,
        "Canvas" => Kind::Canvas,
        "Image" => Kind::Image,
        _ => Kind::Shape,
    }
}

/// The box around a shape, without its stroke. A percentage has nothing to count from in a layout.
fn shape_size(e: &Value) -> (f64, f64) {
    let get = |name: &str| e[name].as_f64().unwrap_or(0.0);
    match e["type"].as_str().unwrap() {
        "Rectangle" => (get("width"), get("height")),
        "Circle" | "Arc" => (get("r") * 2.0, get("r") * 2.0),
        "Sector" => (get("outerRadius") * 2.0, get("outerRadius") * 2.0),
        "Ellipse" => (get("rx") * 2.0, get("ry") * 2.0),
        "Line" => ((get("x2") - get("x1")).abs(), (get("y2") - get("y1")).abs()),
        other => panic!("These tests don't have a {other} in a layout."),
    }
}

fn alignment(value: &Value) -> Option<Alignment> {
    Some(match value.as_str()? {
        "stretch" => Alignment::Stretch,
        "start" => Alignment::Start,
        "center" => Alignment::Center,
        "end" => Alignment::End,
        "baseline" => Alignment::Baseline,
        other => panic!("{other} isn't an alignment."),
    })
}

fn justify_content(value: &Value) -> JustifyContent {
    match value.as_str().unwrap_or("start") {
        "start" => JustifyContent::Start,
        "center" => JustifyContent::Center,
        "end" => JustifyContent::End,
        "spaceBetween" => JustifyContent::SpaceBetween,
        "spaceAround" => JustifyContent::SpaceAround,
        "spaceEvenly" => JustifyContent::SpaceEvenly,
        other => panic!("{other} isn't a value of justifyContent."),
    }
}

fn length(value: &Value) -> GridLength {
    if let Some(units) = value.as_f64() {
        return GridLength::Units(units);
    }
    let text = value.as_str().unwrap_or("auto");
    if let Some(percent) = text.strip_suffix('%') {
        GridLength::Percent(percent.parse().unwrap())
    } else if let Some(share) = text.strip_suffix("fr") {
        GridLength::Fr(share.parse().unwrap())
    } else {
        assert_eq!(text, "auto");
        GridLength::Auto
    }
}

/// Text in the made-up font that layout/tests/README.md describes.
pub struct TestText {
    pub text: String,
    font_size: f64,
    line_height: f64,
    max_lines: usize,
    wraps: bool,
}

impl TestText {
    fn new(e: &Value) -> Self {
        TestText {
            text: e["text"].as_str().unwrap().to_string(),
            font_size: e["fontSize"].as_f64().unwrap_or(16.0),
            line_height: e["lineHeight"].as_f64().unwrap_or(1.5),
            max_lines: e["maxLines"].as_u64().map_or(usize::MAX, |lines| lines as usize),
            wraps: e["type"] == "Text",
        }
    }

    fn letter(&self) -> f64 {
        self.font_size / 2.0
    }

    /// The number of letters of each word, between line breaks that are in the text.
    fn paragraphs(&self) -> Vec<Vec<usize>> {
        let words = |text: &str| text.split(' ').map(|word| word.chars().count()).collect();
        if self.wraps {
            self.text.split('\n').map(words).collect()
        } else {
            vec![words(&self.text.replace('\n', " "))]
        }
    }

    fn measure(&self, width: f64) -> Size {
        // Sums are rounded, so a line may be a hair too long.
        let space = width + 1e-6;
        let fits = |letters: usize| !self.wraps || letters as f64 * self.letter() <= space;
        // How many letters each line has.
        let mut lines = Vec::new();
        for words in self.paragraphs() {
            let mut used = 0;
            for (i, word) in words.into_iter().enumerate() {
                used += if i > 0 { 1 } else { 0 };
                // Only a word starts a line. The spaces before it stay on the last one, whether they fit or not.
                if word == 0 || used > 0 && fits(used + word) {
                    used += word;
                    continue;
                }
                if used > 0 {
                    lines.push(used);
                }
                // A word that is too long for a whole line is broken inside, but no line is empty.
                used = word;
                while used > 1 && !fits(used) {
                    let most = ((space / self.letter()).floor() as usize).max(1);
                    lines.push(most);
                    used -= most;
                }
            }
            lines.push(used);
        }
        Size {
            width: *lines.iter().max().unwrap() as f64 * self.letter(),
            height: lines.len().min(self.max_lines) as f64 * self.font_size * self.line_height,
        }
    }
}

#[derive(Default)]
pub struct TestTexts(pub HashMap<Id, TestText>);

impl Measure for TestTexts {
    fn measure(&mut self, id: Id, width: f64) -> Size {
        // An image or a shape without a size has none.
        self.0.get(&id).map_or(Size::default(), |text| text.measure(width))
    }

    fn least_width(&mut self, id: Id) -> f64 {
        let text = &self.0[&id];
        text.paragraphs().into_iter().flatten().max().unwrap() as f64 * text.letter()
    }

    fn baseline(&mut self, id: Id, _width: f64) -> Option<f64> {
        self.0.get(&id).map(|text| text.font_size * (text.line_height / 2.0 + 0.3))
    }
}
