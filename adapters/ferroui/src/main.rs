// PortableUI Graphics prototype adapter for FerroUI: reads the neutral JSON, builds FerroUI shapes, and
// animates on FerroUI's own animation-frame callback, with its manual test clock.
mod layout_trial;
mod portable_layout;

use ferroui_base::animation::SignedDuration;
use ferroui_base::media::imaging::{PngBitmapEncoderOptions, RenderTargetBitmap};
use ferroui_base::media::{
    immutable::ImmutableSolidColorBrush, Color, FontManagerOptions, FontWeight, PenLineCap, TextAlignment,
};
use ferroui_base::threading::Dispatcher;
use ferroui_base::utilities::SpringSolver;
use ferroui_base::{PixelSize, Ref, Vector, Visual};
use ferroui_controls::shapes::Arc;
use ferroui_controls::{AppBuilder, Application, Canvas, Control, TextBlock, Window};
use ferroui_fonts_inter::AppBuilderExtension;
use ferroui_headless::{
    FerroHeadlessPlatform, FerroHeadlessPlatformExtensions, FerroHeadlessPlatformOptions,
};
use ferroui_vello::{VelloApplicationExtensions, VelloOptions, VelloRenderingMode};
use serde_json::Value;
use std::{cell::{Cell, RefCell}, f64::consts::PI, path::Path, rc::Rc, time::Duration};

fn n(o: &Value, k: &str, d: f64) -> f64 {
    o[k].as_f64().unwrap_or(d)
}
fn hex(s: &str) -> [f64; 4] {
    let p = |i: usize| u8::from_str_radix(&s[i..i + 2], 16).unwrap() as f64 / 255.;
    [p(1), p(3), p(5), if s.len() == 9 { p(7) } else { 1. }]
}
fn brush(c: [f64; 4]) -> Rc<ImmutableSolidColorBrush> {
    let b = |x: f64| (x.clamp(0., 1.) * 255.).round() as u8;
    Rc::new(ImmutableSolidColorBrush::new(Color::from_argb(
        b(c[3]),
        b(c[0]),
        b(c[1]),
        b(c[2]),
    )))
}

struct Track {
    target: Vec<f64>,
    shown: Vec<f64>,
    speed: Vec<f64>,
    y0: Vec<f64>,
    v0: Vec<f64>,
    start: Option<f64>,
    delay: f64,
    active: bool,
    waiting: bool,
    timing: Value,
}
/// An element's timing for one group. A transition that leaves it out gets the default one.
fn timing(element: &Value, group: &str, fallback: &str) -> Value {
    match &element["transition"] {
        Value::Null => Value::Null,
        transition if transition[group].is_null() => serde_json::json!({ "type": fallback }),
        transition => transition[group].clone(),
    }
}
impl Track {
    fn new(v: Vec<f64>) -> Self {
        let z = vec![0.; v.len()];
        Track {
            target: v.clone(),
            shown: v,
            speed: z.clone(),
            y0: z.clone(),
            v0: z,
            start: None,
            delay: 0.,
            active: false,
            waiting: false,
            timing: Value::Null,
        }
    }
    /// Without a time, it starts with the next frame. Only a value at rest waits, and a new target doesn't make the
    /// wait longer. Without a delay, there is no transition, and a wait is over.
    fn retarget(&mut self, t: Vec<f64>, tm: Value, now: Option<f64>, delay: Option<f64>) {
        if t == self.target {
            return;
        }
        self.y0 = self.shown.iter().zip(&t).map(|(a, b)| a - b).collect();
        self.v0 = self.speed.clone();
        self.target = t;
        self.timing = tm;
        if !self.waiting || delay.is_none() {
            self.waiting = !self.active && delay > Some(0.);
            self.delay = delay.filter(|_| self.waiting).unwrap_or(0.);
            self.start = now.map(|now| now + self.delay);
        }
        self.active = true
    }
    fn tick(&mut self, now: f64) -> bool {
        if !self.active {
            return false;
        }
        let start = *self.start.get_or_insert(now + self.delay);
        if self.waiting && now < start {
            return true;
        }
        self.waiting = false;
        let t = now - start;
        let mut done = true;
        let tm = &self.timing;
        match tm["type"].as_str().unwrap_or("none") {
            // With a duration of 0, a spring or a tween changes at once.
            _ if tm["duration"].as_f64() == Some(0.) => {}
            "spring" => {
                let w = 2. * PI / n(tm, "duration", 400.);
                let z = 1. - n(tm, "bounce", 0.);
                for i in 0..self.target.len() {
                    let (y, v) = spring(w, z, self.y0[i], self.v0[i], t);
                    // Cross-check against FerroUI's own spring solver.
                    if self.y0[i] != 0. {
                        let own =
                            SpringSolver::from_natural_frequency(w, z, -self.v0[i] / self.y0[i]).solve(t);
                        let d = (self.target[i] + self.y0[i] * (1. - own) - self.target[i] - y).abs();
                        MAXD.with(|m| {
                            let mut m = m.borrow_mut();
                            *m = m.max(d)
                        })
                    }
                    self.shown[i] = self.target[i] + y;
                    self.speed[i] = v;
                    done &= y.abs() < 0.001 && v.abs() / w < 0.001
                }
            }
            "tween" => {
                let d = n(tm, "duration", 200.);
                let e = &tm["easing"];
                let p = bezier(
                    (t / d).min(1.),
                    n(e, "x1", 0.2),
                    n(e, "y1", 0.),
                    n(e, "x2", 0.),
                    n(e, "y2", 1.),
                );
                for i in 0..self.target.len() {
                    self.shown[i] = self.target[i] + self.y0[i] * (1. - p)
                }
                done = t >= d
            }
            _ => {}
        }
        if done {
            self.shown = self.target.clone();
            self.speed.fill(0.);
            self.active = false
        }
        self.active
    }
}
thread_local!(static MAXD: RefCell<f64> = const { RefCell::new(0.) });
fn spring(w: f64, z: f64, y0: f64, v0: f64, t: f64) -> (f64, f64) {
    if z >= 1. {
        let b = v0 + w * y0;
        let e = (-w * t).exp();
        return (e * (y0 + b * t), e * (b - w * (y0 + b * t)));
    }
    let wd = w * (1. - z * z).sqrt();
    let b = (v0 + z * w * y0) / wd;
    let e = (-z * w * t).exp();
    let (s, c) = (wd * t).sin_cos();
    (
        e * (y0 * c + b * s),
        e * ((b * wd - z * w * y0) * c - (y0 * wd + z * w * b) * s),
    )
}
fn bezier(x: f64, x1: f64, y1: f64, x2: f64, y2: f64) -> f64 {
    let f = |u: f64, a: f64, b: f64| 3. * (1. - u) * (1. - u) * u * a + 3. * (1. - u) * u * u * b + u * u * u;
    let (mut lo, mut hi) = (0., 1.);
    for _ in 0..50 {
        let m = (lo + hi) / 2.;
        if f(m, x1, x2) < x {
            lo = m
        } else {
            hi = m
        }
    }
    f((lo + hi) / 2., y1, y2)
}
fn to_lab(c: [f64; 4]) -> Vec<f64> {
    let l = |c: f64| {
        if c <= 0.04045 {
            c / 12.92
        } else {
            ((c + 0.055) / 1.055).powf(2.4)
        }
    };
    let (r, g, b, a) = (l(c[0]), l(c[1]), l(c[2]), c[3]);
    let l = (0.4122214708 * r + 0.5363325363 * g + 0.0514459929 * b).cbrt();
    let m = (0.2119034982 * r + 0.6806995451 * g + 0.1073969566 * b).cbrt();
    let s = (0.0883024619 * r + 0.2817188376 * g + 0.6299787005 * b).cbrt();
    vec![
        a * (0.2104542553 * l + 0.7936177850 * m - 0.0040720468 * s),
        a * (1.9779984951 * l - 2.4285922050 * m + 0.4505937099 * s),
        a * (0.0259040371 * l + 0.7827717662 * m - 0.8086757660 * s),
        a,
    ]
}
fn from_lab(v: &[f64]) -> [f64; 4] {
    let a = v[3];
    if a <= 0. {
        return [0.; 4];
    }
    let (l0, x, y) = (v[0] / a, v[1] / a, v[2] / a);
    let l = (l0 + 0.3963377774 * x + 0.2158037573 * y).powi(3);
    let m = (l0 - 0.1055613458 * x - 0.0638541728 * y).powi(3);
    let s = (l0 - 0.0894841775 * x - 1.2914855480 * y).powi(3);
    let g = |c: f64| {
        let c = c.clamp(0., 1.);
        if c <= 0.0031308 {
            c * 12.92
        } else {
            1.055 * c.powf(1. / 2.4) - 0.055
        }
    };
    [
        g(4.0767416621 * l - 3.3077115913 * m + 0.2309699292 * s),
        g(-1.2684380046 * l + 2.6097574011 * m - 0.3413193965 * s),
        g(-0.0041960863 * l - 0.7034186147 * m + 1.7076147010 * s),
        a,
    ]
}

enum Item {
    Arc(Ref<Arc>, Track, Track),
    Text(Ref<TextBlock>),
}
struct View {
    canvas: Ref<Canvas>,
    items: RefCell<Vec<Item>>,
    /// The time of the last frame, while something moves.
    now: Cell<Option<f64>>,
    window: Ref<Window>,
}
impl View {
    fn apply(self: &Rc<Self>, d: &Value) {
        let mut items = self.items.borrow_mut();
        let first = items.is_empty();
        let s = self.window.width() / n(&d["viewBox"], "width", 200.);
        for (i, o) in d["children"].as_array().unwrap().iter().enumerate() {
            match o["type"].as_str().unwrap() {
                "Arc" => {
                    let sw = n(o, "strokeWidth", 1.) * s;
                    let r = n(o, "r", 0.) * s;
                    let color = to_lab(hex(o["stroke"].as_str().unwrap()));
                    if first {
                        let a = Arc::new();
                        self.canvas.children().add(a.clone().upcast::<Control>());
                        items.push(Item::Arc(
                            a,
                            Track::new(vec![n(o, "sweepAngle", 0.)]),
                            Track::new(color.clone()),
                        ))
                    }
                    let Item::Arc(a, sweep, col) = &mut items[i] else {
                        panic!()
                    };
                    a.set_width(2. * r + sw);
                    a.set_height(2. * r + sw);
                    Canvas::set_left(a, n(o, "cx", 0.) * s - r - sw / 2.);
                    Canvas::set_top(a, n(o, "cy", 0.) * s - r - sw / 2.);
                    a.set_stroke_thickness(sw);
                    a.set_stroke_line_cap(match o["strokeLineCap"].as_str() {
                        Some("round") => PenLineCap::Round,
                        Some("square") => PenLineCap::Square,
                        _ => PenLineCap::Flat,
                    });
                    a.set_start_angle(n(o, "startAngle", 0.));
                    let transition = o.get("transition").filter(|it| !it.is_null());
                    let (now, delay) = (self.now.get(), transition.map(|it| n(it, "delay", 0.)));
                    sweep.retarget(vec![n(o, "sweepAngle", 0.)], timing(o, "movement", "spring"), now, delay);
                    col.retarget(color, timing(o, "appearance", "tween"), now, delay);
                }
                "TextLine" => {
                    if first {
                        let t = TextBlock::new();
                        self.canvas.children().add(t.clone().upcast::<Control>());
                        items.push(Item::Text(t))
                    }
                    let Item::Text(t) = &items[i] else { panic!() };
                    let size = n(o, "fontSize", 16.) * s;
                    t.set_text(o["text"].as_str());
                    t.set_font_size(size);
                    t.set_font_weight(FontWeight::SemiBold);
                    t.set_foreground(Some(brush(hex(o["fill"].as_str().unwrap()))));
                    t.set_width(200.);
                    t.set_text_alignment(TextAlignment::Center);
                    Canvas::set_left(t, n(o, "x", 0.) * s - 100.);
                    t.measure(ferroui_base::Size::new(200., 200.));
                    Canvas::set_top(t, n(o, "y", 0.) * s - t.baseline_offset_or(size));
                }
                x => panic!("{x}"),
            }
        }
        drop(items);
        self.show();
        self.schedule();
    }
    fn show(&self) {
        for i in self.items.borrow().iter() {
            if let Item::Arc(a, s, c) = i {
                a.set_sweep_angle(s.shown[0]);
                a.set_stroke(Some(brush(from_lab(&c.shown))))
            }
        }
    }
    fn schedule(self: &Rc<Self>) {
        let me = self.clone();
        self.window.request_animation_frame(move |t: SignedDuration| {
            // The callback carries real time; the test clock replaces it so results repeat.
            let t = FerroHeadlessPlatform::manual_time()
                .map_or(t.total_milliseconds(), |d| d.as_secs_f64() * 1000.);
            let mut busy = false;
            for i in me.items.borrow_mut().iter_mut() {
                if let Item::Arc(_, s, c) = i {
                    busy |= s.tick(t);
                    busy |= c.tick(t)
                }
            }
            me.now.set(busy.then_some(t));
            me.show();
            if busy {
                me.schedule()
            }
        })
    }
    /// Whether the value on screen is the expected one, for a JSON Pointer into the drawing. None if the adapter
    /// can't read it.
    fn shows(&self, pointer: &str, expected: &Value) -> Option<Result<(), String>> {
        let parts: Vec<&str> = pointer.splitn(4, '/').collect();
        let items = self.items.borrow();
        let Item::Arc(a, _, color) = &items[parts[2].parse::<usize>().unwrap()] else {
            return None;
        };
        let (shown, same) = match parts[3] {
            "sweepAngle" => {
                let shown = a.sweep_angle();
                (shown.to_string(), (shown - expected.as_f64()?).abs() <= 0.001)
            }
            "stroke" => {
                let shown = from_lab(&color.shown);
                let same = shown.iter().zip(hex(expected.as_str()?)).all(|(x, y)| (x - y).abs() <= 1.01 / 255.);
                (format!("{shown:?}"), same)
            }
            _ => return None,
        };
        Some(if same { Ok(()) } else { Err(shown) })
    }
    fn frame(&self, ms: f64) {
        tick(&self.window, ms);
    }
    fn save(&self, p: &str) {
        save(&self.window, p);
    }
}
/// Moves the test clock on, and draws a frame.
fn tick(window: &Window, ms: f64) {
    FerroHeadlessPlatform::advance_time(Duration::from_secs_f64(ms / 1000.));
    // After a frame that changed nothing on screen, FerroUI waits for a real-time timer before the next one, which
    // the test clock doesn't move. Asking for a frame here means each call draws one.
    window.request_animation_frame(|_| {});
    FerroHeadlessPlatform::force_render_timer_tick(1);
    Dispatcher::ui_thread().run_jobs(None);
}
fn save(window: &Ref<Window>, p: &str) {
    window.update_layout();
    let b = RenderTargetBitmap::with_dpi(PixelSize::new(window.width() as i32 * 2, window.height() as i32 * 2), Vector::new(192., 192.));
    let v: Ref<Visual> = window.clone().upcast();
    b.render(&v);
    b.save_to_file(p, &PngBitmapEncoderOptions::default().into())
        .unwrap();
}
trait Baseline {
    fn baseline_offset_or(&self, size: f64) -> f64;
}
impl Baseline for Ref<TextBlock> {
    fn baseline_offset_or(&self, size: f64) -> f64 {
        size * 0.96875
    }
} // Inter's ascent
fn make(low: &Value) -> Rc<View> {
    make_sized(low, 200., 200.)
}
fn make_sized(low: &Value, width: f64, height: f64) -> Rc<View> {
    let window = Window::new();
    window.set_width(width);
    window.set_height(height);
    window.set_background(Some(brush([1.; 4])));
    let canvas = Canvas::new();
    window.set_content(Some(Control::boxed(canvas.clone().upcast::<Control>())));
    let v = Rc::new(View {
        canvas,
        items: RefCell::default(),
        now: Cell::default(),
        window,
    });
    v.apply(low);
    v.window.show();
    v.frame(16.);
    v.frame(16.);
    v
}
fn load(path: &Path) -> Value {
    serde_json::from_str(&std::fs::read_to_string(path).unwrap()).unwrap()
}
/// What a test shows that differs from what it expects, or None if this adapter can't run it.
fn run_test(file: &Path) -> Option<Vec<String>> {
    let test = load(file);
    if test["reducedMotion"] == true {
        return None;
    }
    let sibling = |path: &Value| load(&file.parent().unwrap().join(path.as_str().unwrap()));
    let drawing = sibling(&test["canvas"]);
    let mut elements = drawing["children"].as_array().unwrap().iter();
    if !elements.all(|e| e["type"] == "Arc" || e["type"] == "TextLine") {
        return None;
    }
    let view = make(&drawing);
    let mut problems = vec![];
    let mut now = 0.;
    for step in test["steps"].as_array().unwrap() {
        let at = n(step, "at", 0.);
        if at > now {
            view.frame(at - now);
        }
        now = at;
        if !step["update"].is_null() {
            let was_moving = view.now.get().is_some();
            view.apply(&sibling(&step["update"]));
            // What was at rest starts with the next frame.
            if !was_moving {
                view.frame(0.);
            }
        }
        for (pointer, expected) in step["shows"].as_object().into_iter().flatten() {
            if let Err(shown) = view.shows(pointer, expected)? {
                problems.push(format!("{pointer} at {at} ms is {shown}, not {expected}"));
            }
        }
    }
    Some(problems)
}
fn main() {
    let a: Vec<String> = std::env::args().collect();
    FerroHeadlessPlatform::use_manual_time();
    AppBuilder::configure::<Application>()
        .with(Rc::new(FontManagerOptions {
            default_family_name: Some("fonts:Inter#Inter".into()),
            ..FontManagerOptions::default()
        }))
        .with_inter_font()
        .with(Rc::new(VelloOptions::with_rendering_mode(
            VelloRenderingMode::Cpu,
        )))
        .use_vello()
        .use_headless(FerroHeadlessPlatformOptions {
            use_headless_drawing: false,
            ..Default::default()
        })
        .setup_without_starting();
    match a[1].as_str() {
        // --still <drawing.json> <out.png>: draws one picture, at two pixels per unit.
        "--still" => {
            let d = load(Path::new(&a[2]));
            make_sized(&d, n(&d["viewBox"], "width", 200.), n(&d["viewBox"], "height", 200.)).save(&a[3]);
        }
        // --tests <folder>: runs the spec's tests. Exits with 1 if any fails.
        "--tests" => {
            let mut files: Vec<_> = std::fs::read_dir(&a[2]).unwrap().map(|f| f.unwrap().path()).collect();
            files.retain(|f| f.extension().is_some_and(|e| e == "json"));
            files.sort();
            let mut failed = false;
            for file in files {
                let problems = run_test(&file);
                let result = match &problems {
                    None => "skipped",
                    Some(p) if p.is_empty() => "passed",
                    _ => "FAILED",
                };
                println!("{result} {}", file.file_name().unwrap().to_string_lossy());
                for problem in problems.into_iter().flatten() {
                    println!("  {problem}");
                    failed = true;
                }
            }
            println!(
                "max difference from FerroUI's own SpringSolver: {:e}",
                MAXD.with(|m| *m.borrow())
            );
            std::process::exit(failed as i32);
        }
        // --layout <out folder>: compares the shared layout code with FerroUI's own panels.
        "--layout" => layout_trial::run(&a[2]),
        // <examples folder> <out folder>: draws the gauge at four moments while it rises.
        examples => {
            std::fs::create_dir_all(&a[2]).unwrap();
            let save = |v: &View, name: &str| v.save(&format!("{}/ferroui-{name}.png", a[2]));
            let v = make(&load(&Path::new(examples).join("gauge.json")));
            save(&v, "000-before");
            v.apply(&load(&Path::new(examples).join("gauge-90.json")));
            v.frame(16.);
            for t in (50..=1500).step_by(50) {
                v.frame(50.);
                if [100, 300, 1500].contains(&t) {
                    save(&v, &t.to_string());
                }
            }
        }
    }
}
