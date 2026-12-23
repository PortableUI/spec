---
title: Paint and stroke
description: How shapes are filled and outlined.
---

Shapes take a `fill` and a `stroke`. Neither is drawn unless given. This differs from SVG, where a missing fill means
black.

- **Paint** is a color, a linear gradient or a radial gradient.
- **Colors** are sRGB with transparency, written `#rrggbb` or `#rrggbbaa`.
- **Gradient coordinates** run from 0 to 1 across the box being painted, as in SVG. Setting `units` to `drawing` uses
  the shape's own coordinates instead.
- **A stroke** has a paint, `width`, `cap` and `join`, and is centered on the shape's edge.
