# Web renderer

This draws the examples on [the site](../site). A plain `Canvas` becomes SVG, and layouts become HTML that the browser lays out. It
covers only what the pages need.

[`layout.ts`](src/layout.ts) has [the sizing rules](../site/src/content/docs/layout/sizing-rules.mdx) as code. The site
doesn't use it, because only a browser can measure its text. It is there to test the rules.

**It isn't a reference implementation, and it doesn't count as an engine.** If it disagrees with the spec, it has the
bug. It runs the same tests as an engine, for [graphics](../graphics/tests) and [layout](../layout/tests), to keep it
honest.

These are the known limits of what it draws:

- **`enter` and `exit`** aren't there yet, and what is in a layout moves only in [the trial of components](../components).
- **A gradient on a `Path` or a `TextLine`** uses the box that the browser finds. There, a linear one is slanted in a wide box, and
  a level line isn't drawn. A conic one uses the whole canvas.
- **A `Path`** can't be placed in a layout, and neither can a `Group` with a `Path`, text or a container in it.
- **In a layout,** the `clip` of an `Image` or a `TextLine` isn't drawn, and neither are the `shadows` of a `Text` or a `TextLine`. A
  gradient on text or on a container is an error.
- **A `GridRow`** has no `transform`, and a screen reader doesn't get its label.
- **Right to left** isn't tested.

```sh
npm install   # once, at the top of the repository
npm test
```
