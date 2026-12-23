# PortableUI Graphics: the definition

This folder is the exact, machine-readable half of the spec. The half for people is [the site](../site), which starts
[here](../site/src/content/docs/graphics/index.mdx).

| File | What it is |
| --- | --- |
| [`nx/`](nx) | The definition, in [NX](https://github.com/nx-lang/nx). This is the one to edit. What it shares with [layout](../layout) is in [`foundation/`](../foundation/nx) |
| [`schema.json`](schema.json) | What an engine receives, as JSON Schema 2020-12. Generated from the NX files |
| [`examples/`](examples) | Drawings in NX, and the same drawings as an engine receives them, in JSON. The site shows them all |
| [`tests/`](tests) | What an engine has to get right |

**An engine doesn't have to run NX.** It can read plain JSON, and the schema says exactly what can be in it.

## Changing the definition

You don't need to know NX to suggest a change. [Open an issue](https://github.com/PortableUI/spec/issues) and describe
it.

To make the change yourself, edit the `.nx` files and generate the JSON again:

```sh
npm install
npm run generate
```

A pull request fails if the two don't match. The property tables on the
site are made from these files too, and the `///` comments become the descriptions in both.
