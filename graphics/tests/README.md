# Tests

**An engine supports PortableUI Graphics when it passes these tests.** They compare numbers, not pictures, so engines
stay free to draw in their own way. There are only a few so far, and they cover animation.

Each file starts with a canvas and goes through its steps in order:

```json
{ "at": 0, "update": "../examples/gauge-90.json" },
{ "at": 50, "shows": { "/children/1/sweepAngle": 91.756 } }
```

| Property | Meaning |
| --- | --- |
| `canvas` | The canvas to start with, already at rest. Paths are relative to the test file |
| `reducedMotion` | True when the system asks for reduced motion |
| `at` | The time on a test clock, in milliseconds |
| `update` | Send this canvas. Its changes start at this time, after what is moving has moved to it |
| `shows` | What is on screen at this time. Each name is a [JSON Pointer](https://www.rfc-editor.org/rfc/rfc6901) into the canvas |

A number may differ by 0.001, and each color channel by 1 out of 255.

To run them, an engine needs a clock that the test can move, and a way to read a value as it is shown. While something
moves, it shouldn't draw an extra frame right after an update, because an app doesn't either.
 An engine that
can't run a test should report it as skipped, not passed.

| Runs them | How |
| --- | --- |
| Web renderer | `npm test`, on every pull request |
| DrawnUI and FerroUI adapters | [By hand](../../adapters#running-the-tests) for now, because they need the engines' source |

The expected springs come from integrating the spring's equation of motion in small steps, and the expected colors from
the published OKLab matrices. Neither uses an engine's or the renderer's code.
