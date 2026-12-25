# Prototype adapters

These draw the gauge in [`../graphics/examples`](../graphics/examples) with DrawnUI and FerroUI, offscreen, and run the
spec's [tests](../graphics/tests). They are prototypes for trying out the spec, not something to build an app on. They cover only what the
gauge needs: `Arc`, `TextLine`, springs, tweens and color.

They work through each engine's public API. Neither engine was changed.

## Running the tests

Put the engine checkouts next to this repository, at the commits the trial used:

```sh
git clone https://github.com/DrawnUi/DrawnUi.Net && git -C DrawnUi.Net checkout 26ba96e
git clone https://github.com/wieslawsoltes/FerroUI && git -C FerroUI checkout cefafa5
```

Then, from this folder:

```sh
# DrawnUI (.NET 10). The last argument is a folder with Inter-Regular.ttf and Inter-SemiBold.ttf.
dotnet run --project drawnui -- --tests ../graphics/tests <font folder>

# FerroUI (Rust). The first build takes several minutes. Inter comes with FerroUI.
cargo run --manifest-path ferroui/Cargo.toml -- --tests ../graphics/tests
```

Both pass every test except `reduced-motion` and `points`, which they skip because they don't support them yet.

## Layout

Both adapters also try [the shared layout code](../site/src/content/docs/layout/shared-code.mdx) inside the engine:

| | The engine's control that uses it | The comparison with the engine's own layouts |
| --- | --- | --- |
| DrawnUI | [`PortableLayout.cs`](drawnui/PortableLayout.cs) | [`LayoutTrial.cs`](drawnui/LayoutTrial.cs) |
| FerroUI | [`portable_layout.rs`](ferroui/src/portable_layout.rs) | [`layout_trial.rs`](ferroui/src/layout_trial.rs) |

The comparison draws the same screens both ways, into a folder, and prints how long the layout takes:

```sh
dotnet run -c Release --project drawnui -- --layout out <font folder>
cargo run --release --manifest-path ferroui/Cargo.toml -- --layout out
```

## Drawing pictures

Other arguments draw pictures instead. DrawnUI still takes the font folder last.

| Arguments | What they draw |
| --- | --- |
| `../graphics/examples out` | The gauge at four moments while it rises, into `out/` |
| `--still <drawing.json> <out.png>` | One picture of any drawing, such as `../graphics/examples/arcs.json` |
