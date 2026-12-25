# PortableUI Layout: the definition

This folder is the exact, machine-readable half of the Layout part. The half for people starts
[here](../site/src/content/docs/layout/index.mdx). It is a first proposal.

| File | What it is |
| --- | --- |
| [`nx/`](nx) | The definition, in NX. This is the one to edit |
| [`schema.json`](schema.json) | What an engine receives, as JSON Schema 2020-12. It includes [Graphics](../graphics). Generated from the NX files |
| [`examples/`](examples) | Layouts in NX, and the same layouts in JSON. The site shows them all |
| [`tests/`](tests) | What an engine has to get right |
| [`csharp/`](csharp), [`rust/`](rust) | [Layout code](../site/src/content/docs/layout/shared-code.mdx) for engines, in C# and Rust |
| [`random.mjs`](random.mjs) | Writes tests of random layouts, to compare the code in two languages |

[The Graphics folder](../graphics#changing-the-definition) says how to change the definition.
