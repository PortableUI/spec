# Prototype adapters

These draw the gauge in [`../examples`](../examples) with DrawnUI and FerroUI, offscreen, and print the arc's angle at
several moments. They are prototypes for trying out the spec, not something to build an app on. They cover only what the
gauge needs: `Arc`, `TextLine`, springs, tweens and color.

They work through each engine's public API. Neither engine was changed.

## Running them

Put the engine checkouts next to this repository, at the commits the trial used:

```sh
git clone https://github.com/DrawnUi/DrawnUi.Net && git -C DrawnUi.Net checkout 26ba96e
git clone https://github.com/wieslawsoltes/FerroUI && git -C FerroUI checkout cefafa5
```

Then, from this folder:

```sh
# DrawnUI (.NET 10). The last argument is a folder with Inter-Regular.ttf and Inter-SemiBold.ttf.
dotnet run --project drawnui -- ../examples out <font folder>

# FerroUI (Rust). The first build takes several minutes. Inter comes with FerroUI.
cargo run --manifest-path ferroui/Cargo.toml -- ../examples out
```

Pictures are written to `out/`. To draw one picture of any other drawing, such as `../examples/arcs.json`, pass
`--still <drawing.json> <out.png>` in place of the two folders. DrawnUI still takes the font folder last.
