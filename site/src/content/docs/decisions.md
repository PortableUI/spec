---
title: Open decisions
description: The questions about the whole draft that are still open.
---

Each has a current leaning, and none is settled.

| Question | Leaning | The case for the alternative |
| --- | --- | --- |
| Which shapes can stretch to fit? | Only `Rectangle`, which covers boxes, pills and rings | Coordinates as fractions of the size would allow any shape |
| Should there be a `RingSector` shape for donut charts? | Soon, but not in the first version | Without it, a donut chart needs thick arcs or paths, and paths can't animate their angles |
| What area does a filled [`Arc`](/shapes/arc/#why-this-way) cover? | None yet | Straight across, through the center, or no fill at all. Neither engine fills one today |
| Should `Arc` allow ellipses? | No, circles only | Many platforms draw elliptical arcs, and a path can't animate the angles |
| Does an `Arc` with a sweep of 0 draw its round caps? | No, it draws nothing | SVG draws a dot, and without it the dot appears suddenly as the value leaves 0 |
| Is timing for two groups enough? | Yes, movement and appearance | Some designs need a separate timing for one property |
| Do elements animate by default? | No, only with a `transition` | Animating by default looks livelier with less work |
| What if an item returns during its exit? | It enters as a new element | Reversing the exit looks better, but the engine must match old and new |
| Should colors go beyond sRGB? | Later | Many current screens can show more |
| Can text wrap or have several styles? | No, `TextLine` is one line in one style | Chart labels sometimes need both |
| How do custom shaders fit in? | Later, as an optional part | Effects are a strength of both engines |

## Left for later

Shadows, clipping, blur, images, dashed lines, looping timelines and values that change every frame are not in this
draft.
