using System.Text.Json;
using System.Text.Json.Nodes;
using DrawnUi;
using DrawnUi.Draw;
using DrawnUi.Testing;
using DrawnUi.Views;
using SkiaSharp;

// PortableUI Graphics prototype adapter for DrawnUI: reads the neutral JSON, builds DrawnUI shapes, and
// animates on DrawnUI's own frame clock.
if (args[0] == "--still")
{
    // --still <drawing.json> <out.png>: draws one picture, at two pixels per unit.
    var still = JsonNode.Parse(File.ReadAllText(args[1]))!.AsObject();
    var (w, h) = ((int)still["viewWidth"]!, (int)still["viewHeight"]!);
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
var outDir = args[1];
Directory.CreateDirectory(outDir);
JsonObject Load(string n) => JsonNode.Parse(File.ReadAllText(Path.Combine(args[0], n)))!.AsObject();
var low = Load("gauge.json");
var high = Load("gauge-90.json");
const float Scale = 2;
SkiaFontManager.Instance.RegisterFont("Inter", Path.Combine(args[2], "Inter-Regular.ttf"));
SkiaFontManager.Instance.RegisterFont(
    "Inter",
    FontWeight.SemiBold,
    Path.Combine(args[2], "Inter-SemiBold.ttf")
);
SkiaFontManager.Instance.Initialize();
(HeadlessCanvasHost, DrawingView) Make()
{
    var host = new HeadlessCanvasHost(400, 400, Scale, Colors.White);
    var view = new DrawingView
    {
        HorizontalOptions = LayoutOptions.Fill,
        VerticalOptions = LayoutOptions.Fill,
    };
    host.Canvas.Content = view;
    view.Apply(low, 200, 200);
    host.RenderFrame(16);
    host.RenderFrame(16);
    return (host, view);
}
void Save(HeadlessCanvasHost h, string n) => h.SavePng(Path.Combine(outDir, n));
{
    var (h, v) = Make();
    Save(h, "drawnui-000-before.png");
    v.Apply(high, 200, 200);
    var line = "rise ";
    h.RenderFrame(16);
    line += $"0:{v.Shown(1):F3} ";
    for (var t = 50; t <= 1500; t += 50)
    {
        h.RenderFrame(50);
        if (t is 50 or 100 or 200 or 300 or 500 or 1500)
            line += $"{t}:{v.Shown(1):F3} ";
        if (t is 100 or 300 or 1500)
            Save(h, $"drawnui-{t}.png");
    }
    Console.WriteLine(line + "running=" + v.Running);
}
{
    var (h, v) = Make();
    v.Apply(high, 200, 200);
    h.RenderFrame(16);
    h.RenderFrame(50);
    h.RenderFrame(50);
    var line = $"interrupt at:{v.Shown(1):F3} ";
    v.Apply(low, 200, 200);
    h.RenderFrame(0.0001);
    for (var t = 25; t <= 1500; t += 25)
    {
        h.RenderFrame(25);
        if (t is 25 or 50 or 100 or 300 or 1500)
            line += $"{t}:{v.Shown(1):F3} ";
    }
    Console.WriteLine(line);
}

class DrawingView : SkiaLayout
{
    readonly List<SkiaControl> _items = new();
    readonly Dictionary<(int, string), Track> _tracks = new();
    Ticker? _ticker;
    public bool Running => _ticker?.IsRunning ?? false;

    public DrawingView()
    {
        Type = LayoutType.Absolute;
    }

    public double Shown(int i) => ((SkiaShape)_items[i]).Value2;

    static double N(JsonObject o, string k, double d = 0) => o[k]?.GetValue<double>() ?? d;

    static Color C(string s) => Color.FromArgb(s.Length == 9 ? "#" + s[7..] + s[1..7] : s);

    static SKStrokeCap Cap(string? s) =>
        s switch
        {
            "round" => SKStrokeCap.Round,
            "square" => SKStrokeCap.Square,
            _ => SKStrokeCap.Butt,
        };

    public void Apply(JsonObject d, double w, double h)
    {
        var s = Math.Min(w / N(d, "viewWidth", w), h / N(d, "viewHeight", h));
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
                    var st = o["stroke"]!.AsObject();
                    var sw = N(st, "width", 1) * s;
                    var r = N(o, "radius") * s;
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
                    x.StrokeCap = Cap((string?)st["cap"]);
                    x.BackgroundColor = o["fill"] is JsonObject fill
                        ? C(fill["color"]!.GetValue<string>())
                        : Colors.Transparent;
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
                        tr?["movement"],
                        v => x.Value2 = v[0],
                        first
                    );
                    Set(
                        (idx, "color"),
                        Lab.From(C(st["paint"]!["color"]!.GetValue<string>())),
                        tr?["appearance"],
                        v => x.StrokeColor = Lab.To(v),
                        first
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
                    t.FontSize = N(o, "size", 16) * s;
                    t.FontFamily = "Inter";
                    t.FontWeight = (int)N(o, "weight", 400);
                    t.TextColor = C(o["fill"]!["color"]!.GetValue<string>());
                    using var f = new SKFont(
                        SkiaFontManager.Instance.GetFont("Inter", (int)N(o, "weight", 400)),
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

    void Set((int, string) k, double[] target, JsonNode? timing, Action<double[]> put, bool first)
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
        t.Retarget(target, timing as JsonObject);
        _ticker ??= new Ticker(this, ns =>
        {
            var busy = false;
            foreach (var q in _tracks.Values)
                busy |= q.Tick(ns);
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
    long _start = -1;
    bool _active;
    JsonObject? _tm;

    public void Retarget(double[] target, JsonObject? tm)
    {
        Target = target;
        _tm = tm;
        _y0 = _shown.Zip(target, (a, b) => a - b).ToArray();
        _v0 = (double[])_speed.Clone();
        _start = -1;
        _active = true;
    }

    public bool Tick(long ns)
    {
        if (!_active)
            return false;
        if (_start < 0)
            _start = ns;
        var t = (ns - _start) / 1e6;
        var kind = _tm?["type"]?.GetValue<string>() ?? "none";
        var done = kind == "none";
        if (kind == "spring")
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
        else if (kind == "tween")
        {
            var d = _tm!["duration"]?.GetValue<double>() ?? 200;
            var e = _tm["easing"]!;
            var p = Bezier(
                Math.Min(1, t / d),
                (double)e["x1"]!,
                (double)e["y1"]!,
                (double)e["x2"]!,
                (double)e["y2"]!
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
