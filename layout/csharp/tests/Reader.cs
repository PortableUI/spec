using System.Globalization;
using System.Text.Json;
using PortableUI.Layout;

/// <summary>Makes a layout from the JSON that an engine receives.</summary>
internal static class Reader
{
    public static LayoutNode Read(JsonElement e)
    {
        string type = e.GetProperty("type").GetString()!;
        double border = e.TryGetProperty("border", out _) ? Number(e, "borderWidth") ?? 1 : 0;
        double padding = Number(e, "padding") ?? 0;
        LayoutNode node = new(KindOf(type), type is "Text" or "TextLine" ? new TestText(e) : null)
        {
            Width = Number(e, "width"),
            Height = type == "GridRow" ? null : Number(e, "height"),
            MinWidth = Number(e, "minWidth"),
            MaxWidth = Number(e, "maxWidth"),
            MinHeight = Number(e, "minHeight"),
            MaxHeight = Number(e, "maxHeight"),
            Grow = Number(e, "grow") ?? 0,
            AlignSelf = Named<Alignment>(e, "alignSelf"),
            JustifySelf = Named<Alignment>(e, "justifySelf"),
            ColumnSpan = (int)(Number(e, "columnSpan") ?? 1),
            RowSpan = (int)(Number(e, "rowSpan") ?? 1),
            BorderWidth = border,
            PaddingHorizontal = Number(e, "paddingHorizontal") ?? padding,
            PaddingVertical = Number(e, "paddingVertical") ?? padding,
            AlignItems = Named<Alignment>(e, "alignItems") ?? Alignment.Stretch,
            RowAlignItems = Named<Alignment>(e, "alignItems"),
            JustifyItems = Named<Alignment>(e, "justifyItems") ?? Alignment.Stretch,
            JustifyContent = Named<JustifyContent>(e, "justifyContent") ?? JustifyContent.Start,
            Wrap = e.TryGetProperty("wrap", out JsonElement wrap) && wrap.GetBoolean(),
            Gap = Number(e, "gap") ?? 0,
            ColumnGap = Number(e, "columnGap"),
            RowGap = Number(e, "rowGap"),
            MinColumnWidth = Number(e, "minColumnWidth"),
            Columns = e.TryGetProperty("columns", out JsonElement columns) ? [.. columns.EnumerateArray().Select(Length)] : null,
            RowHeight = type == "GridRow" && e.TryGetProperty("height", out JsonElement height) ? Length(height) : GridLength.Auto,
            ViewBox = e.TryGetProperty("viewBox", out JsonElement box)
                ? new Size(Number(box, "width")!.Value, Number(box, "height")!.Value)
                : null
        };
        if (node.Kind == Kind.Shape && type != "TextLine")
        {
            (node.Width, node.Height) = ShapeSize(e, type);
        }
        foreach ((_, JsonElement child) in Contents(e))
        {
            node.Add(Read(child));
        }
        return node;
    }

    /// <summary>What a layout arranges in an element, with the JSON Pointer from one to the other.</summary>
    public static IEnumerable<(string Path, JsonElement Child)> Contents(JsonElement e)
    {
        string type = e.GetProperty("type").GetString()!;
        if (type == "Box" && e.TryGetProperty("child", out JsonElement child))
        {
            yield return ("/child", child);
        }
        else if (type is "Row" or "Column" or "ZStack" or "Grid" or "GridRow" && e.TryGetProperty("children", out JsonElement children))
        {
            int i = 0;
            foreach (JsonElement inner in children.EnumerateArray())
            {
                yield return ($"/children/{i++}", inner);
            }
        }
    }

    private static Kind KindOf(string type) => type switch
    {
        "Text" => Kind.Content,
        "Row" or "Column" or "Box" or "ZStack" or "Grid" or "GridRow" or "Canvas" or "Image" => Enum.Parse<Kind>(type),
        _ => Kind.Shape
    };

    /// <summary>The box around a shape, without its stroke. A percentage has nothing to count from in a layout.</summary>
    private static (double Width, double Height) ShapeSize(JsonElement e, string type)
    {
        double Get(string name) => Number(e, name) ?? 0;
        return type switch
        {
            "Rectangle" => (Get("width"), Get("height")),
            "Circle" or "Arc" => (Get("r") * 2, Get("r") * 2),
            "Sector" => (Get("outerRadius") * 2, Get("outerRadius") * 2),
            "Ellipse" => (Get("rx") * 2, Get("ry") * 2),
            "Line" => (Math.Abs(Get("x2") - Get("x1")), Math.Abs(Get("y2") - Get("y1"))),
            _ => throw new NotSupportedException($"These tests don't have a {type} in a layout.")
        };
    }

    private static double? Number(JsonElement e, string name) =>
        e.TryGetProperty(name, out JsonElement value) && value.ValueKind == JsonValueKind.Number ? value.GetDouble() : null;

    private static T? Named<T>(JsonElement e, string name) where T : struct =>
        e.TryGetProperty(name, out JsonElement value) ? Enum.Parse<T>(value.GetString()!, ignoreCase: true) : null;

    private static GridLength Length(JsonElement value)
    {
        if (value.ValueKind == JsonValueKind.Number)
        {
            return value.GetDouble();
        }
        string text = value.GetString()!;
        double Before(string unit) => double.Parse(text.AsSpan(0, text.Length - unit.Length), CultureInfo.InvariantCulture);
        return text == "auto" ? GridLength.Auto : text.EndsWith('%') ? GridLength.Percent(Before("%")) : GridLength.Fr(Before("fr"));
    }
}

/// <summary>Text in the made-up font that layout/tests/README.md describes.</summary>
internal sealed class TestText(JsonElement e) : IMeasure
{
    private readonly double _fontSize = e.TryGetProperty("fontSize", out JsonElement size) ? size.GetDouble() : 16;
    private readonly double _lineHeight = e.TryGetProperty("lineHeight", out JsonElement height) ? height.GetDouble() : 1.5;
    private readonly int _maxLines = e.TryGetProperty("maxLines", out JsonElement lines) ? lines.GetInt32() : int.MaxValue;
    private readonly bool _wraps = e.GetProperty("type").GetString() == "Text";

    public string Text { get; set; } = e.GetProperty("text").GetString()!;

    private double Letter => _fontSize / 2;
    private string[] Paragraphs => _wraps ? Text.Split('\n') : [Text.Replace('\n', ' ')];

    public Size Measure(double width)
    {
        // Sums are rounded, so a line may be a hair too long.
        double space = width + 1e-6;
        int most = 0, lines = 0;
        foreach (string paragraph in Paragraphs)
        {
            int used = -1;
            foreach (string word in paragraph.Split(' '))
            {
                used++;
                // Only a word starts a line. The spaces before it stay on the last one, whether they fit or not.
                if (word == "" || (used > 0 && Fits(used + word.Length)))
                {
                    used += word.Length;
                    continue;
                }
                if (used > 0)
                {
                    EndLine(used);
                }
                // A word that is too long for a whole line is broken inside, but no line is empty.
                for (used = word.Length; used > 1 && !Fits(used);)
                {
                    int fitting = Math.Max(1, (int)Math.Floor(space / Letter));
                    EndLine(fitting);
                    used -= fitting;
                }
            }
            EndLine(used);
        }
        return new Size(most * Letter, Math.Min(lines, _maxLines) * _fontSize * _lineHeight);

        bool Fits(int letters) => !_wraps || letters * Letter <= space;
        void EndLine(int letters)
        {
            most = Math.Max(most, letters);
            lines++;
        }
    }

    public double LeastWidth() => Paragraphs.SelectMany(paragraph => paragraph.Split(' ')).Max(word => word.Length) * Letter;
    public double Baseline(double width) => _fontSize * (_lineHeight / 2 + 0.3);
}
