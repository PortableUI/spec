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

[`drawnui/PortableLayout.cs`](drawnui/PortableLayout.cs) is a DrawnUI control that uses [the shared layout code](../layout/csharp).
[`drawnui/LayoutTrial.cs`](drawnui/LayoutTrial.cs) compares it with DrawnUI's own layouts. It draws the same screens with
both, into a folder, and prints how long they take:

```sh
dotnet run -c Release --project drawnui -- --layout out <font folder>
```

## Drawing pictures

Other arguments draw pictures instead. DrawnUI still takes the font folder last.

| Arguments | What they draw |
| --- | --- |
| `../graphics/examples out` | The gauge at four moments while it rises, into `out/` |
| `--still <drawing.json> <out.png>` | One picture of any drawing, such as `../graphics/examples/arcs.json` |
