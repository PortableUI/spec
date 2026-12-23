# Web renderer

This draws the live examples on [the site](../site), as SVG. It covers only what the pages need, which is `Arc`,
`TextLine`, springs, tweens and solid colors.

**It isn't a reference implementation, and it doesn't count as an engine.** If it disagrees with the spec, it has the
bug. It runs the same [tests](../graphics/tests) as an engine to keep it honest.

```sh
npm install   # once, at the top of the repository
npm test
```
