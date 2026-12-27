using System.Runtime.InteropServices;

namespace PortableUI.Layout;

/// <summary>
/// One element of a layout. An engine keeps these for as long as it shows the elements, and calls <see cref="Layout"/> on
/// the outermost one. Each remembers its sizes, so a change only redoes the elements that it affects.
/// </summary>
/// <remarks>
/// The rules are those on the site's page "How sizes are worked out", and the numbers in brackets are its steps.
/// <c>renderer/src/layout.ts</c> has the same code in TypeScript.
/// </remarks>
public sealed class LayoutNode(Kind kind, IMeasure? measure = null)
{
    private readonly List<LayoutNode> _children = [];

    public Kind Kind { get; } = kind;
    /// <summary>What measures it, if it is text or a control of the engine's own.</summary>
    public IMeasure? Measure { get; } = measure;
    public LayoutNode? Parent { get; private set; }
    public IReadOnlyList<LayoutNode> Children => _children;

    // What every element can have.
    public double? Width { get; set => Set(ref field, value); }
    public double? Height { get; set => Set(ref field, value); }
    public double? MinWidth { get; set => Set(ref field, value); }
    public double? MaxWidth { get; set => Set(ref field, value); }
    public double? MinHeight { get; set => Set(ref field, value); }
    public double? MaxHeight { get; set => Set(ref field, value); }
    public double Grow { get; set => Set(ref field, value); }
    public Alignment? AlignSelf { get; set => Set(ref field, value); }
    public Alignment? JustifySelf { get; set => Set(ref field, value); }
    public int ColumnSpan { get; set => Set(ref field, value); } = 1;
    public int RowSpan { get; set => Set(ref field, value); } = 1;

    // What containers can have.
    public double PaddingHorizontal { get; set => Set(ref field, value); }
    public double PaddingVertical { get; set => Set(ref field, value); }
    public double BorderWidth { get; set => Set(ref field, value); }
    public Alignment AlignItems { get; set => Set(ref field, value); }
    public Alignment JustifyItems { get; set => Set(ref field, value); }
    public JustifyContent JustifyContent { get; set => Set(ref field, value); }
    public bool Wrap { get; set => Set(ref field, value); }
    public double Gap { get; set => Set(ref field, value); }
    /// <summary>The size of a canvas's view box.</summary>
    public Size? ViewBox { get; set => Set(ref field, value); }

    // What a grid and its rows can have.
    public IReadOnlyList<GridLength>? Columns { get; set => Set(ref field, value); }
    public double? MinColumnWidth { get; set => Set(ref field, value); }
    public double? ColumnGap { get; set => Set(ref field, value); }
    public double? RowGap { get; set => Set(ref field, value); }
    /// <summary>The height of a <see cref="Kind.GridRow"/>.</summary>
    public GridLength RowHeight { get; set => Set(ref field, value); } = GridLength.Auto;
    /// <summary>How a <see cref="Kind.GridRow"/> aligns its children, if not as its grid does.</summary>
    public Alignment? RowAlignItems { get; set => Set(ref field, value); }

    /// <summary>Where <see cref="Layout"/> puts it, from the top left of its parent.</summary>
    public double X { get; private set; }
    public double Y { get; private set; }
    public double ActualWidth { get; private set; }
    public double ActualHeight { get; private set; }

    public void Add(LayoutNode child) => Insert(_children.Count, child);

    /// <summary>Takes the child out of the parent it has first, so <paramref name="index"/> counts without it.</summary>
    public void Insert(int index, LayoutNode child)
    {
        child.Parent?.Remove(child);
        _children.Insert(index, child);
        child.Parent = this;
        Invalidate();
    }

    public void Remove(LayoutNode child)
    {
        if (_children.Remove(child))
        {
            child.Parent = null;
            Invalidate();
        }
    }

    public void Clear()
    {
        _children.ForEach(child => child.Parent = null);
        _children.Clear();
        Invalidate();
    }

    // ---- What it remembers

    private double? _natural, _least, _neededHeight;
    /// <summary>Whether its children have their widths, and whether they have their heights and places.</summary>
    private bool _spread, _placed;
    /// <summary>Whether something in it changed since the last layout, and whether that was the element itself.</summary>
    private bool _dirty = true, _changed = true;
    /// <summary>Whether its parent depends on its baseline too, and not only on its size.</summary>
    private bool _baselineUsed;

    /// <summary>Says that what it measures is different now, such as its text.</summary>
    public void Invalidate()
    {
        _changed = true;
        for (LayoutNode? node = this; node is { _dirty: false }; node = node.Parent)
        {
            node._dirty = true;
        }
        if (Kind == Kind.GridRow)
        {
            Parent?.Invalidate();
        }
    }

    private void Set<T>(ref T field, T value)
    {
        if (!EqualityComparer<T>.Default.Equals(field, value))
        {
            field = value;
            Invalidate();
            Parent?.Invalidate();
        }
    }

    /// <summary>
    /// Redoes what changed, from the innermost elements out, and stops at each element whose own size stays the same.
    /// Returns whether its parent has to be redone too.
    /// </summary>
    private bool Refresh()
    {
        if (!_dirty)
        {
            return false;
        }
        bool redo = _changed;
        foreach (LayoutNode child in _children)
        {
            redo |= child.Refresh();
        }
        if (_changed)
        {
            _cells = null;
        }
        _dirty = _changed = false;
        if (!redo)
        {
            return false;
        }
        (double? natural, double? least, double? height, bool placed) = (_natural, _least, _neededHeight, _placed);
        _natural = _least = _neededHeight = null;
        _spread = _placed = false;
        if (!placed || _baselineUsed || Kind == Kind.GridRow
            || (natural is not null && natural != NaturalWidth) || (least is not null && least != LeastWidth))
        {
            return true;
        }
        SetWidth(ActualWidth);
        if (height is not null && height != NaturalHeight)
        {
            return true;
        }
        SetHeight(ActualHeight);
        return false;
    }

    // ---- Settings

    private bool IsContainer => Kind <= Kind.Canvas && Kind != Kind.GridRow;
    /// <summary>A box places its child as a <c>ZStack</c> places each of its children.</summary>
    private bool IsLayered => Kind is Kind.Box or Kind.ZStack;
    private bool IsLayout => IsContainer || Kind == Kind.Content;
    /// <summary>Whether it can take a size that its parent gives it.</summary>
    private bool Resizes => IsLayout || Kind == Kind.Image;

    /// <summary>Whether it takes the width its parent offers. A canvas with a view box keeps its proportions.</summary>
    private bool StretchesAcross => Resizes && Width is null && !(ViewBox is not null && Height is not null);
    private bool StretchesDown => Resizes && Height is null && !(ViewBox is not null && Width is not null);

    /// <summary>What the border and padding take up on each side.</summary>
    private double Across => BorderWidth + PaddingHorizontal;
    private double Down => BorderWidth + PaddingVertical;

    /// <summary>Whether the space decides how many columns there are.</summary>
    internal bool IsFlexible => MinColumnWidth is not null && !_children.Exists(child => child.Kind == Kind.GridRow);

    /// <summary>
    /// A size within its own limits. The lower limit wins if they disagree, and the padding and border always fit.
    /// </summary>
    private double LimitWidth(double value) =>
        IsLayout ? Math.Max(Math.Max(Across * 2, MinWidth ?? 0), Math.Min(MaxWidth ?? double.PositiveInfinity, value)) : value;
    private double LimitHeight(double value) =>
        IsLayout ? Math.Max(Math.Max(Down * 2, MinHeight ?? 0), Math.Min(MaxHeight ?? double.PositiveInfinity, value)) : value;

    private double BetweenColumns => ColumnGap ?? Gap;
    private double BetweenRows => RowGap ?? Gap;

    // ---- [1] Natural widths, from the innermost elements out

    /// <summary>The width with room to spare.</summary>
    private double NaturalWidth => _natural ??= LimitWidth(ContentWidth(least: false));

    /// <summary>The narrowest that its content fits in.</summary>
    private double LeastWidth => _least ??= LimitWidth(ContentWidth(least: true));

    private double ContentWidth(bool least)
    {
        if (Kind == Kind.Canvas)
        {
            double inside = Height is { } height ? Math.Max(0, height - Down * 2) * (ViewBox?.Width ?? 0) / (ViewBox?.Height ?? 1)
                : ViewBox?.Width ?? 0;
            return Width ?? Across * 2 + inside;
        }
        if (Width is { } width)
        {
            return width;
        }
        switch (Kind)
        {
            case Kind.Content when least:
                return Measure?.LeastWidth() ?? 0;
            case Kind.Content or Kind.Shape or Kind.Image:
                return Measure?.Measure(double.PositiveInfinity).Width ?? 0;
            case Kind.GridRow:
                return 0; // Its grid decides.
            case Kind.Grid:
                Tracks tracks = PlaceInCells(null);
                return (least ? tracks.Least : tracks.Total) + Across * 2;
        }
        bool along = Kind == Kind.Row && !(least && Wrap);
        double sum = 0, most = 0;
        foreach (LayoutNode child in _children)
        {
            double size = least ? child.LeastWidth : child.NaturalWidth;
            sum += size;
            most = Math.Max(most, size);
        }
        return (along ? sum : most) + (Kind == Kind.Row && along ? Gap * Math.Max(0, _children.Count - 1) : 0) + Across * 2;
    }

    /// <summary>The narrowest that a row makes it. A canvas keeps its size, like the shapes in it.</summary>
    private double Floor =>
        IsLayout && Kind != Kind.Canvas && Width is null ? Math.Max(MinWidth ?? LeastWidth, Across * 2) : NaturalWidth;

    // ---- [2] Widths, from the outermost element in

    private void SetWidth(double width)
    {
        width = Exactly(_natural, Exactly(_least, width));
        if (_spread && width == ActualWidth)
        {
            return;
        }
        ActualWidth = width;
        _spread = true;
        _placed = false;
        _neededHeight = null;
        double inner = width - Across * 2;
        if (Kind == Kind.Row)
        {
            foreach (Span<LayoutNode> line in Lines())
            {
                Spread(line, inner - Gap * (line.Length - 1));
            }
        }
        else if (Kind == Kind.Grid)
        {
            _widths = PlaceInCells(inner).Within(inner);
            foreach (Cell cell in _cells!.All)
            {
                cell.Node.SetWidthIn(Covering(_widths, BetweenColumns, cell.Column, cell.ColumnSpan), cell.Node.JustifySelf ?? JustifyItems);
            }
            foreach (LayoutNode child in _children)
            {
                if (child.Kind == Kind.GridRow)
                {
                    child.ActualWidth = Covering(_widths, BetweenColumns, 0, _widths.Length);
                }
            }
        }
        else if (IsContainer)
        {
            foreach (LayoutNode child in _children)
            {
                child.SetWidthIn(inner, IsLayered ? child.JustifySelf ?? JustifyItems : child.AlignSelf ?? AlignItems);
            }
        }
    }

    /// <summary>
    /// What an element asked for, if the width is that but for a rounding error. A text that gets a hair less would need another
    /// line.
    /// </summary>
    private static double Exactly(double? asked, double width) => asked is { } size && Math.Abs(width - size) < 1e-6 ? size : width;

    /// <summary>Sets the width within a space that holds nothing else.</summary>
    private void SetWidthIn(double space, Alignment alignment)
    {
        if (alignment == Alignment.Stretch && StretchesAcross)
        {
            SetWidth(LimitWidth(space));
        }
        else
        {
            SetWidth(NaturalWidth <= space ? NaturalWidth : Math.Min(NaturalWidth, Math.Max(LeastWidth, space)));
        }
    }

    /// <summary>Shares out the space a line of a row has left, or takes back what it lacks.</summary>
    private static void Spread(Span<LayoutNode> line, double space)
    {
        double free = space;
        foreach (LayoutNode child in line)
        {
            free -= child._size = child.NaturalWidth;
        }
        if (free < 0)
        {
            Narrow(line, -free);
        }
        else
        {
            GrowAlong(line, free, across: true);
        }
        foreach (LayoutNode child in line)
        {
            child.SetWidth(child._size);
        }
    }

    /// <summary>Its size along a row or column while that shares out its space, and whether that size can still change.</summary>
    private double _size, _wanted;
    private bool _open;

    /// <summary>Changes the sizes along a row or column, so that the children that grow take their share.</summary>
    private static void GrowAlong(Span<LayoutNode> line, double free, bool across)
    {
        double total = 0;
        foreach (LayoutNode child in line)
        {
            child._open = child.Resizes && child.Grow > 0;
            total += child._open ? child.Grow : 0;
        }
        double space = Math.Max(0, free);
        double left = space;
        while (total > 0)
        {
            // With a total below 1, some of the space stays free, so that `grow` can change smoothly from 0.
            double given = Math.Min(left, space * total);
            bool isFull = false;
            foreach (LayoutNode child in line)
            {
                if (child._open)
                {
                    child._wanted = child._size + given * (child.Grow / total);
                    double limited = across ? child.LimitWidth(child._wanted) : child.LimitHeight(child._wanted);
                    if (limited < child._wanted)
                    {
                        isFull = true;
                        child._open = false;
                        left -= limited - child._size;
                        child._size = limited;
                    }
                }
            }
            total = 0;
            foreach (LayoutNode child in line)
            {
                if (child._open)
                {
                    total += child.Grow;
                    child._size = isFull ? child._size : child._wanted;
                }
            }
            if (!isFull)
            {
                return;
            }
        }
    }

    /// <summary>Narrows a row that doesn't fit, where text and containers give way as far as they can.</summary>
    private static void Narrow(Span<LayoutNode> line, double left)
    {
        // As in CSS, each gives way in proportion to the width inside its padding and border.
        double total = 0;
        foreach (LayoutNode child in line)
        {
            child._open = child.IsLayout && child.NaturalWidth > child.Floor;
            total += child._open ? child.NaturalWidth - child.Across * 2 : 0;
        }
        while (total > 0)
        {
            double missing = left;
            bool isStuck = false;
            foreach (LayoutNode child in line)
            {
                if (child._open)
                {
                    child._wanted = child.NaturalWidth - missing * ((child.NaturalWidth - child.Across * 2) / total);
                    if (child._wanted < child.Floor)
                    {
                        isStuck = true;
                        child._open = false;
                        child._size = child.Floor;
                        left -= child.NaturalWidth - child._size;
                    }
                }
            }
            total = 0;
            foreach (LayoutNode child in line)
            {
                if (child._open)
                {
                    total += child.NaturalWidth - child.Across * 2;
                    child._size = isStuck ? child._size : child._wanted;
                }
            }
            if (!isStuck)
            {
                return;
            }
        }
    }

    /// <summary>The children of a row, line by line.</summary>
    private LineEnumerator Lines() => new(this);

    private ref struct LineEnumerator(LayoutNode row)
    {
        private readonly double _inner = row.ActualWidth - row.Across * 2;
        private int _start, _end;

        public readonly LineEnumerator GetEnumerator() => this;
        public readonly Span<LayoutNode> Current =>
            CollectionsMarshal.AsSpan(row._children)[_start.._end];

        public bool MoveNext()
        {
            _start = _end;
            double used = 0;
            while (_end < row._children.Count)
            {
                double natural = row.Wrap ? row._children[_end].NaturalWidth : 0;
                if (row.Wrap && _end > _start && used + natural > _inner + 1e-6)
                {
                    break;
                }
                used += natural + row.Gap;
                _end++;
            }
            return _end > _start;
        }
    }

    // ---- [3] The height it needs at the width it now has

    private double NaturalHeight => _neededHeight ??= LimitHeight(ContentHeight());

    private double ContentHeight()
    {
        if (Kind == Kind.Canvas)
        {
            return Height ?? Down * 2 + (ViewBox is { } box ? Math.Max(0, ActualWidth - Across * 2) * box.Height / box.Width : 0);
        }
        if (Height is { } height)
        {
            return height;
        }
        double total = 0;
        switch (Kind)
        {
            case Kind.Content or Kind.Shape or Kind.Image:
                return Measure?.Measure(ActualWidth).Height ?? 0;
            case Kind.GridRow:
                return ActualHeight;
            case Kind.Grid:
                return RowTracks(null).Total + Down * 2;
            case Kind.Row:
                foreach (Span<LayoutNode> line in Lines())
                {
                    total += LineHeight(line) + Gap;
                }
                return Math.Max(0, total - Gap) + Down * 2;
            case Kind.Column:
                foreach (LayoutNode child in _children)
                {
                    total += child.NaturalHeight;
                }
                return total + Gap * Math.Max(0, _children.Count - 1) + Down * 2;
            default:
                foreach (LayoutNode child in _children)
                {
                    total = Math.Max(total, child.NaturalHeight);
                }
                return total + Down * 2;
        }
    }

    /// <summary>The height of a line, with room for children that hang from the same baseline.</summary>
    private double LineHeight(Span<LayoutNode> line)
    {
        double above = 0, below = 0, most = 0;
        foreach (LayoutNode child in line)
        {
            if ((child.AlignSelf ?? AlignItems) == Alignment.Baseline)
            {
                double baseline = child.SettledBaseline();
                above = Math.Max(above, baseline);
                below = Math.Max(below, child.ActualHeight - baseline);
            }
            most = Math.Max(most, child.NaturalHeight);
        }
        return Math.Max(above + below, most);
    }

    // ---- [4] Heights, and then places, from the outermost element in

    private void SetHeight(double height)
    {
        if (_placed && height == ActualHeight)
        {
            return;
        }
        ActualHeight = height;
        _placed = true;
        double inner = height - Down * 2;
        double wide = ActualWidth - Across * 2;
        switch (Kind)
        {
            case Kind.Row:
                double y = Down;
                foreach (Span<LayoutNode> line in Lines())
                {
                    double tall = Wrap ? LineHeight(line) : inner;
                    double top = 0;
                    foreach (LayoutNode child in line)
                    {
                        if ((child.AlignSelf ?? AlignItems) == Alignment.Baseline)
                        {
                            top = Math.Max(top, child.SettledBaseline());
                        }
                    }
                    foreach (LayoutNode child in line)
                    {
                        Alignment alignment = child.AlignSelf ?? AlignItems;
                        double used = child.AlignDown(alignment, tall);
                        child.Y = y + (alignment == Alignment.Baseline ? top - child.Baseline() : used);
                    }
                    PlaceAlong(line, Across, wide, across: true);
                    y += tall + Gap;
                }
                break;
            case Kind.Column:
                Span<LayoutNode> all = CollectionsMarshal.AsSpan(_children);
                double free = inner - Gap * (all.Length - 1);
                foreach (LayoutNode child in all)
                {
                    free -= child._size = child.NaturalHeight;
                }
                GrowAlong(all, free, across: false);
                foreach (LayoutNode child in all)
                {
                    child.SetHeight(child._size);
                    child.X = Across + Offset(child.AlignSelf ?? AlignItems, wide - child.ActualWidth);
                }
                PlaceAlong(all, Down, inner, across: false);
                break;
            case Kind.Grid:
                PlaceRows(inner);
                break;
            case Kind.Box or Kind.ZStack:
                foreach (LayoutNode child in _children)
                {
                    child.X = Across + Offset(child.JustifySelf ?? JustifyItems, wide - child.ActualWidth);
                    child.Y = Down + child.AlignDown(child.AlignSelf ?? AlignItems, inner);
                }
                break;
        }
    }

    /// <summary>Sets the height within a space, and returns how far down it starts.</summary>
    private double AlignDown(Alignment alignment, double space)
    {
        SetHeight(alignment == Alignment.Stretch && StretchesDown ? LimitHeight(space) : NaturalHeight);
        return Offset(alignment, space - ActualHeight);
    }

    private static double Offset(Alignment alignment, double free) => alignment switch
    {
        Alignment.Center => free / 2,
        Alignment.End => free,
        _ => 0
    };

    /// <summary>Puts children one after another.</summary>
    private void PlaceAlong(Span<LayoutNode> line, double at, double space, bool across)
    {
        double free = space - Gap * (line.Length - 1);
        foreach (LayoutNode child in line)
        {
            free -= across ? child.ActualWidth : child.ActualHeight;
        }
        (double before, double between) = free <= 0 ? (0, 0) : JustifyContent switch
        {
            JustifyContent.Center => (free / 2, 0),
            JustifyContent.End => (free, 0),
            JustifyContent.SpaceBetween => (0, line.Length > 1 ? free / (line.Length - 1) : 0),
            JustifyContent.SpaceAround => (free / line.Length / 2, free / line.Length),
            JustifyContent.SpaceEvenly => (free / (line.Length + 1), free / (line.Length + 1)),
            _ => (0.0, 0.0)
        };
        at += before;
        foreach (LayoutNode child in line)
        {
            if (across)
            {
                child.X = at;
            }
            else
            {
                child.Y = at;
            }
            at += (across ? child.ActualWidth : child.ActualHeight) + Gap + between;
        }
    }

    private double SettledBaseline()
    {
        SetHeight(NaturalHeight);
        return Baseline();
    }

    /// <summary>
    /// From the top to the first line of a text, to that of a container's first child, or else to the bottom edge.
    /// </summary>
    private double Baseline()
    {
        _baselineUsed = true;
        if (_children.Count > 0 && Kind != Kind.Canvas)
        {
            if (Kind != Kind.Grid)
            {
                return _children[0].Y + _children[0].Baseline();
            }
            if (_cells!.All.Count > 0)
            {
                Cell cell = _cells.All[0];
                return (cell.Parent?.Y ?? 0) + cell.Node.Y + cell.Node.Baseline();
            }
        }
        return Kind is Kind.Content or Kind.Shape && Measure is not null ? Measure.Baseline(ActualWidth) : ActualHeight;
    }

    // ---- Grids

    /// <summary>In a grid, the cells of its children, and how wide its columns are.</summary>
    private Cells? _cells;
    private double[] _widths = [];
    /// <summary>Which of its grid's rows a <see cref="Kind.GridRow"/> is.</summary>
    internal int Row;

    /// <summary>Puts a grid's children in cells, and works out what the columns need, in a space if that is known.</summary>
    private Tracks PlaceInCells(double? space)
    {
        // How many equal columns fit, but at least one.
        int count = IsFlexible && space is { } width
            ? (int)Math.Clamp(Math.Floor((width + BetweenColumns) / (MinColumnWidth!.Value + BetweenColumns) + 1e-6), 1, Cells.Limit)
            : 1;
        Cells cells = _cells is { } known && (!IsFlexible || known.Columns.Count == count) ? known : new Cells(this, count);
        if (!IsFlexible || space is not null)
        {
            _cells = cells;
        }
        Need[] needs = new Need[cells.All.Count];
        for (int i = 0; i < needs.Length; i++)
        {
            Cell cell = cells.All[i];
            needs[i] = new Need(cell.Column, cell.ColumnSpan, cell.Node.NaturalWidth, cell.Node.Floor);
        }
        return new Tracks(cells.Columns, BetweenColumns, needs, space, IsFlexible ? MinColumnWidth!.Value : 0);
    }

    private bool Hangs(in Cell cell) => AlignmentIn(cell) == Alignment.Baseline;
    private Alignment AlignmentIn(in Cell cell) => cell.Node.AlignSelf ?? cell.Parent?.RowAlignItems ?? AlignItems;

    /// <summary>The heights of a grid's rows, with what their children need, in a space if that is known.</summary>
    private Tracks RowTracks(double? space)
    {
        double[] lines = Baselines();
        Need[] needs = new Need[_cells!.All.Count];
        for (int i = 0; i < needs.Length; i++)
        {
            Cell cell = _cells.All[i];
            double needed = cell.Node.NaturalHeight;
            if (Hangs(cell))
            {
                needed += lines[cell.Row] - cell.Node.SettledBaseline();
            }
            needs[i] = new Need(cell.Row, cell.RowSpan, needed, needed);
        }
        return new Tracks(_cells.Rows, BetweenRows, needs, space);
    }

    /// <summary>How far below the top of each of a grid's rows its baseline is.</summary>
    private double[] Baselines()
    {
        double[] lines = new double[_cells!.Rows.Count];
        foreach (Cell cell in _cells.All)
        {
            if (Hangs(cell))
            {
                lines[cell.Row] = Math.Max(lines[cell.Row], cell.Node.SettledBaseline());
            }
        }
        return lines;
    }

    /// <summary>Places a grid's children in their cells, at the heights its rows get in a space.</summary>
    private void PlaceRows(double space)
    {
        double[] heights = RowTracks(space).Within(space);
        double[] lines = Baselines();
        foreach (LayoutNode child in _children)
        {
            if (child.Kind == Kind.GridRow)
            {
                child.ActualHeight = heights[child.Row];
                (child.X, child.Y) = (Across, Down + Start(heights, BetweenRows, child.Row));
            }
        }
        foreach (Cell cell in _cells!.All)
        {
            LayoutNode node = cell.Node;
            double used = node.AlignDown(AlignmentIn(cell), Covering(heights, BetweenRows, cell.Row, cell.RowSpan));
            double y = Hangs(cell) ? lines[cell.Row] - node.SettledBaseline() : used;
            double wide = Covering(_widths, BetweenColumns, cell.Column, cell.ColumnSpan);
            double x = Offset(node.JustifySelf ?? JustifyItems, wide - node.ActualWidth) + Start(_widths, BetweenColumns, cell.Column);
            // The place of a child counts from its parent, which is the row if it is in one.
            (node.X, node.Y) = cell.Parent is null ? (x + Across, y + Down + Start(heights, BetweenRows, cell.Row)) : (x, y);
        }
    }

    /// <summary>The size of the columns or rows from one on, with the gaps between them.</summary>
    private static double Covering(double[] sizes, double gap, int at, int span)
    {
        double total = gap * Math.Max(0, span - 1);
        for (int i = at; i < Math.Min(at + span, sizes.Length); i++)
        {
            total += sizes[i];
        }
        return total;
    }

    private static double Start(double[] sizes, double gap, int at) => Covering(sizes, gap, 0, at) + (at > 0 ? gap : 0);

    // ----

    /// <summary>
    /// How wide the outermost element would like to be, and how narrow it can get, for an engine whose own layout is
    /// around it.
    /// </summary>
    public (double Natural, double Least) Widths()
    {
        Refresh();
        return (NaturalWidth, LeastWidth);
    }

    /// <summary>
    /// Works out where everything goes in the space that an app gives it. Without a height, it is as tall as it needs to
    /// be. The space has to be finite. This does nothing if nothing changed since the last time.
    /// </summary>
    public Size Layout(double width, double? height = null)
    {
        Refresh();
        X = Y = 0; // It may have had a place in a parent before.
        SetWidth(StretchesAcross ? LimitWidth(width) : NaturalWidth);
        SetHeight(height is { } tall && StretchesDown ? LimitHeight(tall) : NaturalHeight);
        return new Size(ActualWidth, ActualHeight);
    }
}
