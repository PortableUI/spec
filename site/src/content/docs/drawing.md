---
title: Drawing
description: The whole picture, the elements in it, and what every element has.
---

A `Drawing` is the whole picture, and holds the elements below. It works in one of two ways:

- **With `viewWidth` and `viewHeight`,** it has its own coordinates. They scale to fit the space available and stay
  centered.
- **Without them,** coordinates are logical units from the top-left corner, and the drawing fills the space it is given.

## Elements

Elements sit at exact coordinates. Later ones are drawn on top.

| Element | Geometry |
| --- | --- |
| `Rectangle` | `x`, `y`, `width`, `height`, `cornerRadius` |
| `Circle` | `cx`, `cy`, `radius` |
| `Line` | `x1`, `y1`, `x2`, `y2` |
| [`Arc`](/shapes/arc/) | `cx`, `cy`, `radius`, `startAngle`, `sweepAngle` |
| `Path` | `data`, in SVG path syntax |
| `TextLine` | `x`, `y` (the baseline), `size`, `weight`, `family`, `anchor`, `text` |
| `Group` | Children that share an opacity, transform and animation |

## What every element has

| Property | Meaning |
| --- | --- |
| `opacity` | 0 to 1, applied to the element and its children as a whole |
| `transform` | Move, scale or rotate, about the drawing's origin or a given point for rotation |
| `accessibility` | A name, a description, or `hidden` for decoration |
| `key` | Identifies the element when siblings are added, removed or reordered. Without one, position decides |
| `transition`, `enter`, `exit` | How changes, arrival and removal animate, as described in [Animation](/animation/) |

## Stretching

A `Rectangle` without a `width` spans the drawing, leaving the same space on the right as `x` leaves on the left.
`height` and `y` work the same way. So `x=2 y=2` insets it by 2 on every side. This lets one drawing fit behind content
of any size. Other shapes don't stretch yet.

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
