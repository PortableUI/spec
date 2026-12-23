---
title: Engines
description: What supporting PortableUI Graphics means, and how DrawnUI and FerroUI do so far.
---

## What support means

An engine supports PortableUI Graphics when it passes
[its tests](https://github.com/PortableUI/spec/tree/main/graphics/tests). They compare numbers, not pixels: each one
loads a drawing, sends an update, moves a test clock forward and checks the values shown. So an engine needs two hooks
for testing, one to move the clock and one to read a shown value.

The first tests cover springs, interruption, lists of points, color mixing and reduced motion. Stretching, `enter`,
`exit` and gradients don't have tests yet.

An engine can run NX itself, or read plain JSON that follows
[a JSON Schema](https://github.com/PortableUI/spec/blob/main/graphics/schema.json) made from the NX. How the data gets
there is left open. An app might pass whole drawings, send only changes, or call the engine directly.

## First trial

**DrawnUI and FerroUI both drew the gauge from the same data, and moved it through the same values.** A small
[prototype adapter](https://github.com/PortableUI/spec/tree/main/adapters) for each engine reads the JSON and uses the
engine's public API. Neither engine was changed.

![The gauge at four moments, drawn by DrawnUI in the top row and FerroUI in the bottom row. The two rows look the same](../../assets/engines/gauge.png)

The level rises from 25% to 90%, using the spring in the [gauge example](/drawing/#an-example). These are the
sweep angles in degrees:

| Time | Formula | DrawnUI | FerroUI |
| --- | --- | --- | --- |
| 50 ms | 91.756 | 91.756 | 91.756 |
| 100 ms | 135.612 | 135.612 | 135.612 |
| 200 ms | 205.508 | 205.508 | 205.508 |
| 300 ms | 235.356 | 235.356 | 235.356 |
| 500 ms | 244.057 | 244.057 | 244.057 |

Both also pass the
[interruption test](https://github.com/PortableUI/spec/blob/main/graphics/tests/spring-interrupted.json). Sent back to
25% after 100 ms, the arc keeps rising to about 152 degrees, then turns around.

### What the trial does and doesn't show

- **The adapters do the animation math.** Each runs the spring formula and color mixing on its engine's frame
  callbacks. FerroUI's own spring solver gave the same numbers. DrawnUI's own single-number spring uses stronger
  damping, so it wasn't used.
- **The gauge is a small part of the spec.** The trial covers `Arc`, `TextLine`, springs, tweens and color. Other
  shapes, gradients, `enter`, `exit` and reduced motion are untested.
- **It ran offscreen, with a test clock.** Smoothness and speed on a real screen weren't measured.
- **Text needs care.** Both adapters had to be given the same font file, and place the baseline themselves.

## How the types map

This comes from the trial and from reading the source
([DrawnUI for .NET](https://github.com/DrawnUi/DrawnUi.Net/tree/26ba96e),
[FerroUI](https://github.com/wieslawsoltes/FerroUI/tree/cefafa5)). Corrections from the maintainers are welcome.
Most of the definition has a close match in both.

| PortableUI | DrawnUI | FerroUI | Gap to close |
| --- | --- | --- | --- |
| `Drawing` | `SkiaLayer` | `Canvas` in a `Viewbox` | DrawnUI's adapter scales the coordinates |
| [`Arc`](/shapes/arc/) | `SkiaShape` of type `Arc` | `Arc` | None found |
| [`Sector`](/shapes/sector/) | None found | `Sector`, with no inner radius | A path, built again when an angle changes |
| [`Polyline`](/shapes/polyline/), [`Polygon`](/shapes/polygon/) | `SkiaShape` of type `Line` or `Polygon` | The same names | No fill rule found in DrawnUI |
| `strokeLineJoin`, `strokeMiterLimit`, `strokeDashOffset` | The join follows the cap. No limit or offset found | The same names, nearly | Three settings in DrawnUI |
| `conicGradient` | `Sweep` | `ConicGradientBrush` | None found |
| `shadows` | A list of `SkiaShadow` | `DropShadowEffect`, one for each element, or a list on a `Border` | Several shadows in FerroUI. The two blur by different amounts |
| `clip` | `ClipWith`, another control | `Clip`, a geometry | The adapter turns a shape into a geometry for FerroUI |
| [`Rectangle`](/shapes/rectangle/) that stretches | `SkiaShape` set to fill | `Rectangle` in a `Panel` | The adapter turns `x` and `y` into margins, allowing for the stroke width |
| Start on a property change | Animations are started by calls | Implicit animations exist for composition visuals | One new layer, as in the trial adapters |
| Color mixing in OKLab | To check | Has an ARGB mixer | The adapter does it |
| Reduced motion | No support found | Reads the system setting | DrawnUI needs the setting |
