# PortableUI Layout for C#

[The sizing rules](../../site/src/content/docs/layout/sizing-rules.mdx) as code, for an engine to use. [`src`](src) has no
dependencies.

- **`LayoutNode`** is one element. An engine keeps one for each, sets what changes, and calls `Layout` on the outermost one.
- **`IMeasure`** is what the engine provides for a text or a control of its own.

```csharp
LayoutNode row = new(Kind.Row) { Gap = 8, PaddingHorizontal = 12, PaddingVertical = 12 };
LayoutNode icon = new(Kind.Shape) { Width = 24, Height = 24 };
LayoutNode text = new(Kind.Content, new LabelMeasure(label)) { Grow = 1 };
row.Add(icon);
row.Add(text);

row.Layout(width: 300);
// text.X, text.Y, text.ActualWidth and text.ActualHeight say where it goes, from the top left of the row.

label.Text = "Something else";
text.Invalidate();
row.Layout(width: 300); // Only redoes what this changed.
```

A `Canvas` has a size here, but its children don't take part. They have places of their own.

## Tests

These run [the tests of Layout](../tests), and compare random layouts with
[the TypeScript code](../../renderer/src/layout.ts). They also change each random layout several times, which has to give the
same result as starting over. From the top of the repository, with .NET 10:

```sh
dotnet run --project layout/csharp/tests
node layout/random.mjs 5000 | dotnet run --project layout/csharp/tests -- -
```
