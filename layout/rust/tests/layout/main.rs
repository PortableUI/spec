//! Without arguments, runs the tests in layout/tests. With "-", runs tests from the standard input, one on each line,
//! which is what layout/random.mjs writes.

mod change;
mod reader;

use change::Random;
use portableui_layout::{Id, LayoutTree, Place};
use reader::{contents, TestTexts};
use serde_json::Value;
use std::{fs, io, path::Path, process::ExitCode};

fn main() -> ExitCode {
    let mut problems = Vec::new();
    let mut count = 0;
    if std::env::args().any(|arg| arg == "-") {
        for line in io::stdin().lines() {
            count += 1;
            let test: Value = serde_json::from_str(&line.unwrap()).unwrap();
            let result = run(&test).and_then(|()| run_changes(&test, count));
            problems.extend(result.err().map(|problem| format!("line {count}: {problem}\n{test}")));
        }
    } else {
        let folder = Path::new(env!("CARGO_MANIFEST_DIR")).join("../tests");
        let mut files: Vec<_> = fs::read_dir(folder).unwrap().map(|entry| entry.unwrap().path()).collect();
        files.retain(|file| file.extension().is_some_and(|extension| extension == "json"));
        files.sort();
        for file in files {
            count += 1;
            let test: Value = serde_json::from_str(&fs::read_to_string(&file).unwrap()).unwrap();
            problems.extend(run(&test).err().map(|problem| format!("{}: {problem}", file.display())));
        }
    }
    for problem in problems.iter().take(5) {
        println!("{problem}");
    }
    println!("{} of {count} passed", count - problems.len() as u64);
    if problems.is_empty() && count > 0 {
        ExitCode::SUCCESS
    } else {
        ExitCode::FAILURE
    }
}

/// A layout with the texts that are in it.
struct Layout {
    tree: LayoutTree,
    texts: TestTexts,
    root: Id,
}

impl Layout {
    fn new(test: &Value) -> Self {
        let (mut tree, mut texts) = (LayoutTree::new(), TestTexts::default());
        let root = reader::read(&test["element"], &mut tree, &mut texts);
        Layout { tree, texts, root }
    }

    fn run(&mut self, (width, height): (f64, Option<f64>)) {
        self.tree.layout(self.root, width, height, &mut self.texts);
    }
}

fn space(test: &Value) -> (f64, Option<f64>) {
    (test["width"].as_f64().unwrap(), test["height"].as_f64())
}

fn run(test: &Value) -> Result<(), String> {
    let mut layout = Layout::new(test);
    layout.run(space(test));
    for (path, expected) in test["places"].as_object().unwrap() {
        let (mut element, mut id, mut rest) = (&test["element"], layout.root, path.as_str());
        let mut actual = layout.tree.place(id);
        while !rest.is_empty() {
            let steps = contents(element);
            let (i, (step, child)) = steps
                .iter()
                .enumerate()
                .find(|(_, (step, _))| {
                    rest.strip_prefix(step.as_str()).is_some_and(|r| r.is_empty() || r.starts_with('/'))
                })
                .unwrap();
            (element, id, rest) = (child, layout.tree.children(id)[i], &rest[step.len()..]);
            let place = layout.tree.place(id);
            actual = Place { x: actual.x + place.x, y: actual.y + place.y, ..place };
        }
        let number = |i: usize| expected[i].as_f64().unwrap();
        if differ(actual, Place { x: number(0), y: number(1), width: number(2), height: number(3) }) {
            return Err(format!("{path} is at {actual:?}, not {expected}"));
        }
    }
    Ok(())
}

/// Changes a layout and its space again and again. Each time, it has to come out as if it had been like that from the start.
fn run_changes(test: &Value, seed: u64) -> Result<(), String> {
    let mut kept = Layout::new(test);
    kept.run(space(test));
    for count in 1..=8 {
        let random = &mut Random::new(seed, count);
        change::once(&mut kept, random);
        let mut fresh = Layout::new(test);
        for earlier in 1..=count {
            change::once(&mut fresh, &mut Random::new(seed, earlier));
        }
        let (mut width, mut height) = space(test);
        if random.below(3) == 0 {
            width = 50.0 + random.below(350) as f64;
        }
        if random.below(3) == 0 {
            height = Some(50.0 + random.below(350) as f64);
        }
        kept.run((width, height));
        fresh.run((width, height));
        compare(&kept, kept.root, &fresh, fresh.root).map_err(|problem| format!("after {count} changes, {problem}"))?;
    }
    Ok(())
}

fn compare(kept: &Layout, a: Id, fresh: &Layout, b: Id) -> Result<(), String> {
    let (actual, expected) = (kept.tree.place(a), fresh.tree.place(b));
    if differ(actual, expected) {
        return Err(format!("a {:?} is at {actual:?}, not {expected:?}", kept.tree.element(a).kind));
    }
    let children = kept.tree.children(a).iter().zip(fresh.tree.children(b));
    children.into_iter().try_for_each(|(&a, &b)| compare(kept, a, fresh, b))
}

fn differ(a: Place, b: Place) -> bool {
    let near = |a: f64, b: f64| (a - b).abs() <= 0.001;
    !(near(a.x, b.x) && near(a.y, b.y) && near(a.width, b.width) && near(a.height, b.height))
}
