using System.Text.Json;
using PortableUI.Layout;

// Without arguments, runs the tests in layout/tests. With "-", runs tests from the standard input, one on each line, which
// is what layout/random.mjs writes.

int count = 0, failed = 0;

if (args is ["-"])
{
    int seed = 0;
    while (Console.ReadLine() is { } line)
    {
        using JsonDocument test = JsonDocument.Parse(line);
        Report($"line {++count}", Run(test.RootElement) ?? RunChanges(test.RootElement, new Random(++seed)));
    }
}
else
{
    string folder = Path.Combine(AppContext.BaseDirectory, "../../../../../tests");
    foreach (string file in Directory.GetFiles(folder, "*.json").Order())
    {
        using JsonDocument test = JsonDocument.Parse(File.ReadAllText(file));
        count++;
        Report(Path.GetFileName(file), Run(test.RootElement));
    }
}
Console.WriteLine($"{count - failed} of {count} passed");
return failed == 0 && count > 0 ? 0 : 1;

void Report(string name, string? problem)
{
    if (problem is not null && ++failed <= 5)
    {
        Console.WriteLine($"{name}: {problem}");
    }
}

static string? Run(JsonElement test)
{
    JsonElement element = test.GetProperty("element");
    LayoutNode root = Reader.Read(element);
    root.Layout(Width(test), Height(test));
    Dictionary<string, double[]> places = [];
    Collect(element, root, "", 0, 0);
    foreach (JsonProperty expected in test.GetProperty("places").EnumerateObject())
    {
        double[] actual = places[expected.Name];
        if (expected.Value.EnumerateArray().Zip(actual).Any(pair => Differ(pair.First.GetDouble(), pair.Second)))
        {
            return $"{expected.Name} is at {string.Join(", ", actual)}, not {expected.Value}\n{test}";
        }
    }
    return null;

    void Collect(JsonElement e, LayoutNode node, string path, double x, double y)
    {
        (x, y) = (x + node.X, y + node.Y);
        places[path] = [x, y, node.ActualWidth, node.ActualHeight];
        foreach (((string step, JsonElement child), LayoutNode inner) in Reader.Contents(e).Zip(node.Children))
        {
            Collect(child, inner, path + step, x, y);
        }
    }
}

static double Width(JsonElement test) => test.GetProperty("width").GetDouble();
static double? Height(JsonElement test) => test.TryGetProperty("height", out JsonElement height) ? height.GetDouble() : null;

// Changes a layout and its space again and again. Each time, it has to come out as if it had been like that from the start.
static string? RunChanges(JsonElement test, Random random)
{
    JsonElement element = test.GetProperty("element");
    LayoutNode kept = Reader.Read(element);
    kept.Layout(Width(test), Height(test));
    List<int> seeds = [];
    for (int i = 0; i < 8; i++)
    {
        seeds.Add(random.Next());
        Change.Once(kept, new Random(seeds[i]));
        LayoutNode fresh = Reader.Read(element);
        seeds.ForEach(seed => Change.Once(fresh, new Random(seed)));
        double width = random.Next(3) == 0 ? random.Next(50, 400) : Width(test);
        double? height = random.Next(3) == 0 ? random.Next(50, 400) : Height(test);
        kept.Layout(width, height);
        fresh.Layout(width, height);
        if (Difference(kept, fresh, "") is { } difference)
        {
            return $"after {i + 1} changes, {difference}\n{test}";
        }
    }
    return null;
}

static string? Difference(LayoutNode kept, LayoutNode fresh, string path)
{
    if (Differ(kept.X, fresh.X) || Differ(kept.Y, fresh.Y)
        || Differ(kept.ActualWidth, fresh.ActualWidth) || Differ(kept.ActualHeight, fresh.ActualHeight))
    {
        return $"{path}/ ({kept.Kind}) is at {kept.X}, {kept.Y}, {kept.ActualWidth}, {kept.ActualHeight}, "
            + $"not {fresh.X}, {fresh.Y}, {fresh.ActualWidth}, {fresh.ActualHeight}";
    }
    return kept.Children.Zip(fresh.Children).Select((pair, i) => Difference(pair.First, pair.Second, $"{path}/{i}"))
        .FirstOrDefault(difference => difference is not null);
}

static bool Differ(double a, double b) => !(Math.Abs(a - b) <= 0.001);
