# Web renderer

This draws the examples on [the site](../site). A plain `Canvas` becomes SVG, and layouts become HTML that the browser lays out. It
covers only what the pages need.

[`layout.ts`](src/layout.ts) has [the sizing rules](../site/src/content/docs/layout/sizing-rules.mdx) as code. The site
doesn't use it, because only a browser can measure its text. It is there to test the rules.

**It isn't a reference implementation, and it doesn't count as an engine.** If it disagrees with the spec, it has the
bug. It runs the same tests as an engine, for [graphics](../graphics/tests) and [layout](../layout/tests), to keep it
honest.

```sh
npm install   # once, at the top of the repository
npm test
```
