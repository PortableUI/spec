using System.Text.Json;
using System.Text.Json.Nodes;
using DrawnUi;
using DrawnUi.Draw;
using DrawnUi.Testing;
using DrawnUi.Views;
using SkiaSharp;

// PortableUI Graphics prototype adapter for DrawnUI: reads the neutral JSON, builds DrawnUI shapes, and
// animates on DrawnUI's own frame clock.
if (args[0] == "--layout")
{
    // --layout <out folder>: compares the shared layout code with DrawnUI's own layouts.
    LayoutTrial.Run(args[1..]);
    return;
}
if (args[0] == "--still")
{
    // --still <drawing.json> <out.png>: draws one picture, at two pixels per unit.
    var still = JsonNode.Parse(File.ReadAllText(args[1]))!.AsObject();
    var (w, h) = ((int)still["viewBox"]!["width"]!, (int)still["viewBox"]!["height"]!);
    var stillHost = new HeadlessCanvasHost(w * 2, h * 2, 2, Colors.White);
    var stillView = new DrawingView
    {
        HorizontalOptions = LayoutOptions.Fill,
        VerticalOptions = LayoutOptions.Fill,
    };
    stillHost.Canvas.Content = stillView;
    stillView.Apply(still, w, h);
    stillHost.RenderFrame(16);
    stillHost.RenderFrame(16);
    stillHost.SavePng(args[2]);
    return;
}
const float Scale = 2;
var fonts = args[^1];
SkiaFontManager.Instance.RegisterFont("Inter", Path.Combine(fonts, "Inter-Regular.ttf"));
SkiaFontManager.Instance.RegisterFont(
    "Inter",
    FontWeight.SemiBold,
    Path.Combine(fonts, "Inter-SemiBold.ttf")
);
SkiaFontManager.Instance.Initialize();
JsonObject Load(string path) => JsonNode.Parse(File.ReadAllText(path))!.AsObject();
(HeadlessCanvasHost, DrawingView) Make(JsonObject drawing)
{
    var host = new HeadlessCanvasHost(400, 400, Scale, Colors.White);
    var view = new DrawingView
    {
        HorizontalOptions = LayoutOptions.Fill,
        VerticalOptions = LayoutOptions.Fill,
    };
    host.Canvas.Content = view;
    view.Apply(drawing, 200, 200);
    host.RenderFrame(16);
    host.RenderFrame(16);
    return (host, view);
}
if (args[0] == "--tests")
{
    // --tests <folder>: runs the spec's tests. Exits with 1 if any fails.
    var failed = false;
    foreach (var file in Directory.GetFiles(args[1], "*.json").Order())
    {
        var problems = RunTest(file);
        failed |= problems is { Count: > 0 };
        Console.WriteLine(
            $"{(problems is null ? "skipped" : problems.Count > 0 ? "FAILED" : "passed")} {Path.GetFileName(file)}"
        );
        problems?.ForEach(problem => Console.WriteLine("  " + problem));
    }
    Environment.ExitCode = failed ? 1 : 0;
    return;
}

// <examples folder> <out folder>: draws the gauge at four moments while it rises.
{
    Directory.CreateDirectory(args[1]);
    var (host, view) = Make(Load(Path.Combine(args[0], "gauge.json")));
    void Save(string name) => host.SavePng(Path.Combine(args[1], $"drawnui-{name}.png"));
    Save("000-before");
    view.Apply(Load(Path.Combine(args[0], "gauge-90.json")), 200, 200);
    host.RenderFrame(16);
    for (var t = 50; t <= 1500; t += 50)
    {
        host.RenderFrame(50);
        if (t is 100 or 300 or 1500)
            Save(t.ToString());
    }
}

// What a test shows that differs from what it expects, or null if this adapter can't run it.
List<string>? RunTest(string file)
{
    var test = Load(file);
    if ((bool?)test["reducedMotion"] == true)
        return null;
    JsonObject Sibling(JsonNode path) => Load(Path.Combine(Path.GetDirectoryName(file)!, (string)path!));
    var drawing = Sibling(test["canvas"]!);
    if (drawing["children"]!.AsArray().Any(e => (string?)e!["type"] is not ("Arc" or "TextLine")))
        return null;
    var (host, view) = Make(drawing);
    var problems = new List<string>();
    var now = 0.0;
    foreach (var step in test["steps"]!.AsArray())
    {
        var at = (double)step!["at"]!;
        if (at > now)
            host.RenderFrame(at - now);
        now = at;
        if (step["update"] is { } update)
        {
            var wasMoving = view.IsMoving;
            view.Apply(Sibling(update), 200, 200);
            // What was at rest starts with the next frame.
            if (!wasMoving)
                host.RenderFrame(0.0001);
        }
        foreach (var (pointer, expected) in step["shows"]?.AsObject() ?? [])
        {
            var shown = view.Shown(pointer);
            if (shown is null)
                return null;
            var same = shown is double number
                ? Math.Abs(number - (double)expected!) <= 0.001
                : Near((Color)shown, DrawingView.C((string)expected!));
            if (!same)
                problems.Add($"{pointer} at {at} ms is {shown}, not {expected}");
        }
    }
    return problems;
}

static bool Near(Color a, Color b)
{
    const double Step = 1.01 / 255;
    return Math.Abs(a.Red - b.Red) <= Step
        && Math.Abs(a.Green - b.Green) <= Step
        && Math.Abs(a.Blue - b.Blue) <= Step
        && Math.Abs(a.Alpha - b.Alpha) <= Step;
}

class DrawingView : SkiaLayout
{
    readonly List<SkiaControl> _items = new();
    readonly Dictionary<(int, string), Track> _tracks = new();
    Ticker? _ticker;

    // The time of the last frame, while something moves.
    long? _now;

    public bool IsMoving => _now is not null;

    public DrawingView()
    {
        Type = LayoutType.Absolute;
    }

    /// <summary>A transition's timing for one group. A transition that leaves it out gets the default one.</summary>
    static JsonNode? Timing(JsonObject? transition, string group, string fallback) =>
        transition is null ? null : transition[group] ?? new JsonObject { ["type"] = fallback };

    /// <summary>The value the shape has now, for a JSON Pointer into the drawing. Null if the adapter can't read it.</summary>
    public object? Shown(string pointer)
    {
        var parts = pointer.Split('/', 4);
        return (_items[int.Parse(parts[2])], parts[3]) switch
        {
            (SkiaShape arc, "sweepAngle") => (double)arc.Value2,
            (SkiaShape arc, "stroke") => arc.StrokeColor,
            _ => null,
        };
    }

    static double N(JsonObject o, string k, double d = 0) => o[k]?.GetValue<double>() ?? d;

    public static Color C(string s) => Color.FromArgb(s.Length == 9 ? "#" + s[7..] + s[1..7] : s);

    static SKStrokeCap Cap(string? s) =>
        s switch
        {
            "round" => SKStrokeCap.Round,
            "square" => SKStrokeCap.Square,
            _ => SKStrokeCap.Butt,
        };

    public void Apply(JsonObject d, double w, double h)
    {
        var box = d["viewBox"]!.AsObject();
        var s = Math.Min(w / N(box, "width"), h / N(box, "height"));
        var kids = d["children"]!.AsArray();
        var first = _items.Count == 0;
        for (var i = 0; i < kids.Count; i++)
        {
            var o = kids[i]!.AsObject();
            var idx = i;
            switch (o["type"]!.GetValue<string>())
            {
                case "Arc":
                {
                    var sw = N(o, "strokeWidth", 1) * s;
                    var r = N(o, "r") * s;
                    if (first)
                    {
                        var a = new SkiaShape
                        {
                            Type = ShapeType.Arc,
                            BackgroundColor = Colors.Transparent,
                        };
                        _items.Add(a);
                        AddSubView(a);
                    }
                    var x = (SkiaShape)_items[i];
                    x.StrokeWidth = sw;
                    x.StrokeCap = Cap((string?)o["strokeLineCap"]);
                    x.Value1 = N(o, "startAngle");
                    x.WidthRequest = x.HeightRequest = 2 * r + sw;
                    x.Margin = new Thickness(
                        N(o, "cx") * s - r - sw / 2,
                        N(o, "cy") * s - r - sw / 2,
                        0,
                        0
                    );
                    var tr = o["transition"]?.AsObject();
                    Set(
                        (idx, "sweep"),
                        new[] { N(o, "sweepAngle") },
                        Timing(tr, "movement", "spring"),
                        v => x.Value2 = v[0],
                        first,
                        tr is null ? null : N(tr, "delay")
                    );
                    Set(
                        (idx, "color"),
                        Lab.From(C(o["stroke"]!.GetValue<string>())),
                        Timing(tr, "appearance", "tween"),
                        v => x.StrokeColor = Lab.To(v),
                        first,
                        tr is null ? null : N(tr, "delay")
                    );
                    break;
                }
                case "TextLine":
                {
                    if (first)
                    {
                        var l = new SkiaLabel
                        {
                            HorizontalOptions = LayoutOptions.Center,
                            MaxLines = 1,
                        };
                        _items.Add(l);
                        AddSubView(l);
                    }
                    var t = (SkiaLabel)_items[i];
                    t.Text = o["text"]!.GetValue<string>();
                    t.FontSize = N(o, "fontSize", 16) * s;
                    t.FontFamily = "Inter";
                    t.FontWeight = (int)N(o, "fontWeight", 400);
                    t.TextColor = C(o["fill"]!.GetValue<string>());
                    using var f = new SKFont(
                        SkiaFontManager.Instance.GetFont("Inter", (int)N(o, "fontWeight", 400)),
                        (float)t.FontSize
                    );
                    t.Margin = new Thickness(0, N(o, "y") * s + f.Metrics.Ascent, 0, 0);
                    break;
                }
                default:
                    throw new NotSupportedException();
            }
        }
    }

    void Set((int, string) k, double[] target, JsonNode? timing, Action<double[]> put, bool first, double? delay)
    {
        if (first)
        {
            _tracks[k] = new Track(target, put);
            put(target);
            return;
        }
        var t = _tracks[k];
        if (t.Target.SequenceEqual(target))
            return;
        t.Retarget(target, timing as JsonObject, _now, delay);
        _ticker ??= new Ticker(this, ns =>
        {
            var busy = false;
            foreach (var q in _tracks.Values)
                busy |= q.Tick(ns);
            _now = busy ? ns : null;
            Repaint();
            return !busy;
        });
        _ticker.Start();
    }
}

class Ticker(IDrawnBase p, Func<long, bool> tick) : AnimatorBase(p)
{
    public override bool TickFrame(long ns)
    {
        var done = tick(ns);
        if (done)
            Stop();
        return done;
    }
}

class Track(double[] v, Action<double[]> put)
{
    public double[] Target = v;
    double[] _shown = (double[])v.Clone(),
        _speed = new double[v.Length],
        _y0 = v,
        _v0 = v;
    long? _start;
    long _delay;
    bool _active,
        _waiting;
    JsonObject? _tm;

    // Without a time, it starts with the next frame. Only a value at rest waits, and a new target doesn't make the wait longer.
    // Without a delay, there is no transition, and a wait is over.
    public void Retarget(double[] target, JsonObject? tm, long? now, double? delay)
    {
        Target = target;
        _tm = tm;
        _y0 = _shown.Zip(target, (a, b) => a - b).ToArray();
        _v0 = (double[])_speed.Clone();
        if (!_waiting || delay is null)
        {
            _waiting = !_active && delay > 0;
            _delay = _waiting ? (long)(delay!.Value * 1e6) : 0;
            _start = now + _delay;
        }
        _active = true;
    }

    public bool Tick(long ns)
    {
        if (!_active)
            return false;
        _start ??= ns + _delay;
        if (_waiting && ns < _start)
            return true;
        _waiting = false;
        var t = (ns - _start.Value) / 1e6;
        var kind = _tm?["type"]?.GetValue<string>() ?? "none";
        // With a duration of 0, a spring or a tween changes at once.
        var done = kind == "none" || _tm!["duration"]?.GetValue<double>() == 0;
        if (!done && kind == "spring")
        {
            var d = _tm!["duration"]?.GetValue<double>() ?? 400;
            var b = _tm["bounce"]?.GetValue<double>() ?? 0;
            done = true;
            var w = 2 * Math.PI / d;
            for (var i = 0; i < Target.Length; i++)
            {
                var (y, v) = Spring(w, 1 - b, _y0[i], _v0[i], t);
                _shown[i] = Target[i] + y;
                _speed[i] = v;
                done &= Math.Abs(y) < .001 && Math.Abs(v) / w < .001;
            }
        }
        else if (!done && kind == "tween")
        {
            var d = _tm!["duration"]?.GetValue<double>() ?? 200;
            var e = _tm["easing"];
            var p = Bezier(
                Math.Min(1, t / d),
                (double?)e?["x1"] ?? .2,
                (double?)e?["y1"] ?? 0,
                (double?)e?["x2"] ?? 0,
                (double?)e?["y2"] ?? 1
            );
            for (var i = 0; i < Target.Length; i++)
                _shown[i] = Target[i] + _y0[i] * (1 - p);
            done = t >= d;
        }
        if (done)
        {
            _shown = (double[])Target.Clone();
            Array.Clear(_speed);
            _active = false;
        }
        put(_shown);
        return _active;
    }

    static (double, double) Spring(double w, double z, double y0, double v0, double t)
    {
        if (z >= 1)
        {
            var B1 = v0 + w * y0;
            var e1 = Math.Exp(-w * t);
            return (e1 * (y0 + B1 * t), e1 * (B1 - w * (y0 + B1 * t)));
        }
        var wd = w * Math.Sqrt(1 - z * z);
        var B = (v0 + z * w * y0) / wd;
        var e = Math.Exp(-z * w * t);
        var c = Math.Cos(wd * t);
        var s = Math.Sin(wd * t);
        return (e * (y0 * c + B * s), e * ((B * wd - z * w * y0) * c - (y0 * wd + z * w * B) * s));
    }

    static double Bezier(double x, double x1, double y1, double x2, double y2)
    {
        double lo = 0,
            hi = 1;
        for (var i = 0; i < 50; i++)
        {
            var m = (lo + hi) / 2;
            if (F(m, x1, x2) < x)
                lo = m;
            else
                hi = m;
        }
        return F((lo + hi) / 2, y1, y2);
    }

    static double F(double u, double a, double b) =>
        3 * (1 - u) * (1 - u) * u * a + 3 * (1 - u) * u * u * b + u * u * u;
}

static class Lab
{ // OKLab, premultiplied
    static double L(double c) => c <= .04045 ? c / 12.92 : Math.Pow((c + .055) / 1.055, 2.4);

    static double G(double c) => c <= .0031308 ? c * 12.92 : 1.055 * Math.Pow(c, 1 / 2.4) - .055;

    public static double[] From(Color c)
    {
        double r = L(c.Red),
            g = L(c.Green),
            b = L(c.Blue),
            a = c.Alpha;
        var l = Math.Cbrt(.4122214708 * r + .5363325363 * g + .0514459929 * b);
        var m = Math.Cbrt(.2119034982 * r + .6806995451 * g + .1073969566 * b);
        var s = Math.Cbrt(.0883024619 * r + .2817188376 * g + .6299787005 * b);
        return new[]
        {
            a * (.2104542553 * l + .7936177850 * m - .0040720468 * s),
            a * (1.9779984951 * l - 2.4285922050 * m + .4505937099 * s),
            a * (.0259040371 * l + .7827717662 * m - .8086757660 * s),
            a,
        };
    }

    public static Color To(double[] v)
    {
        var a = v[3];
        if (a <= 0)
            return Colors.Transparent;
        double L0 = v[0] / a,
            A = v[1] / a,
            B = v[2] / a;
        var l = Math.Pow(L0 + .3963377774 * A + .2158037573 * B, 3);
        var m = Math.Pow(L0 - .1055613458 * A - .0638541728 * B, 3);
        var s = Math.Pow(L0 - .0894841775 * A - 1.2914855480 * B, 3);
        float K(double x) => (float)G(Math.Clamp(x, 0, 1));
        return new Color(
            K(4.0767416621 * l - 3.3077115913 * m + .2309699292 * s),
            K(-1.2684380046 * l + 2.6097574011 * m - .3413193965 * s),
            K(-.0041960863 * l - .7034186147 * m + 1.7076147010 * s),
            (float)a
        );
    }
}
