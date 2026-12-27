# PortableUI Layout for Rust

[The sizing rules](../../site/src/content/docs/layout/sizing-rules.mdx) as code, for an engine to use. It has no
dependencies and no unsafe code.

- **`LayoutTree`** has the elements. An engine keeps one, changes what changes, and calls `layout` on the outermost element.
- **`Measure`** is what the engine provides, for its texts and its own controls.

```rust
let mut tree = LayoutTree::new();
let row = tree.add(Element { gap: 8.0, padding_horizontal: 12.0, padding_vertical: 12.0, ..Element::new(Kind::Row) });
let icon = tree.add(Element { width: Some(24.0), height: Some(24.0), ..Element::new(Kind::Shape) });
let text = tree.add(Element { grow: 1.0, ..Element::new(Kind::Content) });
tree.append(row, icon);
tree.append(row, text);

tree.layout(row, 300.0, None, &mut labels);
let place = tree.place(text); // From the top left of the row.

labels.set_text(text, "Something else");
tree.invalidate(text);
tree.layout(row, 300.0, None, &mut labels); // Only redoes what this changed.
```

A `Canvas` has a size here, but its children don't take part. They have places of their own.

## Tests

These run [the tests of Layout](../tests), and compare random layouts with
[the TypeScript code](../../renderer/src/layout.ts). They also change each random layout several times, which has to give the
same result as starting over. From the top of the repository:

```sh
cargo test --manifest-path layout/rust/Cargo.toml
node layout/random.mjs 5000 | cargo test --manifest-path layout/rust/Cargo.toml -- -
```
