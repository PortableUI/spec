using DrawnUi;
using System.Collections.Concurrent;
using System.Diagnostics;
using DrawnUi.Controls;
using DrawnUi.Draw;
using DrawnUi.Testing;
using DrawnUi.Views;
using PortableUI.Layout;
using SkiaSharp;

/// <summary>
/// Compares PortableUI's shared layout code with DrawnUI's own layouts, on the same message card:
///
///   dotnet run -c Release -- --layout [folder for pictures] [fonts folder]
/// </summary>
internal static class LayoutTrial
{
    private const float Scale = 2;
    private const int Width = 400;

    public static void Run(string[] args)
    {
        Directory.CreateDirectory(args[0]);
        foreach ((string file, FontWeight weight) in new[] { ("Inter-Regular", FontWeight.Regular), ("Inter-SemiBold", FontWeight.SemiBold) })
        {
            SkiaFontManager.Instance.RegisterFont("Inter", weight, Path.Combine(args[1], file + ".ttf"));
        }
        SkiaFontManager.Instance.Initialize();
        foreach (bool portable in new[] { false, true })
        {
            Picture(portable, Path.Combine(args[0], portable ? "portable.png" : "drawnui.png"));
        }
        Nested(args[0]);
        Screens();
        Lists();
    }

    // ---- DrawnUI's controls in a shared layout, and a shared layout in DrawnUI's grid

    /// <summary>Settings, each with a text, a switch and a button, and below them a card beside another button.</summary>
    private sealed class Settings
    {
        public readonly SkiaControl View;
        public readonly List<SkiaButton> Buttons = [];
        public readonly List<Card> Cards = [];
        public readonly List<SkiaControl> Controls = [];

        public Settings(bool portable, int count)
        {
            PortableLayout layout = new() { HorizontalOptions = LayoutOptions.Fill, Root = new LayoutNode(Kind.Column) { Gap = 10 } };
            SkiaStack stack = new() { Spacing = 10 };
            for (int i = 0; i < count; i++)
            {
                SkiaLabel text = Card.Label(14, FontWeight.Regular);
                text.Text = Message.Make(i).Text;
                SkiaSwitch toggle = new() { WidthRequest = 50, HeightRequest = 32 };
                SkiaButton button = new($"Button {i}");
                Buttons.Add(button);
                Card card = portable ? new PortableCard() : new DrawnCard();
                card.Show(Message.Make(i));
                Cards.Add(card);
                SkiaGrid grid = Grid([DrawnUi.Draw.GridLength.Star, DrawnUi.Draw.GridLength.Auto], card.View, new SkiaButton("More"));
                grid.HorizontalOptions = LayoutOptions.Fill;
                Controls.AddRange([text, toggle, button, grid]);
                if (portable)
                {
                    LayoutNode row = new(Kind.Row) { Gap = 10, AlignItems = Alignment.Center };
                    LayoutNode content = layout.Content(text);
                    content.Grow = 1;
                    row.Add(content);
                    row.Add(layout.Content(toggle));
                    row.Add(layout.Content(button));
                    layout.Root.Add(row);
                    layout.Root.Add(layout.Content(grid));
                }
                else
                {
                    text.HorizontalOptions = LayoutOptions.Fill;
                    text.VerticalOptions = toggle.VerticalOptions = button.VerticalOptions = LayoutOptions.Center;
                    stack.AddSubView(Grid([DrawnUi.Draw.GridLength.Star, DrawnUi.Draw.GridLength.Auto, DrawnUi.Draw.GridLength.Auto], text, toggle, button));
                    stack.AddSubView(grid);
                }
            }
            View = portable ? layout : stack;
        }

        private static SkiaGrid Grid(DrawnUi.Draw.GridLength[] columns, params SkiaControl[] children)
        {
            SkiaGrid grid = new() { ColumnSpacing = 10 };
            foreach (DrawnUi.Draw.GridLength column in columns)
            {
                grid.ColumnDefinitions.Add(new ColumnDefinition(column));
            }
            for (int i = 0; i < children.Length; i++)
            {
                grid.SetColumn(children[i], i);
                grid.AddSubView(children[i]);
            }
            return grid;
        }
    }

    private static void Nested(string folder)
    {
        foreach (bool portable in new[] { false, true })
        {
            using HeadlessCanvasHost host = new((int)(Width * Scale), (int)(700 * Scale), Scale, Colors.White);
            Settings settings = new(portable, 2);
            host.Canvas.Content = new SkiaScroll { HorizontalOptions = LayoutOptions.Fill, VerticalOptions = LayoutOptions.Fill, Content = settings.View };
            Draw("before");
            settings.Buttons[0].Text = "A longer name";
            settings.Cards[0].Text.Text = Message.Make(3).Text;
            Draw("after");
            // The second button is in a DrawnUI layout or in a shared one, and moved down when the card above it grew.
            int taps = 0;
            settings.Buttons[1].Tapped += (_, _) => taps++;
            SKRect place = settings.Buttons[1].DrawingRect;
            new GestureRobot(host).Tap(place.MidX / Scale, place.MidY / Scale);
            host.RenderFrame();
            Console.WriteLine($"{(portable ? "Shared code" : "DrawnUI's layouts")}: a button at {place} was tapped {taps} time(s)");

            void Draw(string name)
            {
                host.RenderFrame();
                host.RenderFrame();
                host.SavePng(Path.Combine(folder, $"nested-{(portable ? "portable" : "drawnui")}-{name}.png"));
            }
        }

        Console.WriteLine("Laying out 50 settings with DrawnUI's controls, in milliseconds (the median)");
        Console.WriteLine($"{"",-52}{"first",8}{"a button",10}{"a card",8}{"new width",11}");
        for (int round = 0; round < 2; round++)
        {
            foreach (bool portable in new[] { false, true })
            {
                double first = Median(20, () => new Settings(portable, 50).View, view => Measure(view, Width));
                Settings settings = new(portable, 50);
                SkiaControl view = settings.View;
                Measure(view, Width);
                int i = 0;
                double button = Median(200, () => settings.Buttons[i * 7 % 50].Text = $"Button {i++}", _ => Measure(view, Width));
                double card = Median(200, () => settings.Cards[i * 7 % 50].Text.Text = Message.Make(i++).Text, _ => Measure(view, Width));
                double width = Median(40, () => i++, _ => Measure(view, Width - i % 2 * 40));
                if (round > 0)
                {
                    Console.WriteLine($"{(portable ? "Shared code" : "DrawnUI's layouts"),-52}{first,8:0.0}{button,10:0.00}{card,8:0.00}{width,11:0.0}");
                }
            }
        }
        Console.WriteLine();
    }

    // ---- A screen with 100 cards. This only times the layout, not the drawing.

    private enum How { DrawnUI, Cards, Screen }

    private static void Screens()
    {
        Console.WriteLine("Laying out 100 cards, in milliseconds (the median)");
        Console.WriteLine($"{"",-52}{"first",8}{"no change",11}{"a digit",9}{"a line more",13}{"new width",11}");
        (How How, string Name)[] ways =
        [
            (How.DrawnUI, "DrawnUI's layouts"),
            (How.Cards, "Shared code for each card, DrawnUI's stack around"),
            (How.Screen, "Shared code for the whole screen")
        ];
        for (int round = 0; round < 2; round++) // The first round is to warm up.
        {
            foreach ((How how, string name) in ways)
            {
                double first = Median(30, () => Build(how).View, view => Measure(view, Width));
                (SkiaControl view, List<Card> cards) = Build(how);
                Measure(view, Width);
                int i = 0;
                double none = Median(300, () => view, view => Measure(view, Width));
                double digit = Median(300, () => Change(() => cards[i * 7 % 100].Time.Text = $"1:{10 + i++ % 47}"), _ => Measure(view, Width));
                double line = Median(300, () => Change(() => cards[i * 7 % 100].Text.Text = Message.Make(i++).Text), _ => Measure(view, Width));
                double width = Median(60, () => Change(() => i++), _ => Measure(view, Width - i % 2 * 40));
                if (round > 0)
                {
                    Console.WriteLine($"{name,-52}{first,8:0.00}{none,11:0.0000}{digit,9:0.000}{line,13:0.000}{width,11:0.00}");
                }
            }
        }

        static object? Change(Action change)
        {
            change();
            return null;
        }
    }

    private static (SkiaControl View, List<Card> Cards) Build(How how)
    {
        List<Card> cards = [];
        PortableLayout screen = new() { HorizontalOptions = LayoutOptions.Fill, Root = new LayoutNode(Kind.Column) { Gap = 8 } };
        SkiaStack stack = new() { Spacing = 8 };
        for (int i = 0; i < 100; i++)
        {
            Card card = how switch
            {
                How.DrawnUI => new DrawnCard(),
                How.Cards => new PortableCard(),
                _ => new PortableCard(screen)
            };
            card.Show(Message.Make(i));
            cards.Add(card);
            if (how != How.Screen)
            {
                stack.AddSubView(card.View);
            }
        }
        return (how == How.Screen ? screen : stack, cards);
    }

    private static void Measure(SkiaControl view, int width) => view.Measure(width * Scale, float.PositiveInfinity, Scale);

    private static double Median<T>(int count, Func<T> prepare, Action<T> run)
    {
        double[] times = new double[count];
        for (int i = 0; i < count; i++)
        {
            T value = prepare();
            long start = Stopwatch.GetTimestamp();
            run(value);
            times[i] = Stopwatch.GetElapsedTime(start).TotalMilliseconds;
        }
        Array.Sort(times);
        return times[count / 2];
    }

    // ---- A list of 1,000 cards of different heights, which DrawnUI makes when they come on screen

    private static void Lists()
    {
        Console.WriteLine();
        Console.WriteLine("Scrolling through 1,000 cards, in milliseconds");
        Console.WriteLine($"{"",-20}{"first frame",12}{"a frame",9}{"slowest 1%",12}{"layout, in all",16}{"layouts",9}{"cards made",12}");
        for (int round = 0; round < 4; round++) // The first round is to warm up.
        {
            foreach (bool portable in new[] { false, true })
            {
                string result = Scroll(portable, last: round == 0 ? 300 : 999);
                if (round > 0)
                {
                    Console.WriteLine($"{(portable ? "Shared code" : "DrawnUI's layouts"),-20}{result}");
                }
            }
        }
    }

    private static string Scroll(bool portable, int last)
    {
        using HeadlessCanvasHost host = new((int)(Width * Scale), (int)(800 * Scale), Scale, Colors.White);
        int made = 0;
        SkiaLayout list = new SkiaStack
        {
            Spacing = 8,
            RecyclingTemplate = RecyclingTemplate.Enabled,
            MeasureItemsStrategy = MeasuringStrategy.MeasureVisible,
            ItemTemplate = new DataTemplate(() =>
            {
                Interlocked.Increment(ref made);
                return new Cell(portable ? new PortableCard() : new DrawnCard());
            }),
            ItemsSource = Enumerable.Range(0, 1000).Select(Message.Make).ToList()
        };
        SkiaScroll scroll = new()
        {
            Orientation = ScrollOrientation.Vertical,
            HorizontalOptions = LayoutOptions.Fill,
            VerticalOptions = LayoutOptions.Fill,
            Content = list
        };
        host.Canvas.Content = scroll;
        Cell.Times.Clear();
        double first = Frame();
        List<double> frames = [];
        while (list.LastVisibleIndex < last && frames.Count < 5000)
        {
            scroll.ScrollTo(0, scroll.ViewportOffsetY - 60, 0, true);
            double frame = Frame();
            frames.Add(frame);
            // DrawnUI measures the next cards on another thread, which needs the time that a real frame has.
            Thread.Sleep((int)Math.Max(1, 9 - frame));
        }
        frames.Sort();
        return $"{first,12:0.0}{frames.Average(),9:0.00}{frames[frames.Count * 99 / 100],12:0.0}{Cell.Times.Sum(),16:0}{Cell.Times.Count,9}{made,12}";

        double Frame()
        {
            long start = Stopwatch.GetTimestamp();
            host.RenderFrame();
            return Stopwatch.GetElapsedTime(start).TotalMilliseconds;
        }
    }

    /// <summary>A row of the list, which shows another message when it is used again.</summary>
    private sealed class Cell : SkiaDynamicDrawnCell
    {
        private readonly Card _card;
        public static readonly ConcurrentBag<double> Times = [];

        public Cell(Card card)
        {
            _card = card;
            HorizontalOptions = LayoutOptions.Fill;
            UseCache = SkiaCacheType.Image;
            AddSubView(card.View);
        }

        protected override void SetContent(object context) => _card.Show((Message)context);

        public override ScaledSize OnMeasuring(float width, float height, float scale)
        {
            long start = Stopwatch.GetTimestamp();
            ScaledSize size = base.OnMeasuring(width, height, scale);
            Times.Add(Stopwatch.GetElapsedTime(start).TotalMilliseconds);
            return size;
        }
    }

    private static void Picture(bool portable, string file)
    {
        using HeadlessCanvasHost host = new((int)(Width * Scale), (int)(700 * Scale), Scale, Colors.White);
        SkiaStack list = new() { Spacing = 8 };
        for (int i = 0; i < 6; i++)
        {
            Card card = portable ? new PortableCard() : new DrawnCard();
            card.Show(Message.Make(i));
            list.AddSubView(card.View);
        }
        host.Canvas.Content = list;
        host.RenderFrame();
        host.RenderFrame();
        host.SavePng(file);
    }
}

internal sealed record Message(string Name, string Time, string Text, string First, string Second)
{
    private static readonly string[] Words =
        "the layout of a card like this one has to be the same in every engine whatever font size or screen it is on".Split(' ');

    public static Message Make(int i) => new(
        Words[i % Words.Length] + " " + Words[i * 7 % Words.Length],
        $"{i % 24}:{i * 13 % 60:00}",
        string.Join(' ', Enumerable.Range(i, 4 + i * 11 % 37).Select(at => Words[at * 5 % Words.Length])),
        Words[i * 3 % Words.Length],
        Words[i * 11 % Words.Length]);
}

/// <summary>A card with a picture, a name, a time, a text that wraps, and two tags: ten controls that show something.</summary>
internal abstract class Card
{
    protected readonly SkiaShape Panel = new() { Type = ShapeType.Rectangle, CornerRadius = 12, BackgroundColor = Color.FromArgb("#f1f4f9") };
    protected readonly SkiaShape Avatar = new() { Type = ShapeType.Circle, BackgroundColor = Color.FromArgb("#4c6ef5"), LockRatio = 1 };
    protected readonly SkiaLabel Name = Label(16, FontWeight.SemiBold);
    public readonly SkiaLabel Time = Label(12, FontWeight.Regular);
    public readonly SkiaLabel Text = Label(14, FontWeight.Regular);
    protected readonly (SkiaShape Shape, SkiaLabel Label)[] Tags = [Tag(), Tag()];

    public abstract SkiaControl View { get; }

    public void Show(Message message)
    {
        Name.Text = message.Name;
        Time.Text = message.Time;
        Text.Text = message.Text;
        Tags[0].Label.Text = message.First;
        Tags[1].Label.Text = message.Second;
    }

    public static SkiaLabel Label(double size, FontWeight weight) => new()
    {
        FontFamily = "Inter", FontSize = size, FontWeight = (int)weight, TextColor = Color.FromArgb("#1b1f27")
    };

    private static (SkiaShape, SkiaLabel) Tag() =>
        (new SkiaShape { Type = ShapeType.Rectangle, CornerRadius = 8, BackgroundColor = Color.FromArgb("#d7defc") }, Label(12, FontWeight.Regular));
}

/// <summary>The card with DrawnUI's own layouts, as its guide says to build one.</summary>
internal sealed class DrawnCard : Card
{
    public override SkiaControl View => Panel;

    public DrawnCard()
    {
        Panel.HorizontalOptions = LayoutOptions.Fill;
        Panel.Padding = new Thickness(12);
        Avatar.WidthRequest = Avatar.HeightRequest = 40;
        Name.HorizontalOptions = LayoutOptions.Start;
        Name.VerticalOptions = LayoutOptions.Center;
        Time.HorizontalOptions = LayoutOptions.End;
        Time.VerticalOptions = LayoutOptions.Center;
        Text.HorizontalOptions = LayoutOptions.Fill;
        SkiaRow heading = new() { HorizontalOptions = LayoutOptions.Fill, Spacing = 8, Children = [Name, Time] };
        SkiaRow tags = new() { Spacing = 6 };
        foreach ((SkiaShape shape, SkiaLabel label) in Tags)
        {
            shape.Padding = new Thickness(8, 3);
            shape.AddSubView(label);
            tags.AddSubView(shape);
        }
        SkiaStack column = new() { Spacing = 6, Children = [heading, Text, tags] };
        Panel.AddSubView(new SkiaRow { HorizontalOptions = LayoutOptions.Fill, Spacing = 12, Children = [Avatar, column] });
    }
}

/// <summary>The card with PortableUI's layout. Only what shows something is a control.</summary>
internal sealed class PortableCard : Card
{
    public override SkiaControl View { get; }

    /// <summary>In a layout of its own, or in the column of a layout that has more of them.</summary>
    public PortableCard(PortableLayout? around = null)
    {
        PortableLayout layout = around ?? new() { HorizontalOptions = LayoutOptions.Fill };
        View = layout;
        LayoutNode row = new(Kind.Row) { Gap = 12, PaddingHorizontal = 12, PaddingVertical = 12, AlignItems = Alignment.Start };
        layout.Fill(Panel, row);
        if (around is null)
        {
            layout.Root = row;
        }
        else
        {
            around.Root.Add(row);
        }
        row.Add(layout.Fill(Avatar, new LayoutNode(Kind.Shape) { Width = 40, Height = 40 }));
        LayoutNode heading = new(Kind.Row) { Gap = 8, AlignItems = Alignment.Center, JustifyContent = JustifyContent.SpaceBetween };
        heading.Add(layout.Content(Name));
        heading.Add(layout.Content(Time));
        LayoutNode tags = new(Kind.Row) { Gap = 6 };
        foreach ((SkiaShape shape, SkiaLabel label) in Tags)
        {
            LayoutNode box = layout.Fill(shape, new LayoutNode(Kind.Box) { PaddingHorizontal = 8, PaddingVertical = 3 });
            box.Add(layout.Content(label));
            tags.Add(box);
        }
        LayoutNode column = new(Kind.Column) { Gap = 6, Grow = 1 };
        column.Add(heading);
        column.Add(layout.Content(Text));
        column.Add(tags);
        row.Add(column);
    }
}
