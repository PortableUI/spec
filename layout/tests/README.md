# Tests

**An engine supports PortableUI Layout when it passes these tests, and those of [Graphics](../../graphics/tests).** They
compare numbers, not pictures.

Each file has an element, the space the app gives it, and where everything ends up:

| Property | Meaning |
| --- | --- |
| `width`, `height` | The space the app gives. Without a `height`, the element is as tall as it needs to be |
| `element` | The outermost element, as an engine receives it |
| `places` | The place of some elements, as `[x, y, width, height]` from the top left of the outermost one. Each name is a [JSON Pointer](https://www.rfc-editor.org/rfc/rfc6901) into `element` |

A place may differ by 0.001.

**Text uses a made-up font,** so that no engine depends on another's fonts. Every character, a space included, is half
the font size wide. The ascent is 0.8 of the font size, and the descent is 0.2. A `Text` breaks at spaces and line breaks. A
word that is too long for a whole line starts on one of its own, and each line takes as many of its characters as fit, but at
least one. Spaces at the end of a line need no room there, though they do count in the natural width. A text without
characters has one line. A line fits if it is at most 0.000001 too wide, because sums are rounded.

The rules are there as code [in TypeScript](../../renderer/src/layout.ts), [in C#](../csharp) and [in Rust](../rust), and all of them run these tests. Two scripts go further, with layouts made at random:

- [`random.mjs`](../random.mjs) writes them for the C# and Rust code, which has to agree with the TypeScript code.
- [`browser.mjs`](../browser.mjs) compares them, or these tests, with Chrome's own flexbox and grid. [The made-up
  font](made-up-font.ttf) is there as a file for that.
