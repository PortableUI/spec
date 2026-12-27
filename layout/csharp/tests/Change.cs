using PortableUI.Layout;

/// <summary>A random change to some element of a layout.</summary>
internal static class Change
{
    public static void Once(LayoutNode root, Random random)
    {
        List<LayoutNode> all = [];
        Collect(root);
        LayoutNode node = all[random.Next(all.Count)];
        double? size = random.Next(2) == 0 ? null : random.Next(0, 150);
        double small = random.Next(12);
        Alignment alignment = (Alignment)random.Next(5);
        Alignment? maybeAlignment = random.Next(3) == 0 ? null : alignment;
        bool keepsSize = node.Kind is Kind.Shape or Kind.Canvas;
        switch (random.Next(28))
        {
            case 0 when !keepsSize:
                node.Width = size;
                break;
            case 1 when !keepsSize:
                node.Height = size;
                break;
            case 2:
                node.MinWidth = size;
                break;
            case 3:
                node.MaxWidth = size;
                break;
            case 4:
                node.MinHeight = size;
                break;
            case 5:
                node.MaxHeight = size;
                break;
            case 6:
                node.Grow = random.Next(5) / 2.0;
                break;
            case 7:
                node.AlignSelf = maybeAlignment;
                break;
            case 8:
                node.JustifySelf = maybeAlignment;
                break;
            case 9:
                node.AlignItems = alignment;
                break;
            case 10:
                node.JustifyItems = alignment;
                break;
            case 11:
                node.RowAlignItems = maybeAlignment;
                break;
            case 12:
                node.JustifyContent = (JustifyContent)random.Next(6);
                break;
            case 13:
                node.PaddingHorizontal = small;
                break;
            case 14:
                node.PaddingVertical = small;
                break;
            case 15:
                node.BorderWidth = small;
                break;
            case 16:
                node.Gap = small;
                break;
            case 17:
                node.ColumnGap = small;
                break;
            case 18:
                node.RowGap = small;
                break;
            case 19:
                node.Wrap = !node.Wrap;
                break;
            case 20:
                node.Columns = random.Next(4) == 0 ? null : [.. Enumerable.Range(0, random.Next(1, 4)).Select(_ => Length(random))];
                break;
            case 21:
                node.MinColumnWidth = size + 1;
                break;
            case 22:
                node.RowHeight = Length(random);
                break;
            case 23:
                node.ColumnSpan = random.Next(1, 4);
                break;
            case 24:
                node.RowSpan = random.Next(1, 4);
                break;
            case 25 when node.Parent is { } parent:
                parent.Remove(node);
                break;
            case 26 when node.Parent is { } parent:
                parent.Insert(random.Next(parent.Children.Count), node);
                break;
            default:
                // What most changes are: another text.
                LayoutNode[] texts = [.. all.Where(e => e.Measure is TestText)];
                if (texts.Length > 0)
                {
                    LayoutNode text = texts[random.Next(texts.Length)];
                    ((TestText)text.Measure!).Text = string.Join(' ', Enumerable.Range(0, random.Next(1, 8)).Select(_ => new string('x', random.Next(1, 9))));
                    text.Invalidate();
                }
                break;
        }

        void Collect(LayoutNode node)
        {
            all.Add(node);
            foreach (LayoutNode child in node.Children)
            {
                Collect(child);
            }
        }
    }

    private static GridLength Length(Random random) => random.Next(5) switch
    {
        0 => random.Next(80),
        1 => GridLength.Percent(random.Next(1, 100)),
        2 => GridLength.Fr(random.Next(1, 5) / 2.0),
        _ => GridLength.Auto
    };
}
