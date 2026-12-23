---
title: Animation
description: The program says where things should be, and the engine moves them there.
---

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

## Rules

- **Together:** all changes in one update start on the same frame.
- **Interruption:** a new target starts from the value on screen. A spring keeps its current speed, and a tween starts
  over.
- **Same target again:** nothing restarts.
- **Exit:** the engine keeps a picture of the removed element until its exit ends. The picture ignores input and is
  hidden from screen readers.
- **Reduced motion:** when the system asks for it, movement jumps to its target and appearance still fades. The engine
  does this without help from the program.

## Spring formula

Engines use the formula rather than stepping frame by frame, so the frame rate can't change the result. With mass 1, a
starting distance `y₀` from the target, and a starting speed `v₀`, this is the distance after time `t`:

```text
ω  = 2π / duration
ζ  = 1 − bounce
ωd = ω · √(1 − ζ²)
b  = (v₀ + ζω·y₀) / ωd

y(t) = e^(−ζωt)
     · (y₀ · cos(ωd·t) + b · sin(ωd·t))
```

With no bounce, the distance is instead:

```text
y(t) = e^(−ωt) · (y₀ + (v₀ + ω·y₀) · t)
```

## Mixing values

| Value | How it moves |
| --- | --- |
| Numbers, positions, angles | Each number separately, with its own speed |
| Colors | In OKLab, with premultiplied alpha |
| Gradients | Stop by stop, if both have the same kind and number of stops; otherwise jump |
| Transform lists | Step by step, if both have the same steps in the same order; otherwise jump |
| Text, path data and other choices | Jump |

A bouncing value can overshoot. If that takes it outside what a property allows, the engine draws the nearest allowed
value.
