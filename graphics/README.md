# PortableUI Graphics: the definition

This folder is the exact, machine-readable half of the spec. The half for people is [the site](../site), which starts
[here](../site/src/content/docs/index.mdx).

| File | What it is |
| --- | --- |
| [`nx/`](nx) | The definition, in [NX](https://github.com/nx-lang/nx). This is the one to edit |
| [`schema.json`](schema.json) | What an engine receives, as JSON Schema 2020-12. Generated from the NX files |
| [`examples/`](examples) | The gauge as an engine receives it, at 25% and 90%, and a set of test arcs |
| [`tests/`](tests) | What an engine has to get right |

**An engine never needs NX.** It reads plain JSON, and the schema says exactly what can be in it.

## Changing the definition

You don't need to know NX to suggest a change. [Open an issue](https://github.com/PortableUI/spec/issues) and describe
it.

To make the change yourself, edit the files in `nx/` and generate the schema again:

```sh
npm install
npm run schema
```

A pull request fails if the two don't match. The `///` comments become the descriptions in the schema, and the
property tables on the site.
