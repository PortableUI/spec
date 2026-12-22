# PortableUI Graphics: draft spec

**PortableUI Graphics is one small definition of a live 2D drawing that several engines can show.** A program describes
shapes and changes their values. The engine draws them and animates each change. An engine keeps its own API and
supports this as an extra way in.

It covers shapes, paint, transforms and animation. It leaves out layout, controls, text editing and anything about how
an engine works inside.

This is a draft, written to be changed. The most useful feedback answers three questions:

1. What here would be painful or wrong in your engine?
2. Which [open decisions](#open-decisions) do you feel strongly about?
3. What is missing that you would need before trying it?

**Files**

| File | What it is |
| --- | --- |
| [`portableui-graphics.schema.json`](portableui-graphics.schema.json) | What an engine receives, as JSON Schema 2020-12 |
| [`examples/`](examples) | The gauge as an engine receives it, at 25% and 90%, and a set of test arcs |
| [`nx/`](nx) | The same definition, and the gauge, in NX (0.14.0). The schema is generated from it |
| [`adapters/`](adapters) | Prototype adapters for DrawnUI and FerroUI |

### Why not SVG or Lottie?

| Format | What it is for |
| --- | --- |
| SVG | Describes a picture. Animation usually comes from CSS or scripts, which need a browser |
| Lottie | Plays an animation that a designer recorded in advance |
| PortableUI Graphics | A drawing that a program keeps updating, where the engine animates each change |

A gauge that follows live data shows the difference. The program sends a new angle, and the arc moves there smoothly,
even if the value changes again halfway. Where this draft overlaps with SVG, it uses SVG's names and geometry.

## An example

This gauge shows how full a tank is. Here it is in NX, one way to write a drawing:

```nx
component <Gauge value: float64 where in 0.0..=1.0 label: string /> = {
  <Drawing viewWidth=200 viewHeight=200 accessibility=<Accessibility label="Tank level" description={label} />>
    <Arc cx=100 cy=100 radius=80 startAngle=135 sweepAngle=270
      stroke=<Stroke paint=<Paint.color color=#e5e7eb /> width=16 cap=round />
    />
    <Arc cx=100 cy=100 radius=80 startAngle=135 sweepAngle={value * 270.0}
      stroke=<Stroke paint=<Paint.color color={if value > 0.8 { #dc2626 } else { #2563eb }} /> width=16 cap=round />
      transition=<Transition movement=<Timing.spring duration=500 bounce=0.15 /> />
    />
    <TextLine x=100 y=112 size=36 weight=600 anchor=middle fill=<Paint.color color=#111827 />>{label}</TextLine>
  </Drawing>
}
```

An engine never sees that source. It receives plain data, which any language could produce. This is the moving arc
at 25%:

```json
{
  "type": "Arc",
  "cx": 100,
  "cy": 100,
  "radius": 80,
  "startAngle": 135,
  "sweepAngle": 67.5,
  "stroke": {
    "paint": { "type": "color", "color": "#2563eb" },
    "width": 16,
    "cap": "round"
  },
  "transition": {
    "movement": { "type": "spring", "duration": 500, "bounce": 0.15 }
  }
}
```

When the level rises to 90%, the program sends a sweep angle of 243, the color red and the new label. The arc springs
to its new angle, its color fades from blue to red, and the label changes at once.

## Drawing

A `Drawing` is the whole picture, and holds the elements below. It works in one of two ways:

- **With `viewWidth` and `viewHeight`,** it has its own coordinates. They scale to fit the space available and stay
  centered.
- **Without them,** coordinates are logical units from the top-left corner, and the drawing fills the space it is given.

Elements sit at exact coordinates. Later ones are drawn on top.

| Element | Geometry |
| --- | --- |
| `Rectangle` | `x`, `y`, `width`, `height`, `cornerRadius` |
| `Circle` | `cx`, `cy`, `radius` |
| `Line` | `x1`, `y1`, `x2`, `y2` |
| `Arc` | `cx`, `cy`, `radius`, `startAngle`, `sweepAngle` |
| `Path` | `data`, in SVG path syntax |
| `TextLine` | `x`, `y` (the baseline), `size`, `weight`, `family`, `anchor`, `text` |
| `Group` | Children that share an opacity, transform and animation |

Every element can also have:

| Property | Meaning |
| --- | --- |
| `opacity` | 0 to 1, applied to the element and its children as a whole |
| `transform` | Move, scale or rotate, about the drawing's origin or a given point for rotation |
| `accessibility` | A name, a description, or `hidden` for decoration |
| `key` | Identifies the element when siblings are added, removed or reordered. Without one, position decides |
| `transition`, `enter`, `exit` | How changes, arrival and removal animate |

### Paint

Shapes take a `fill` and a `stroke`. Neither is drawn unless given. This differs from SVG, where a missing fill means
black.

- **Paint** is a color, a linear gradient or a radial gradient.
- **Colors** are sRGB with transparency, written `#rrggbb` or `#rrggbbaa`.
- **Gradient coordinates** run from 0 to 1 across the box being painted, as in SVG. Setting `units` to `drawing` uses
  the shape's own coordinates instead.
- **A stroke** has a paint, `width`, `cap` and `join`, and is centered on the shape's edge.

### Arcs and angles

Angles are clockwise degrees, starting at 3 o'clock. `Arc` is a shape of its own, not a path, so an engine can animate
its angles. An engine that receives only path text can't tell which part is the angle, and the gauge would jump.

### Stretching

A `Rectangle` without a `width` spans the drawing, leaving the same space on the right as `x` leaves on the left.
`height` and `y` work the same way. So `x=2 y=2` insets it by 2 on every side. This lets one drawing fit behind content
of any size. Other shapes don't stretch yet.

## Animation

**The program says where things should be, and the engine moves them there.** There are no start, stop or per-frame
calls.

An element without a `transition` changes at once. With one, its changes fall into two groups:

| Setting | Applies to | Default |
| --- | --- | --- |
| `movement` | Position, size, angles and transforms | A 400 ms spring with no bounce |
| `appearance` | Opacity, colors and paint | A 200 ms fade |
| `delay` | Both, for a value at rest | 0 |

Each group uses one of three timings: `spring` with a `duration` and `bounce`, `tween` with a `duration` and `easing`,
or `none`.

`enter` says where an element comes from when it appears, and `exit` where it goes when removed. Each can set an
opacity, an offset and a scale about the element's center.

### Rules

- **Together:** all changes in one update start on the same frame.
- **Interruption:** a new target starts from the value on screen. A spring keeps its current speed, and a tween starts
  over.
- **Same target again:** nothing restarts.
- **Exit:** the engine keeps a picture of the removed element until its exit ends. The picture ignores input and is
  hidden from screen readers.
- **Reduced motion:** when the system asks for it, movement jumps to its target and appearance still fades. The engine
  does this without help from the program.

### Spring formula

Engines use the formula rather than stepping frame by frame, so the frame rate can't change the result. With mass 1:

```math
\omega = \frac{2\pi}{duration}, \qquad \zeta = 1 - bounce, \qquad \omega_d = \omega\sqrt{1-\zeta^2}
```

With `y₀` as the starting distance from the target and `v₀` as the starting speed, the distance after time `t` is:

```math
y(t) = e^{-\zeta\omega t}\left(y_0\cos(\omega_d t) + \frac{v_0 + \zeta\omega y_0}{\omega_d}\sin(\omega_d t)\right)
```

With no bounce it becomes:

```math
y(t) = e^{-\omega t}\left(y_0 + (v_0 + \omega y_0)\,t\right)
```

### Mixing values

| Value | How it moves |
| --- | --- |
| Numbers, positions, angles | Each number separately, with its own speed |
| Colors | In OKLab, with premultiplied alpha |
| Gradients | Stop by stop, if both have the same kind and number of stops; otherwise jump |
| Transform lists | Step by step, if both have the same steps in the same order; otherwise jump |
| Text, path data and other choices | Jump |

A bouncing value can overshoot. If that takes it outside what a property allows, the engine draws the nearest allowed
value.

## First trial in two engines

**DrawnUI and FerroUI both drew the gauge from the same data, and moved it through the same values.** A small
[prototype adapter](adapters) for each engine reads the JSON and uses the engine's public API. Neither engine was
changed.

![The gauge at four moments, drawn by DrawnUI in the top row and FerroUI in the bottom row. The two rows look the same](images/gauge-both-engines.png)

The level rises from 25% to 90%, using the spring in the example above. These are the sweep angles in degrees:

| Time | Formula | DrawnUI | FerroUI |
| --- | --- | --- | --- |
| 50 ms | 91.756 | 91.756 | 91.756 |
| 100 ms | 135.612 | 135.612 | 135.612 |
| 200 ms | 205.508 | 205.508 | 205.508 |
| 300 ms | 235.356 | 235.356 | 235.356 |
| 500 ms | 244.057 | 244.057 | 244.057 |

Both also passed the interruption test. Sent back to 25% after 100 ms, the arc keeps rising to about 152 degrees, then
turns around.

### What the trial does and doesn't show

- **The adapters do the animation math.** Each runs the spring formula and color mixing on its engine's frame
  callbacks. FerroUI's own spring solver gave the same numbers. DrawnUI's own single-number spring uses stronger
  damping, so it wasn't used.
- **The gauge is a small part of the spec.** The trial covers `Arc`, `TextLine`, springs, tweens and color. Other
  shapes, gradients, `enter`, `exit` and reduced motion are untested.
- **It ran offscreen, with a test clock.** Smoothness and speed on a real screen weren't measured.
- **Text needs care.** Both adapters had to be given the same font file, and place the baseline themselves.

## How it maps to the engines

This comes from the trial and from reading the source on December 21, 2026
([DrawnUI for .NET](https://github.com/DrawnUi/DrawnUi.Net/tree/26ba96e),
[FerroUI](https://github.com/wieslawsoltes/FerroUI/tree/cefafa5)). Corrections from the maintainers are welcome.

| PortableUI | DrawnUI | FerroUI | Gap to close |
| --- | --- | --- | --- |
| `Drawing` | `SkiaLayer` | `Canvas` in a `Viewbox` | DrawnUI's adapter scales the coordinates |
| `Arc` | `SkiaShape` of type `Arc` | `Arc` | None found |
| `Rectangle` that stretches | `SkiaShape` set to fill | `Rectangle` in a `Panel` | The adapter turns `x` and `y` into margins, allowing for the stroke width |
| Start on a property change | Animations are started by calls | Implicit animations exist for composition visuals | One new layer, as in the trial adapters |
| Color mixing in OKLab | To check | Has an ARGB mixer | The adapter does it |
| Reduced motion | No support found | Reads the system setting | DrawnUI needs the setting |

## Format and tests

The definition is a JSON Schema, so an engine or tool can use it without NX. The NX declarations describe the same
types, and the schema is generated from them. How data reaches the engine is left open: an app might pass whole
drawings, send only changes, or call the engine directly.

An engine passes by producing the right numbers, not matching pixels. Each test loads a drawing, applies an update,
moves a test clock forward and reads the values shown. So an engine needs two hooks for testing: advance the clock, and
read a shown value. The tests aren't written yet. These are examples of what they would check:

| Area | Example test |
| --- | --- |
| Spring | The sweep angles above, within a small tolerance |
| Interruption | A spring sent back partway keeps rising before it turns |
| Color | A fade passes through the expected OKLab midpoint |
| Stretching | A `Rectangle` with `x=2 y=2` in a 100 by 40 drawing is 96 by 36 |
| Reduced motion | The angle jumps, and the color still fades |

## Open decisions

Each has a current leaning, and none is settled.

| Question | Leaning | The case for the alternative |
| --- | --- | --- |
| Which shapes can stretch to fit? | Only `Rectangle`, which covers boxes, pills and rings | Coordinates as fractions of the size would allow any shape |
| Should there be a `RingSector` shape for donut charts? | Soon, but not in the first version | Without it, a donut chart needs thick arcs or paths, and paths can't animate their angles |
| What area does a filled `Arc` cover? | None yet | Straight across, through the center, or no fill at all. Neither engine fills one today |
| Should `Arc` allow ellipses? | No, circles only | Many platforms draw elliptical arcs, and a path can't animate the angles |
| Does an `Arc` with a sweep of 0 draw its round caps? | No, it draws nothing | SVG draws a dot, and without it the dot appears suddenly as the value leaves 0 |
| Is timing for two groups enough? | Yes, movement and appearance | Some designs need a separate timing for one property |
| Do elements animate by default? | No, only with a `transition` | Animating by default looks livelier with less work |
| What if an item returns during its exit? | It enters as a new element | Reversing the exit looks better, but the engine must match old and new |
| Should colors go beyond sRGB? | Later | Many current screens can show more |
| Can text wrap or have several styles? | No, `TextLine` is one line in one style | Chart labels sometimes need both |
| How do custom shaders fit in? | Later, as an optional part | Effects are a strength of both engines |

### Left for later

Shadows, clipping, blur, images, dashed lines, looping timelines and values that change every frame are not in this
draft.
