//! Compares PortableUI's shared layout code with FerroUI's own panels, on the same message card:
//!
//!   cargo run --release -- --layout [folder for pictures]
use crate::portable_layout::PortableLayout;
use crate::{brush, hex, save, tick};
use ferroui_base::input::{MouseButton, RawInputModifiers};
use ferroui_base::layout::{HorizontalAlignment, Layoutable, Orientation, VerticalAlignment};
use ferroui_base::media::{FontWeight, TextWrapping};
use ferroui_base::styling::{Selectors, Setter, Style, Styles};
use ferroui_base::{BoxedValue, CornerRadius, Point, Ref, Thickness, Vector, Visual};
use ferroui_controls::primitives::{ScrollBarVisibility, TemplatedControl};
use ferroui_controls::shapes::{Ellipse, Shape};
use ferroui_controls::templates::{IDataTemplate, IRecyclingDataTemplate, ITemplateWithParam};
use ferroui_controls::{
    box_item, Application, Border, Button, ColumnDefinitions, Control, Grid, ItemsSource, ListBox, ListBoxItem,
    ScrollViewer, StackPanel, TextBlock, ToggleSwitch, Window,
};
use ferroui_headless::HeadlessWindowExtensions;
use ferroui_themes_simple::SimpleTheme;
use portableui_layout::{Alignment, Element, Id, JustifyContent, Kind};
use std::any::Any;
use std::cell::{Cell, RefCell};
use std::collections::HashMap;
use std::rc::Rc;
use std::time::Instant;

const WIDTH: f64 = 400.0;

pub fn run(folder: &str) {
    std::fs::create_dir_all(folder).unwrap();
    Application::current().unwrap().styles().add(SimpleTheme::new().upcast::<Styles>());
    for portable in [false, true] {
        let list = stack(Orientation::Vertical, 8.0);
        for i in 0..6 {
            list.children().add(Card::new(portable, None, &Message::new(i)).view);
        }
        let window = show(&list.upcast(), 700.0);
        save(&window, &format!("{folder}/{}.png", name(portable)));
        window.close();
    }
    nested(folder);
    settings();
    screens();
    lists();
}

fn name(portable: bool) -> &'static str {
    if portable {
        "portable"
    } else {
        "ferroui"
    }
}

fn title(portable: bool) -> &'static str {
    if portable {
        "Shared code"
    } else {
        "FerroUI's panels"
    }
}

fn show(content: &Ref<Control>, height: f64) -> Ref<Window> {
    let window = Window::new();
    window.set_width(WIDTH);
    window.set_height(height);
    window.set_background(Some(brush([1.0; 4])));
    window.set_content(Some(Control::boxed(content.clone())));
    window.show();
    tick(&window, 16.0);
    tick(&window, 16.0);
    window
}

fn stack(orientation: Orientation, spacing: f64) -> Ref<StackPanel> {
    let stack = StackPanel::new();
    stack.set_orientation(orientation);
    stack.set_spacing(spacing);
    stack
}

fn grid(columns: &str, gap: f64, children: &[&Ref<Control>]) -> Ref<Control> {
    let grid = Grid::new();
    grid.set_column_definitions(ColumnDefinitions::parse(columns).unwrap());
    grid.set_column_spacing(gap);
    for (i, child) in children.iter().enumerate() {
        Grid::set_column(child, i as i32);
        grid.children().add((*child).clone());
    }
    grid.upcast()
}

// ---- The card

struct Message {
    name: String,
    time: String,
    text: String,
    tags: [&'static str; 2],
}

impl Message {
    fn new(i: usize) -> Self {
        let words: Vec<&str> =
            "the layout of a card like this one has to be the same in every engine whatever font size or screen it is on"
                .split(' ')
                .collect();
        let word = |at: usize| words[at % words.len()];
        let text: Vec<&str> = (i..i + 4 + i * 11 % 37).map(|at| word(at * 5)).collect();
        Message {
            name: format!("{} {}", word(i), word(i * 7)),
            time: format!("{}:{:02}", i % 24, i * 13 % 60),
            text: text.join(" "),
            tags: [word(i * 3), word(i * 11)],
        }
    }
}

/// A card with a picture, a name, a time, a text that wraps, and two tags: ten controls that show something.
struct Card {
    view: Ref<Control>,
    name: Ref<TextBlock>,
    time: Ref<TextBlock>,
    text: Ref<TextBlock>,
    tags: [Ref<TextBlock>; 2],
}

fn label(size: f64, weight: FontWeight) -> Ref<TextBlock> {
    let label = TextBlock::new();
    label.set_font_size(size);
    label.set_font_weight(weight);
    label.set_foreground(Some(brush(hex("#1b1f27"))));
    label
}

fn panel(radius: f64, color: &str) -> Ref<Border> {
    let border = Border::new();
    border.set_corner_radius(CornerRadius::uniform(radius));
    border.set_background(Some(brush(hex(color))));
    border
}

impl Card {
    /// With shared code, it is a layout of its own, or in the column of one that has more of them.
    fn new(portable: bool, around: Option<(&Ref<PortableLayout>, Id)>, message: &Message) -> Self {
        let panel_view = panel(12.0, "#f1f4f9");
        let avatar = Ellipse::new();
        avatar.set_value(Shape::fill_property(), Some(brush(hex("#4c6ef5"))));
        let name = label(16.0, FontWeight::SemiBold);
        let time = label(12.0, FontWeight::Normal);
        let text = label(14.0, FontWeight::Normal);
        text.set_text_wrapping(TextWrapping::WrapWithOverflow);
        let tags = [label(12.0, FontWeight::Normal), label(12.0, FontWeight::Normal)];
        let tag_panels = [panel(8.0, "#d7defc"), panel(8.0, "#d7defc")];

        let view = if portable {
            // Only what shows something is a control.
            let layout = around.map_or_else(PortableLayout::new, |(layout, _)| layout.clone());
            let padded = |kind, across, down| Element {
                padding_horizontal: across,
                padding_vertical: down,
                ..Element::new(kind)
            };
            let row = Element { gap: 12.0, align_items: Alignment::Start, ..padded(Kind::Row, 12.0, 12.0) };
            let row = layout.fill(row, &panel_view.upcast());
            let circle = Element { width: Some(40.0), height: Some(40.0), ..Element::new(Kind::Shape) };
            let circle = layout.fill(circle, &avatar.upcast());
            let [name, time, text] = [&name, &time, &text].map(|text| layout.text(text));
            let tags = [0, 1].map(|i| {
                let tag = layout.fill(padded(Kind::Box, 8.0, 3.0), &tag_panels[i].clone().upcast());
                (tag, layout.text(&tags[i]))
            });
            layout.change(|tree| {
                let column = tree.add(Element { gap: 6.0, grow: 1.0, ..Element::new(Kind::Column) });
                let heading = tree.add(Element {
                    gap: 8.0,
                    align_items: Alignment::Center,
                    justify_content: JustifyContent::SpaceBetween,
                    ..Element::new(Kind::Row)
                });
                let tag_row = tree.add(Element { gap: 6.0, ..Element::new(Kind::Row) });
                for (parent, child) in [
                    (heading, name),
                    (heading, time),
                    (tags[0].0, tags[0].1),
                    (tags[1].0, tags[1].1),
                    (tag_row, tags[0].0),
                    (tag_row, tags[1].0),
                    (column, heading),
                    (column, text),
                    (column, tag_row),
                    (row, circle),
                    (row, column),
                ] {
                    tree.append(parent, child);
                }
                if let Some((_, list)) = around {
                    tree.append(list, row);
                }
            });
            if around.is_none() {
                layout.set_root(row);
            }
            layout.upcast::<Control>()
        } else {
            avatar.set_width(40.0);
            avatar.set_height(40.0);
            avatar.set_vertical_alignment(VerticalAlignment::Top);
            name.set_vertical_alignment(VerticalAlignment::Center);
            time.set_vertical_alignment(VerticalAlignment::Center);
            let tag_row = stack(Orientation::Horizontal, 6.0);
            for (panel, text) in tag_panels.iter().zip(&tags) {
                panel.set_padding(Thickness::symmetric(8.0, 3.0));
                panel.set_child(Some(text.clone().upcast()));
                tag_row.children().add(panel.clone());
            }
            let column = stack(Orientation::Vertical, 6.0);
            column.children().add(grid("*,Auto", 8.0, &[&name.clone().upcast(), &time.clone().upcast()]));
            column.children().add(text.clone());
            column.children().add(tag_row);
            panel_view.set_padding(Thickness::uniform(12.0));
            panel_view.set_child(Some(grid("Auto,*", 12.0, &[&avatar.upcast(), &column.upcast()])));
            panel_view.upcast()
        };
        let card = Card { view, name, time, text, tags };
        card.show(message);
        card
    }

    fn show(&self, message: &Message) {
        self.name.set_text(Some(&message.name));
        self.time.set_text(Some(&message.time));
        self.text.set_text(Some(&message.text));
        self.tags[0].set_text(Some(message.tags[0]));
        self.tags[1].set_text(Some(message.tags[1]));
    }
}

// ---- FerroUI's controls in a shared layout, and a shared layout in FerroUI's grid

/// Settings, each with a text, a switch and a button, and below them a card beside another button.
struct Settings {
    view: Ref<Control>,
    texts: Vec<Ref<TextBlock>>,
    buttons: Vec<Ref<Button>>,
    cards: Vec<Card>,
}

fn button(text: &str) -> Ref<Button> {
    let button = Button::new();
    button.set_content(box_item(&text.to_string()));
    button
}

impl Settings {
    fn new(portable: bool, count: usize) -> Self {
        let layout = PortableLayout::new();
        let list = layout.change(|tree| tree.add(Element { gap: 10.0, ..Element::new(Kind::Column) }));
        layout.set_root(list);
        let column = stack(Orientation::Vertical, 10.0);
        let (mut texts, mut buttons, mut cards) = (Vec::new(), Vec::new(), Vec::new());
        for i in 0..count {
            let text = label(14.0, FontWeight::Normal);
            text.set_text(Some(&Message::new(i).text));
            text.set_text_wrapping(TextWrapping::WrapWithOverflow);
            let toggle: Ref<Control> = ToggleSwitch::new().upcast();
            let named = button(&format!("Button {i}"));
            let card = Card::new(portable, None, &Message::new(i));
            let below = grid("*,Auto", 10.0, &[&card.view, &button("More").upcast()]);
            if portable {
                let children = [layout.text(&text), layout.control(&toggle), layout.control(&named.clone().upcast())];
                let below = layout.control(&below);
                layout.change(|tree| {
                    let row = Element { gap: 10.0, align_items: Alignment::Center, ..Element::new(Kind::Row) };
                    let row = tree.add(row);
                    tree.change(children[0], |text| text.grow = 1.0);
                    children.into_iter().for_each(|child| tree.append(row, child));
                    tree.append(list, row);
                    tree.append(list, below);
                });
            } else {
                text.set_vertical_alignment(VerticalAlignment::Center);
                toggle.set_vertical_alignment(VerticalAlignment::Center);
                named.set_vertical_alignment(VerticalAlignment::Center);
                column.children().add(grid(
                    "*,Auto,Auto",
                    10.0,
                    &[&text.clone().upcast(), &toggle, &named.clone().upcast()],
                ));
                column.children().add(below);
            }
            texts.push(text);
            buttons.push(named);
            cards.push(card);
        }
        Settings { view: if portable { layout.upcast() } else { column.upcast() }, texts, buttons, cards }
    }
}

fn nested(folder: &str) {
    for portable in [false, true] {
        let settings = Settings::new(portable, 2);
        let window = show(&scrolled(&settings.view), 700.0);
        save(&window, &format!("{folder}/nested-{}-before.png", name(portable)));
        settings.buttons[0].set_content(box_item(&"A longer name".to_string()));
        settings.cards[0].text.set_text(Some(&Message::new(3).text));
        tick(&window, 16.0);
        save(&window, &format!("{folder}/nested-{}-after.png", name(portable)));

        // The second button moved down when the card above it grew.
        let taps = Rc::new(Cell::new(0));
        let count = taps.clone();
        let button = &settings.buttons[1];
        button.click(move |_, _| count.set(count.get() + 1));
        let size = button.bounds().size();
        let root: Ref<Visual> = window.clone().upcast();
        let middle = button.translate_point(Point::new(size.width / 2.0, size.height / 2.0), &root).unwrap();
        window.mouse_down(middle, MouseButton::Left, RawInputModifiers::NONE);
        window.mouse_up(middle, MouseButton::Left, RawInputModifiers::NONE);
        println!("{}: a button at {middle:?} was tapped {} time(s)", title(portable), taps.get());

        // Many changes in a row, which have to end up the same too.
        for i in 0..60 {
            let at = i % 2;
            match i * 7 % 5 {
                0 => settings.buttons[at].set_content(box_item(&"x".repeat(i % 20 + 1))),
                1 => settings.cards[at].text.set_text(Some(&Message::new(i).text)),
                2 => settings.cards[at].time.set_text(Some(&Message::new(i).name)),
                3 => settings.texts[at].set_text(Some(&Message::new(i * 3).text)),
                _ => window.set_width(WIDTH - (i * 13 % 90) as f64),
            }
            tick(&window, 16.0);
            if i % 20 == 19 {
                save(&window, &format!("{folder}/nested-{}-{}.png", name(portable), i + 1));
            }
        }
        window.close();
    }
}

fn scrolled(view: &Ref<Control>) -> Ref<Control> {
    let scroll = ScrollViewer::new();
    scroll.set_content(Some(Control::boxed(view.clone())));
    scroll.upcast()
}

// ---- Times of the layout alone, in a window

/// A window whose layout is timed. The view in it can get another width.
struct Timed {
    window: Ref<Window>,
    frame: Ref<Border>,
}

impl Timed {
    fn new() -> Self {
        let frame = Border::new();
        frame.set_width(WIDTH);
        frame.set_horizontal_alignment(HorizontalAlignment::Left);
        let window = show(&frame.clone().upcast(), 800.0);
        Timed { window, frame }
    }

    /// How long FerroUI takes to lay out what is new, in milliseconds.
    fn layout(&self) -> f64 {
        let start = Instant::now();
        self.window.update_layout();
        start.elapsed().as_secs_f64() * 1000.0
    }

    /// The median of the first layout of a new view.
    fn first(&self, count: usize, make: impl Fn() -> Ref<Control>) -> f64 {
        self.median(count, |_| {
            self.frame.set_child(None);
            self.window.update_layout();
            self.frame.set_child(Some(scrolled(&make())));
        })
    }

    fn median(&self, count: usize, change: impl Fn(usize)) -> f64 {
        let mut times: Vec<f64> = (0..count)
            .map(|i| {
                change(i);
                self.layout()
            })
            .collect();
        times.sort_by(f64::total_cmp);
        times[count / 2]
    }

    fn new_width(&self, count: usize) -> f64 {
        self.median(count, |i| self.frame.set_width(WIDTH - (i % 2 * 40) as f64))
    }
}

fn settings() {
    println!("\nLaying out 50 settings with FerroUI's controls, in milliseconds (the median)");
    println!("{:<52}{:>8}{:>10}{:>8}{:>11}", "", "first", "a button", "a card", "new width");
    for round in 0..2 {
        for portable in [false, true] {
            let timed = Timed::new();
            let first = timed.first(20, || Settings::new(portable, 50).view);
            let settings = Settings::new(portable, 50);
            timed.frame.set_child(Some(scrolled(&settings.view)));
            timed.layout();
            let button = timed.median(200, |i| {
                settings.buttons[i * 7 % 50].set_content(box_item(&format!("Button {i}")));
            });
            let card =
                timed.median(200, |i| settings.cards[i * 7 % 50].text.set_text(Some(&Message::new(200 + i).text)));
            let width = timed.new_width(40);
            timed.window.close();
            if round > 0 {
                println!("{:<52}{first:>8.1}{button:>10.3}{card:>8.3}{width:>11.2}", title(portable));
            }
        }
    }
}

#[derive(Clone, Copy, PartialEq)]
enum How {
    FerroUI,
    Cards,
    Screen,
}

fn screens() {
    println!("\nLaying out 100 cards, in milliseconds (the median)");
    println!("{:<52}{:>8}{:>9}{:>13}{:>11}", "", "first", "a digit", "a line more", "new width");
    let ways = [
        (How::FerroUI, "FerroUI's panels"),
        (How::Cards, "Shared code for each card, FerroUI's stack around"),
        (How::Screen, "Shared code for the whole screen"),
    ];
    for round in 0..2 {
        for (how, title) in ways {
            let timed = Timed::new();
            let first = timed.first(30, || screen(how).0);
            let (view, cards) = screen(how);
            timed.frame.set_child(Some(scrolled(&view)));
            timed.layout();
            let digit = timed.median(300, |i| cards[i * 7 % 100].time.set_text(Some(&format!("1:{}", 10 + i % 47))));
            let line = timed.median(300, |i| cards[i * 7 % 100].text.set_text(Some(&Message::new(i).text)));
            let width = timed.new_width(60);
            timed.window.close();
            if round > 0 {
                println!("{title:<52}{first:>8.2}{digit:>9.3}{line:>13.3}{width:>11.2}");
            }
        }
    }
}

fn screen(how: How) -> (Ref<Control>, Vec<Card>) {
    let layout = PortableLayout::new();
    let list = layout.change(|tree| tree.add(Element { gap: 8.0, ..Element::new(Kind::Column) }));
    layout.set_root(list);
    let column = stack(Orientation::Vertical, 8.0);
    let mut cards = Vec::new();
    for i in 0..100 {
        let around = (how == How::Screen).then_some((&layout, list));
        let card = Card::new(how != How::FerroUI, around, &Message::new(i));
        if how != How::Screen {
            column.children().add(card.view.clone());
        }
        cards.push(card);
    }
    (if how == How::Screen { layout.upcast() } else { column.upcast() }, cards)
}

// ---- A list of 1,000 cards of different heights, which FerroUI makes when they come on screen

/// Makes a card, or shows another message in one that went off screen.
struct CardTemplate {
    portable: bool,
    cards: RefCell<HashMap<*const Control, Card>>,
}

impl ITemplateWithParam<Option<BoxedValue>, Option<Ref<Control>>> for CardTemplate {
    fn build(&self, item: &Option<BoxedValue>) -> Option<Ref<Control>> {
        self.build_with_existing(item.as_ref(), None)
    }
}

impl IDataTemplate for CardTemplate {
    fn as_any(&self) -> Option<&dyn Any> {
        Some(self)
    }

    fn match_(&self, item: Option<&BoxedValue>) -> bool {
        item.is_some_and(|item| item.downcast_ref::<u32>().is_some())
    }

    fn as_recycling_data_template(&self) -> Option<&dyn IRecyclingDataTemplate> {
        Some(self)
    }
}

impl IRecyclingDataTemplate for CardTemplate {
    fn build_with_existing(&self, item: Option<&BoxedValue>, view: Option<Ref<Control>>) -> Option<Ref<Control>> {
        let message = Message::new(*item?.downcast_ref::<u32>()? as usize);
        let mut cards = self.cards.borrow_mut();
        if let Some(view) = view {
            if let Some(card) = cards.get(&(&*view as *const Control)) {
                card.show(&message);
                return Some(view);
            }
        }
        let card = Card::new(self.portable, None, &message);
        let view = card.view.clone();
        cards.insert(&*view, card);
        Some(view)
    }
}

fn lists() {
    println!("\nScrolling through 1,000 cards, in milliseconds");
    println!(
        "{:<20}{:>13}{:>10}{:>12}{:>15}{:>12}",
        "", "first layout", "a layout", "slowest 1%", "a whole frame", "cards made"
    );
    for round in 0..4 {
        for portable in [false, true] {
            let result = scroll(portable, if round == 0 { 10000.0 } else { f64::INFINITY });
            if round > 0 {
                println!("{:<20}{result}", title(portable));
            }
        }
    }
}

fn scroll(portable: bool, until: f64) -> String {
    let list = ListBox::new();
    let style = Style::new();
    style.set_selector(Some(Selectors::of_type::<ListBoxItem>()));
    style.setters().add(Setter::new(TemplatedControl::padding_property(), Thickness::uniform(0.0)));
    style.setters().add(Setter::new(Layoutable::margin_property(), Thickness::new(0.0, 0.0, 0.0, 8.0)));
    list.styles().add(style);
    list.set_value(ScrollViewer::horizontal_scroll_bar_visibility_property(), ScrollBarVisibility::Disabled);
    let template = Rc::new(CardTemplate { portable, cards: RefCell::default() });
    list.set_item_template(Some(template.clone()));
    list.set_items_source(Some(ItemsSource::from_values(0..1000u32)));

    let timed = Timed::new();
    timed.frame.set_child(Some(list.clone().upcast()));
    let first = timed.layout();
    tick(&timed.window, 16.0);
    let scroll = list.scroll().unwrap().downcast::<ScrollViewer>().unwrap();
    let (mut layouts, mut frames) = (Vec::new(), Vec::new());
    loop {
        let from = scroll.offset().y;
        if from + scroll.viewport().height >= scroll.extent().height.min(until) - 1.0 {
            break;
        }
        let start = Instant::now();
        scroll.set_offset(Vector::new(0.0, from + 60.0));
        layouts.push(timed.layout());
        tick(&timed.window, 16.0);
        frames.push(start.elapsed().as_secs_f64() * 1000.0);
    }
    timed.window.close();
    layouts.sort_by(f64::total_cmp);
    let average = |times: &[f64]| times.iter().sum::<f64>() / times.len() as f64;
    let slowest = layouts[layouts.len() * 99 / 100];
    let made = template.cards.borrow().len();
    format!("{first:>13.1}{:>10.3}{slowest:>12.2}{:>15.2}{made:>12}", average(&layouts), average(&frames))
}
