# The spec site

The PortableUI spec as a website: what each type means, how other platforms do the same thing, and why
PortableUI chose what it did. Built with [Astro](https://astro.build) and [Starlight](https://starlight.astro.build).

Run these at the top of the repository:

```sh
npm install
npm run dev     # http://localhost:4321
npm run build   # also checks internal links
```

- `src/content/docs/` holds the pages. Copy `graphics/shapes/arc.mdx` to start a new one.
- The live examples use the [web renderer](../renderer).
- Property tables come from [`../layout/schema.json`](../layout/schema.json), which includes Graphics, so
  a property needs a `///` comment in the NX files to appear in one.
- Engine pictures in `src/assets/engines/` come from the [adapters](../adapters), run with `--still`.

The site is published at https://portableui.org. [Hosting](../docs/hosting.md) explains how.
