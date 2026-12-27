# PortableUI Behavior: the definition

This folder is the exact, machine-readable half of the Behavior part. The half for people starts
[here](../site/src/content/docs/behavior/index.mdx). It is a first proposal.

| File | What it is |
| --- | --- |
| [`nx/`](nx) | The definition, in NX. This is the one to edit |
| [`schema.json`](schema.json) | What an engine receives, as JSON Schema 2020-12. It includes [Graphics](../graphics) and [Layout](../layout). `events` lists what an element can report, which JSON Schema has no word for. Generated from the NX files |
| [`examples/`](examples) | Small programs in NX. The site runs them all, with the host from the [components trial](../components) |

There are no tests for engines yet. [The Graphics folder](../graphics#changing-the-definition) says how to change the
definition.
