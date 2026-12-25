using DrawnUi;
using DrawnUi.Draw;
using DrawnUi.Views;
using PortableUI.Layout;
using SkiaSharp;

/// <summary>
/// Lays out DrawnUI controls with PortableUI's shared layout code. DrawnUI measures the texts and its own controls, and
/// draws them. To DrawnUI, this is one control, so it can be in any of DrawnUI's layouts, and any DrawnUI control can be
/// in it.
/// </summary>
public class PortableLayout : SkiaLayout
{
    /// <summary>A control, the element whose place it takes, and that place in pixels.</summary>
    private sealed class Item(SkiaControl control, LayoutNode node, ControlMeasure? measure)
    {
        public readonly SkiaControl Control = control;
        public readonly LayoutNode Node = node;
        public readonly ControlMeasure? Measure = measure;
        public SKRect Place;
    }

    private readonly List<Item> _items = [];
    private readonly Dictionary<SkiaControl, Item> _byControl = [];

    /// <summary>The scale of the screen, which sizes in pixels depend on.</summary>
    internal float PixelScale { get; private set; } = 1;

    /// <summary>The outermost element.</summary>
    public LayoutNode Root { get; set; } = new(Kind.Box);

    public PortableLayout() => Type = LayoutType.Absolute;

    /// <summary>Text, or a control of DrawnUI's own, which DrawnUI measures. It returns its element.</summary>
    public LayoutNode Content(SkiaControl control)
    {
        ControlMeasure measure = control is SkiaLabel label ? new LabelMeasure(this, label) : new ControlMeasure(this, control);
        LayoutNode node = new(Kind.Content, measure);
        // A DrawnUI control only takes the default size of its style if it doesn't fill its parent, so it does that first.
        control.InitializeDefaultContent();
        // A text is as wide as its place, for its alignment. Its height never has to change.
        control.HorizontalOptions = LayoutOptions.Fill;
        control.VerticalOptions = control is SkiaLabel ? LayoutOptions.Start : LayoutOptions.Fill;
        Attach(new Item(control, node, measure));
        return node;
    }

    /// <summary>A control that fills an element's place, such as a container's background. Those added first are behind.</summary>
    public LayoutNode Fill(SkiaControl control, LayoutNode node)
    {
        control.HorizontalOptions = control.VerticalOptions = LayoutOptions.Fill;
        Attach(new Item(control, node, null));
        return node;
    }

    private void Attach(Item item)
    {
        _items.Add(item);
        _byControl.Add(item.Control, item);
        AddSubView(item.Control);
    }

    // ---- What changed

    public override bool ShouldInvalidateByChildren => true;

    public override void InvalidateByChild(SkiaControl child)
    {
        if (_byControl.TryGetValue(child, out Item? item) && item.Measure is not null)
        {
            item.Measure.Forget();
            item.Node.Invalidate();
        }
        base.InvalidateByChild(child);
    }

    // ---- Measuring

    public override ScaledSize MeasureAbsolute(SKRect space, float scale)
    {
        if (PixelScale != scale)
        {
            PixelScale = scale;
            foreach (Item item in _items)
            {
                item.Measure?.Forget();
                item.Node.Invalidate();
            }
        }

        // DrawnUI asks how big this wants to be, or gives it a size to fill.
        double width = space.Width / scale;
        if (NeedAutoWidth || !double.IsFinite(width))
        {
            (double natural, double least) = Root.Widths();
            width = natural <= width ? natural : Math.Max(least, width);
        }
        double? height = NeedAutoHeight || !float.IsFinite(space.Height) ? null : space.Height / scale;
        PortableUI.Layout.Size size = Root.Layout(width, height);
        Place(scale);
        return ScaledSize.FromPixels(MathF.Ceiling((float)(size.Width * scale) - 0.01f), MathF.Ceiling((float)(size.Height * scale) - 0.01f), scale);
    }

    private void Place(float scale)
    {
        foreach (Item item in _items)
        {
            (double x, double y) = (0, 0);
            for (LayoutNode? node = item.Node; node is not null; node = node.Parent)
            {
                (x, y) = (x + node.X, y + node.Y);
            }
            SKRect place = new(
                Pixel(x), Pixel(y), Pixel(x + item.Node.ActualWidth), Pixel(y + item.Node.ActualHeight));
            item.Place = place;
            // A control remembers the size it was measured at, so this does nothing for the ones that stay the same.
            item.Control.Measure(place.Width, item.Measure is LabelMeasure ? float.PositiveInfinity : place.Height, scale);
        }

        float Pixel(double value) => (float)Math.Floor(value * scale + 0.5);
    }

    // ---- Drawing

    protected override int DrawViews(DrawingContext context)
    {
        List<SkiaControlWithRect> tree = RentRenderTreeBuilder();
        foreach (Item item in _items)
        {
            SkiaControl control = item.Control;
            control.OptionalOnBeforeDrawing();
            if (control.CanDraw)
            {
                SKRect place = item.Place;
                place.Offset(context.Destination.Left, context.Destination.Top);
                control.Render(context.WithDestination(place));
                tree.Add(RenderTreeEntry(tree.Count, control, place, control.CreateHitRect(), tree.Count, -1, control.BindingContext));
            }
        }
        ClearDirtyChildren();
        PublishRenderingTree(tree);
        int count = tree.Count;
        ReturnRenderTreeBuilder(tree);
        return count;
    }
}

/// <summary>Asks a control of DrawnUI's own how big it is.</summary>
internal class ControlMeasure(PortableLayout layout, SkiaControl control) : IMeasure
{
    private PortableUI.Layout.Size? _natural;

    protected float Scale => layout.PixelScale;

    public void Forget() => _natural = null;

    public PortableUI.Layout.Size Measure(double width)
    {
        if (double.IsInfinity(width))
        {
            return _natural ??= Ask(width);
        }
        // A text that fits is as high in a wider space.
        return this is LabelMeasure && _natural is { } natural && width >= natural.Width - 0.001 ? natural : Ask(width);
    }

    private PortableUI.Layout.Size Ask(double width)
    {
        ScaledSize size = control.Measure((float)Math.Floor(width * Scale + 0.5), float.PositiveInfinity, Scale);
        return new PortableUI.Layout.Size(size.Pixels.Width / (double)Scale, size.Pixels.Height / (double)Scale);
    }

    /// <summary>DrawnUI's controls can't say how narrow they can get, so they don't give way.</summary>
    public virtual double LeastWidth() => Measure(double.PositiveInfinity).Width;

    public virtual double Baseline(double width) => Measure(width).Height;
}

internal sealed class LabelMeasure(PortableLayout layout, SkiaLabel label) : ControlMeasure(layout, label)
{
    public override double LeastWidth()
    {
        using SKFont font = Font();
        ReadOnlySpan<char> text = label.Text;
        float most = 0;
        foreach (Range word in text.Split(' '))
        {
            most = Math.Max(most, font.MeasureText(text[word]));
        }
        return Math.Ceiling(most) / Scale;
    }

    public override double Baseline(double width)
    {
        using SKFont font = Font();
        SKFontMetrics metrics = font.Metrics;
        double line = Math.Round((metrics.Descent - metrics.Ascent) * label.LineHeight);
        return ((line - (metrics.Descent - metrics.Ascent)) / 2 - metrics.Ascent) / Scale;
    }

    private SKFont Font() =>
        new(SkiaFontManager.Instance.GetFont(label.FontFamily, label.FontWeight), (float)(label.FontSize * Scale));
}
