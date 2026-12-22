# The spec site

The PortableUI Graphics spec as a website: what each type means, how other platforms do the same thing, and why
PortableUI chose what it did. Built with [Astro](https://astro.build) and [Starlight](https://starlight.astro.build).

```sh
npm install
npm run dev     # http://localhost:4321
npm test        # the live examples' animation and geometry
npm run build   # also checks internal links
```

- `src/content/docs/` holds the pages. Copy `shapes/arc.mdx` to start a new one.
- `src/portableui/` draws the live examples. It covers only what the pages need, and it isn't a reference: if it
  disagrees with the text, it has the bug.
- Property tables come from [`../graphics/portableui-graphics.schema.json`](../graphics/portableui-graphics.schema.json).
- Engine pictures in `src/assets/engines/` come from the [adapters](../graphics/adapters), run with `--still`.
