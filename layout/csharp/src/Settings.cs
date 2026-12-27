namespace PortableUI.Layout;

/// <summary>What an element is, as far as its size and its children's places go.</summary>
public enum Kind
{
    Row,
    Column,
    Box,
    ZStack,
    Grid,
    GridRow,
    Canvas,

    /// <summary>Text, or a control of the engine's own. It stretches, and gives way in a row that is too narrow.</summary>
    Content,

    /// <summary>It stretches, but doesn't give way.</summary>
    Image,

    /// <summary>A shape, a group or a <c>TextLine</c>. It keeps its own size.</summary>
    Shape
}

public enum Alignment
{
    Stretch,
    Start,
    Center,
    End,
    Baseline
}

public enum JustifyContent
{
    Start,
    Center,
    End,
    SpaceBetween,
    SpaceAround,
    SpaceEvenly
}

public enum LengthUnit
{
    Auto,
    Units,
    Percent,
    Share
}

/// <summary>The width of a grid's column, or the height of its row: <c>40</c>, <c>30%</c>, <c>1fr</c> or <c>auto</c>.</summary>
public readonly record struct GridLength(double Value, LengthUnit Unit)
{
    public static readonly GridLength Auto = new(0, LengthUnit.Auto);
    public static GridLength Percent(double value) => new(value, LengthUnit.Percent);
    public static GridLength Fr(double value) => new(value, LengthUnit.Share);
    public static implicit operator GridLength(double value) => new(value, LengthUnit.Units);

    internal double Share => Unit == LengthUnit.Share ? Value : 0;
}

public readonly record struct Size(double Width, double Height);

/// <summary>What only an engine knows: how big some text is, or one of the engine's own controls.</summary>
public interface IMeasure
{
    /// <summary>
    /// The size in a space of this width, which is infinite when it asks for the natural width. Where it gets the width it
    /// asked for, that is the same number again, without a rounding error, so a text can compare it exactly.
    /// </summary>
    Size Measure(double width);

    /// <summary>The narrowest it can get: the longest word of a text. It is only asked for when space is short.</summary>
    double LeastWidth();

    /// <summary>From the top to the baseline of the first line, at this width.</summary>
    double Baseline(double width);
}
