using PortableUI.Layout;

/// <summary>A random change to some element of a layout.</summary>
internal static class Change
{
    public static void Once(LayoutNode root, Random random)
    {
        List<LayoutNode> all = [];
        Collect(root);
        LayoutNode node = all[random.Next(all.Count)];
        double? size = random.Next(2) == 0 ? null : random.Next(10, 150);
        bool keepsSize = node.Kind is Kind.Shape or Kind.Canvas;
        switch (random.Next(9))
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
                node.Grow = random.Next(3);
                break;
            case 4:
                node.AlignSelf = (Alignment)random.Next(5);
                break;
            case 5:
                node.PaddingHorizontal = random.Next(12);
                break;
            case 6:
                node.Gap = random.Next(12);
                break;
            case 7 when node.Parent is { } parent:
                parent.Remove(node);
                break;
            case 8 when node.Parent is { } parent:
                parent.Remove(node);
                parent.Insert(random.Next(parent.Children.Count + 1), node);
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
}
