using System.Runtime.InteropServices;

namespace PortableUI.Layout;

/// <summary>A child of a grid in its cell, or in several. Rows and columns count from 0.</summary>
internal readonly record struct Cell(LayoutNode Node, LayoutNode? Parent, int Row, int Column, int RowSpan, int ColumnSpan);

/// <summary>Which cells each child of a grid is in.</summary>
internal sealed class Cells
{
    /// <summary>
    /// No grid has more columns that fit, and no child covers more columns or rows. The schema has the same limit for spans.
    /// </summary>
    public const int Limit = 1000;

    public readonly List<Cell> All = [];
    public readonly List<GridLength> Columns = [];
    public readonly List<GridLength> Rows = [];
    /// <summary>
    /// For each column, the first row in which it is free again. The rows are filled in order, so one number is enough.
    /// </summary>
    private readonly List<int> _freeFrom = [];

    /// <summary><paramref name="count"/> is how many columns fit, if the space decides that.</summary>
    public Cells(LayoutNode grid, int count)
    {
        if (grid.IsFlexible)
        {
            Columns.AddRange(Enumerable.Repeat(GridLength.Fr(1), count));
        }
        else if (grid.Columns is { } columns)
        {
            Columns.AddRange(columns);
        }
        else
        {
            Columns.Add(GridLength.Auto);
        }
        // There are as many as each row needs, so that a heading before it can cover them all.
        foreach (LayoutNode child in grid.Children)
        {
            if (child.Kind == Kind.GridRow)
            {
                Reach(Columns, child.Children.Sum(inner => SpanOf(inner.ColumnSpan)));
            }
        }

        // The next cell for a child outside a row, and the first row that no child or row has started.
        int row = 0, column = 0, next = 0;
        foreach (LayoutNode child in grid.Children)
        {
            if (child.Kind == Kind.GridRow)
            {
                row = next;
                column = 0;
                Reach(Rows, row + 1);
                Rows[row] = child.RowHeight;
                foreach (LayoutNode inner in child.Children)
                {
                    int covered = SpanOf(inner.ColumnSpan);
                    while (!IsFree(row, column, covered))
                    {
                        column++;
                    }
                    Put(new Cell(inner, child, row, column, SpanOf(inner.RowSpan), covered));
                    column += covered;
                }
                // It needs more if children from rows above are in its way.
                Reach(Columns, column);
                next = row + 1;
                (row, column) = (next, 0);
                child.Row = next - 1;
                continue;
            }
            int span = Math.Min(SpanOf(child.ColumnSpan), Columns.Count);
            while (column + span > Columns.Count || !IsFree(row, column, span))
            {
                column++;
                if (column + span > Columns.Count)
                {
                    (row, column) = (row + 1, 0);
                }
            }
            Put(new Cell(child, null, row, column, SpanOf(child.RowSpan), span));
            column += span;
            next = row + 1;
        }
    }

    private static int SpanOf(int span) => Math.Clamp(span, 1, Limit);

    private bool IsFree(int row, int column, int span)
    {
        for (int i = 0; i < span; i++)
        {
            if (column + i < _freeFrom.Count && _freeFrom[column + i] > row)
            {
                return false;
            }
        }
        return true;
    }

    private void Put(Cell cell)
    {
        All.Add(cell);
        int end = cell.Row + cell.RowSpan;
        Reach(Rows, end);
        while (_freeFrom.Count < cell.Column + cell.ColumnSpan)
        {
            _freeFrom.Add(0);
        }
        CollectionsMarshal.AsSpan(_freeFrom).Slice(cell.Column, cell.ColumnSpan).Fill(end);
    }

    private static void Reach(List<GridLength> tracks, int count)
    {
        while (tracks.Count < count)
        {
            tracks.Add(GridLength.Auto);
        }
    }
}

/// <summary>What a child needs of the columns or rows it covers.</summary>
internal readonly record struct Need(int At, int Span, double Natural, double Least)
{
    public int End => At + Span;
}

/// <summary>The sizes of columns or rows, with what their content needs known.</summary>
internal sealed class Tracks
{
    private readonly GridLength[] _sizes;
    private readonly double _gap;

    /// <summary>What each needs, with room to spare and at the least. Shares only have the least one here.</summary>
    private readonly double[] _natural;
    private readonly double[] _least;

    /// <summary>The size of one share with room to spare.</summary>
    private readonly double _share;

    /// <summary>
    /// Percentages are of <paramref name="space"/>, and <c>auto</c> until that is known. No share is smaller than
    /// <paramref name="smallest"/>.
    /// </summary>
    public Tracks(List<GridLength> lengths, double gap, Need[] needs, double? space = null, double smallest = 0)
    {
        int count = lengths.Count;
        _gap = gap;
        _sizes = new GridLength[count];
        _natural = new double[count];
        // Which have had a child to fit. The others are the first to give room to one that covers several.
        bool[] settled = new bool[count];
        for (int i = 0; i < count; i++)
        {
            GridLength size = lengths[i];
            if (size.Unit == LengthUnit.Percent)
            {
                size = space is { } whole ? size.Value / 100 * whole : GridLength.Auto;
            }
            _sizes[i] = size;
            _natural[i] = size.Unit == LengthUnit.Units ? size.Value : size.Unit == LengthUnit.Share ? smallest : 0;
            settled[i] = size.Unit != LengthUnit.Auto;
        }
        _least = [.. _natural];

        double[] most = new double[count];
        double[] limits = new double[count];
        double[] parts = new double[count];
        int span = 0;
        while (NextSpan(needs, span) is var larger && larger > span)
        {
            span = larger;
            Grow(_least, natural: false);
            for (int i = 0; i < count; i++)
            {
                _natural[i] = Math.Max(_natural[i], _least[i]);
            }
            Grow(_natural, natural: true);
            foreach (Need need in needs)
            {
                if (need.Span == span && !CoversShare(need))
                {
                    Array.Fill(settled, true, need.At, need.Span);
                }
            }
        }

        foreach (Need need in needs)
        {
            if (CoversShare(need))
            {
                double shares = 0, rest = need.Natural - gap * (need.Span - 1);
                for (int i = need.At; i < need.End; i++)
                {
                    shares += _sizes[i].Share;
                    rest -= _sizes[i].Unit == LengthUnit.Share ? 0 : _natural[i];
                }
                _share = Math.Max(_share, rest / Math.Max(1, shares));
            }
        }

        // Makes room for the children that cover `span` of them.
        void Grow(double[] result, bool natural)
        {
            Array.Clear(most);
            foreach (Need need in needs)
            {
                if (need.Span != span || CoversShare(need))
                {
                    continue;
                }
                double missing = (natural ? need.Natural : need.Least) - gap * (span - 1);
                int open = 0;
                for (int i = need.At; i < need.End; i++)
                {
                    missing -= result[i];
                    if (_sizes[i].Unit == LengthUnit.Auto)
                    {
                        limits[open++] = settled[i] ? _natural[i] - result[i] : double.PositiveInfinity;
                    }
                }
                ShareOut(limits.AsSpan(0, open), missing, parts.AsSpan(0, open), beyond: true);
                for (int i = need.At, at = 0; i < need.End; i++)
                {
                    if (_sizes[i].Unit == LengthUnit.Auto)
                    {
                        most[i] = Math.Max(most[i], parts[at++]);
                    }
                }
            }
            for (int i = 0; i < count; i++)
            {
                result[i] += most[i];
            }
        }
    }

    private static int NextSpan(Need[] needs, int span)
    {
        int next = span;
        foreach (Need need in needs)
        {
            if (need.Span > span && (next == span || need.Span < next))
            {
                next = need.Span;
            }
        }
        return next;
    }

    private bool CoversShare(Need need)
    {
        for (int i = need.At; i < need.End; i++)
        {
            if (_sizes[i].Unit == LengthUnit.Share)
            {
                return true;
            }
        }
        return false;
    }

    private double Gaps => _gap * Math.Max(0, _sizes.Length - 1);

    /// <summary>What they all take up together, with room to spare.</summary>
    public double Total
    {
        get
        {
            double total = Gaps;
            for (int i = 0; i < _sizes.Length; i++)
            {
                total += _sizes[i].Unit == LengthUnit.Share ? Math.Max(_sizes[i].Share * _share, _natural[i]) : _natural[i];
            }
            return total;
        }
    }

    /// <summary>What they all take up together, at the least.</summary>
    public double Least => _least.Sum() + Gaps;

    /// <summary>The sizes in a space.</summary>
    public double[] Within(double space)
    {
        double free = space - Gaps;
        double[] limits = new double[_sizes.Length];
        double[] sizes = new double[_sizes.Length];
        for (int i = 0; i < sizes.Length; i++)
        {
            limits[i] = _natural[i] - _least[i];
        }
        ShareOut(limits, free - _least.Sum(), sizes, beyond: false);
        double left = free, shares = 0;
        for (int i = 0; i < sizes.Length; i++)
        {
            sizes[i] += _least[i];
            shares += _sizes[i].Share;
            left -= _sizes[i].Unit == LengthUnit.Share ? 0 : sizes[i];
        }
        double one = Math.Max(0, left) / Math.Max(1, shares);
        for (int i = 0; i < sizes.Length; i++)
        {
            if (_sizes[i].Unit == LengthUnit.Share)
            {
                sizes[i] = Math.Max(_sizes[i].Share * one, sizes[i]);
            }
        }
        return sizes;
    }

    /// <summary>
    /// Equal parts of an amount, but none past its limit until all are there. Then they share the rest, if
    /// <paramref name="beyond"/> says so.
    /// </summary>
    private static void ShareOut(ReadOnlySpan<double> limits, double amount, Span<double> parts, bool beyond)
    {
        parts.Clear();
        double left = Math.Max(0, amount);
        while (left > 0)
        {
            int open = 0;
            double part = double.PositiveInfinity;
            for (int i = 0; i < limits.Length; i++)
            {
                if (IsOpen(limits[i], parts[i]))
                {
                    open++;
                    part = Math.Min(part, limits[i] - parts[i]);
                }
            }
            if (open == 0)
            {
                break;
            }
            part = Math.Min(part, left / open);
            for (int i = 0; i < limits.Length; i++)
            {
                parts[i] += IsOpen(limits[i], parts[i]) ? part : 0;
            }
            left -= part * open;
        }
        if (beyond && left > 0)
        {
            foreach (ref double part in parts)
            {
                part += left / limits.Length;
            }
        }

        static bool IsOpen(double limit, double part) => part == 0 ? limit > 0 : limit - part > 1e-9;
    }
}
