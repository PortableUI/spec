# PortableUI

**PortableUI**: one UI definition, many engines.

> This is an early draft, written to be changed. Nothing here is settled.

Today, every UI engine has its own shapes, controls and animations. A gauge or a screen made for one has to be
rewritten for the next, and good ideas stay where they started. PortableUI is a small shared definition that engines
can support alongside their own APIs.

## One step at a time

| Stage | What becomes shared | Status |
| --- | --- | --- |
| 1. Graphics | Shapes, paint, text, images and animation | [Draft](site/src/content/docs/graphics/index.mdx) |
| 2. Layout | Containers that place their content, and text that wraps | [First proposal](site/src/content/docs/layout/index.mdx) |
| 3. Behavior | Pressing, dragging, typing, focus and popups, without a look | [First proposal](site/src/content/docs/behavior/index.mdx) |
| 4. Components | Buttons, text fields and more, made from the first three | [Trial](components) |

Graphics comes first. It is useful alone, for gauges, charts, icons and custom drawing. The later stages show the
direction, and will change with what the earlier ones teach.

A first trial already works: DrawnUI and FerroUI both
[drew the same animated gauge](site/src/content/docs/engines.mdx#first-trial) from the same data, using small prototype
adapters.

![The gauge at four moments, drawn by DrawnUI in the top row and FerroUI in the bottom row. The two rows look the same](site/src/assets/engines/gauge.png)

Each choice that people may disagree with has [a proposal and the best case
against](site/src/content/docs/decisions.mdx).

## Where this is going

Software could adapt to the person using it, with an AI bringing together components from different apps and vendors for
the task at hand. Each component would have to fit the app it appears in, which we call the host. PortableUI could be
what they share: the host draws a component it has never seen before, with its own engine and in its own style.

This is a direction, not something that works today. [The site's introduction](site/src/content/docs/index.mdx) says more,
including the questions it raises.

## What's in this repository

| Folder | What it holds |
| --- | --- |
| [`site/`](site) | The spec for people to read: what each type means, how other platforms do it, and why |
| [`foundation/`](foundation) | The exact definition of what the other parts share |
| [`graphics/`](graphics) | The exact definition of drawings, with examples and the tests an engine has to pass |
| [`layout/`](layout) | The same for layout |
| [`behavior/`](behavior) | The same for behavior, with examples that run |
| [`components/`](components) | A trial of components made from all of it, in a browser |
| [`renderer/`](renderer) | A small web renderer that draws the site's live examples |
| [`adapters/`](adapters) | Prototype adapters for DrawnUI and FerroUI |

With Node 22.18 or later, `npm install` and `npm run dev` open the site at http://localhost:4321.

## What stays with each engine

- **Its own API and controls.** PortableUI is an extra way in, not a replacement.
- **How it draws and performs.** Rendering, caching and speed are where engines compete.
- **Its special features.** Engines can add clearly named extensions.

## Where components could go

- **Behavior and look are separate.** A button knows about pressing, focus and accessibility. A template draws it from
  shared shapes. With the same template and theme it looks the same on every engine, and a host can use its own.
- **Native controls still have a place.** An app can choose the platform's own button or date picker instead.
- **A component can travel too.** Written in [NX](https://github.com/nx-lang/nx), one version should work on every
  engine. Components written in a platform's own language are a fallback, for the cases that need it.
- **They also suit UI made by AI.** An AI needs a small, well-defined set of elements that it can produce safely and an
  app can check. The same elements serve ordinary apps written by hand.

## How it is run

The people who build the engines are invited to shape it from the start, as much or as little as they like. Supporting
it is always their choice.

It stays small, and a feature goes in when at least two engines can support it. Anyone will be able to check an engine
with public tests. It earns the word "standard" by being used, not by claiming it.

## License

[MIT](LICENSE)
