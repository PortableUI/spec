/**
 * The choices in the spec that people may disagree with. Each page shows its own, and the decisions page lists them all.
 * Backticks mark code.
 */
export interface Decision {
  id: string;
  /** The page that explains it. */
  page: `/${string}`;
  choice: string;
  /** Open means there is a proposal, but no strong view. */
  status: 'Open' | 'Leaning' | 'Agreed';
  why: string;
  against: string;
  /** One of the few to settle first, because much else depends on it. */
  first?: boolean;
}

export const decisions: Decision[] = [
  // The whole definition
  {
    id: 'nx-definition',
    page: '/',
    choice: 'Write the definition in NX',
    status: 'Leaning',
    why: 'Defaults, ranges and descriptions all have a place in it, and drawings are written in the same language. The tables here and the JSON Schema are generated from it, so readers and engines don’t need it.',
    against: 'Few people know NX yet. TypeScript types are familiar and have more tools, but can’t say what a default or a range is.'
  },
  {
    id: 'svg-names',
    page: '/compare/svg/',
    choice: "Use SVG’s names",
    status: 'Leaning',
    first: true,
    why: 'Anything SVG already has keeps its name: `cx`, `r`, `strokeWidth`. People, design tools and AI models know them, and one rule settles most naming questions.',
    against: 'Some are terse. WPF, SwiftUI and Flutter spell out center and radius, which reads better to people who have never used SVG.'
  },
  {
    id: 'word-capitals',
    page: '/compare/svg/',
    choice: 'Write `strokeLineJoin`, not `strokeLinejoin`',
    status: 'Leaning',
    why: 'It reads as the words it is made of. WPF, .NET MAUI and Android spell it this way, and HTML Canvas and SwiftUI have `lineJoin`. The same goes for `strokeLineCap`, `strokeMiterLimit`, `strokeDashArray` and `strokeDashOffset`.',
    against: 'React and the browser’s own `style` object keep SVG’s spelling, so these five settings can’t be copied from there unchanged.'
  },
  {
    id: 'flat-stroke',
    page: '/compare/svg/',
    choice: 'Stroke settings sit on the shape',
    status: 'Leaning',
    first: true,
    why: '`stroke` is a paint and `strokeWidth` is its neighbor, as in SVG, DrawnUI and FerroUI. It is shorter, and one setting can change alone.',
    against: 'SwiftUI and Compose keep a stroke’s settings in one value, which can be named and shared. That would also leave room for several strokes on a shape.'
  },
  {
    id: 'color-string',
    page: '/compare/svg/',
    choice: 'A plain color is a paint by itself',
    status: 'Leaning',
    why: 'It is the most common paint by far, so it should be the shortest. The JSON has `"fill": "#2563eb"`. NX still needs `<Paint.color color=#2563eb />`, and a small change to NX could allow `fill=#2563eb`.',
    against: 'In JSON, a paint is then a string or an object, which typed languages have to handle as a special case.'
  },
  {
    id: 'lists',
    page: '/compare/svg/',
    choice: 'Points and transforms are lists, not text',
    status: 'Leaning',
    why: 'An engine can animate each number, and check them without a parser. Only `Path` keeps SVG’s text.',
    against: '`"0,0 10,20"` is about a third the size of the same points as objects, which matters for a long line or for AI output.'
  },
  // Canvas
  {
    id: 'canvas-container',
    page: '/graphics/canvas/',
    choice: 'A `Canvas` is a container like the others',
    status: 'Leaning',
    first: true,
    why: 'There is one kind of element, and only the parent differs. A chart can have a background, a border and padding without a `Box` around it. WPF, WinUI, Avalonia and FerroUI also have a `Canvas` that places its children by coordinates.',
    against: 'An engine that only supports Graphics then needs backgrounds, borders and padding too. SVG and SwiftUI keep pictures apart from containers.'
  },
  {
    id: 'canvas-name',
    page: '/graphics/canvas/',
    choice: 'Call it `Canvas`',
    status: 'Leaning',
    why: 'It is XAML’s word for a container that places by coordinates, and the word most people would look for. `Drawing`, an earlier name, says that it can only hold a picture. `Absolute` describes the rule, but isn’t a thing.',
    against: 'In HTML, SwiftUI, Flutter and Compose, a canvas is something code draws on, step by step. In DrawnUI, it is the view that everything else is in.'
  },
  {
    id: 'canvas-percentages',
    page: '/graphics/canvas/',
    choice: 'Numbers in a canvas can be percentages of its size',
    status: 'Open',
    why: 'One chart then fits any width while its lines and text keep their size, which a view box can’t do. SVG, CSS and Slint have them, and a server can send the result without knowing the size.',
    against: 'Code can work out more than a percentage can, such as “half the width minus 20”. SwiftUI, Flutter and Compose give the size to code instead. Each engine also has more to work out.'
  },
  {
    id: 'percent-radius',
    page: '/graphics/canvas/',
    choice: 'A radius is a percentage of the shorter side',
    status: 'Open',
    why: 'A circle of 50% then just fits, whatever the shape of the canvas. A `width` of 50% is also half of the canvas.',
    against: 'ECharts counts from half the shorter side, so there a circle of 100% just fits. SVG uses the diagonal, divided by √2. Artwork converted from there would change size if the canvas isn’t square.'
  },
  {
    id: 'clip-to-bounds',
    page: '/graphics/canvas/',
    choice: 'A canvas doesn’t cut off its edges by default',
    status: 'Open',
    why: 'Shadows and focus rings behind a button need to reach past it. Compose and Flutter work this way.',
    against: 'SVG on a web page and the browser’s canvas both cut off. A web engine has to draw past the edges to allow this.'
  },
  {
    id: 'no-inheritance',
    page: '/graphics/group/',
    choice: 'Groups don’t pass paint to their children',
    status: 'Leaning',
    why: 'Each shape says how it looks, so it can be moved, replaced or animated without knowing its parents. Sharing a style belongs a level up, in NX or other code.',
    against: 'SVG passes it down. An icon with twenty paths sets its color once there. Here, the code that makes the drawing has to repeat it.'
  },
  {
    id: 'transform-pivot',
    page: '/foundation/transforms/',
    choice: 'Turning and scaling are about 0,0 unless a point is given',
    status: 'Leaning',
    first: true,
    why: 'This is SVG’s rule, so converted artwork lands where it should. `cx` and `cy` give another point. SVG has them only for turning, and this adds them to scaling.',
    against: 'CSS, SwiftUI, Compose and Flutter widgets turn about the element’s own center, which is what people usually want.'
  },
  {
    id: 'clip-shape',
    page: '/graphics/clipping/',
    choice: 'Clip with a shape, not path text',
    status: 'Leaning',
    why: 'Round avatars and rounded pictures need no path. The clip’s own numbers can animate, so a picture can be revealed smoothly. DrawnUI also clips with a control.',
    against: 'Path text is one plain value that every engine can already clip with. FerroUI takes a geometry.'
  },
  {
    id: 'pointer',
    page: '/graphics/canvas/',
    choice: 'The engine says which element was tapped',
    status: 'Leaning',
    first: true,
    why: 'A chart needs to know which slice was tapped. The spec would say which element is hit, and each engine would return it, with the groups around it, in the form that suits its language. Inside a program that is the element itself. Where the drawing was sent as JSON, it is the keys. This isn’t in the definition yet.',
    against: 'Elements could take tap handlers, as in SVG and most UI frameworks. That is easier to use, but plain data can’t hold a handler.'
  },
  {
    id: 'ui-element-name',
    page: '/foundation/ui-element/',
    choice: 'Call the base of every element `UIElement`',
    status: 'Leaning',
    why: 'It says what it is, WPF, WinUI and Uno have the same name for theirs, and it goes with `GraphicsElement` and `LayoutElement`. Components can be based on it too. `View` and `Widget` suggest a piece of a screen, which a circle in a chart isn’t.',
    against: 'Code for WPF, WinUI or Uno then has two types with this name. `Element` is shorter and is the web’s word, but NX already has a built-in type called that.'
  },
  {
    id: 'key-name',
    page: '/foundation/ui-element/',
    choice: 'Call it `key`, not `id`',
    status: 'Leaning',
    why: 'It only has to be unique among siblings, which is what `key` means in React, Vue, Flutter and Compose, and in NX’s own loops. A program can then draw the same piece twice without renaming anything in it.',
    against: 'SVG’s name is `id`, and so is SwiftUI’s. An `id` that is unique in the whole tree could also point to one element from outside, as a link or an update might.'
  },
  // Shapes
  {
    id: 'built-in-shapes',
    page: '/graphics/shapes/',
    choice: 'Build in a shape only if SVG has it, or if it couldn’t animate otherwise',
    status: 'Leaning',
    first: true,
    why: '`Arc` and `Sector` qualify, because a path can’t animate an angle. Stars, arrows and regular polygons are `Polygon`s that a program works out, and their points still animate.',
    against: 'Figma has stars, arrows and polygons built in. Without them, each language needs its own helpers.'
  },
  {
    id: 'no-default-fill',
    page: '/graphics/shapes/',
    choice: 'Without a fill or stroke, a shape draws nothing',
    status: 'Leaning',
    why: 'A black shape is rarely wanted, and it surprises people who only meant to draw a line.',
    against: 'SVG fills with black, so forgetting the fill is easy to notice there. Converted artwork has to add it.'
  },
  {
    id: 'sector',
    page: '/graphics/shapes/sector/',
    choice: 'Include `Sector`, for pies and donuts',
    status: 'Leaning',
    why: 'Charts need slices whose angles animate. FerroUI, ECharts and Recharts all have a shape with this name.',
    against: 'SVG and DrawnUI don’t have one, and FerroUI’s has no inner radius. It could wait for a later version.'
  },
  {
    id: 'corner-radius',
    page: '/graphics/shapes/rectangle/',
    choice: 'One corner radius, or four',
    status: 'Leaning',
    why: 'Tabs, sheets and chat bubbles round only some corners. CSS and Figma work this way.',
    against: 'SVG’s `rx` and `ry` allow stretched corners, which this can’t draw. FerroUI’s `Rectangle` has the same two.'
  },
  {
    id: 'smooth-lines',
    page: '/graphics/shapes/polyline/',
    choice: 'A `Polyline` has straight lines only',
    status: 'Open',
    why: 'Libraries smooth lines in different ways, and a program can use a `Path` until one is agreed.',
    against: 'Smooth line charts are common, and a path can’t animate. DrawnUI’s `SmoothPoints` and D3’s curves are examples to follow.'
  },
  {
    id: 'path-data',
    page: '/graphics/shapes/path/',
    choice: 'Call the outline `data`, not `d`',
    status: 'Leaning',
    why: 'Nobody could guess what `d` means. WPF, .NET MAUI, Avalonia, FerroUI and Konva say `data`, and DrawnUI and Android say `pathData`. The text in it is the same as SVG’s.',
    against: 'Everyone who has written SVG knows `d`, and every other short name is kept.'
  },
  {
    id: 'path-morph',
    page: '/graphics/shapes/path/',
    choice: 'Path data jumps to its new value',
    status: 'Leaning',
    why: 'Every engine would need to break the text into numbers in exactly the same way.',
    against: 'CSS animates between paths that have the same commands, so a play button can turn into a pause button.'
  },
  // Arc
  {
    id: 'arc-sweep',
    page: '/graphics/shapes/arc/',
    choice: 'Start and sweep, not start and end',
    status: 'Leaning',
    why: 'The sign of the sweep gives the direction, so no flag is needed. A gauge changes one number. DrawnUI, FerroUI and Flutter do the same.',
    against: 'In a pie chart each slice ends where the next begins, so start and end is more natural there. SwiftUI, canvas and D3 use it.'
  },
  {
    id: 'arc-degrees',
    page: '/graphics/shapes/arc/',
    choice: 'Degrees, not radians',
    status: 'Leaning',
    why: 'Degrees are easy to read and write in data. SVG and both engines already use them.',
    against: 'Canvas, Flutter and D3 use radians, and so do most math libraries, so programs there have to convert.'
  },
  {
    id: 'arc-zero',
    page: '/graphics/shapes/arc/',
    choice: 'Zero at 3 o’clock',
    status: 'Leaning',
    why: 'Every framework on the comparison pages that gives an arc angles puts zero here, so nobody has to convert.',
    against: 'People describe clocks, progress rings and pie charts from the top, as D3 does, so many arcs will start at -90.'
  },
  {
    id: 'arc-center',
    page: '/graphics/shapes/arc/',
    choice: 'Center and radius, not a bounding box',
    status: 'Leaning',
    why: 'It matches `Circle`, and the arc stays in place when the stroke width changes.',
    against: 'DrawnUI, FerroUI and Flutter use a box, so their adapters have to convert. A box can also describe an elliptical arc.'
  },
  {
    id: 'arc-circular',
    page: '/graphics/shapes/arc/',
    choice: 'Circular arcs only',
    status: 'Leaning',
    why: 'Gauges, rings and charts are circular. `Path` can draw an elliptical arc when one is needed.',
    against: 'FerroUI, Flutter, SVG and WPF all draw elliptical arcs. As a path, the angles of one can’t animate.'
  },
  {
    id: 'arc-empty',
    page: '/graphics/shapes/arc/',
    choice: 'A sweep of 0 draws nothing',
    status: 'Leaning',
    why: 'A gauge at 0% should look empty. DrawnUI and FerroUI both draw nothing, even with round caps.',
    against: 'SVG draws a dot for a zero-length line with round caps. With nothing drawn, the dot appears suddenly as the value leaves 0.'
  },
  {
    id: 'arc-fill',
    page: '/graphics/shapes/arc/',
    choice: 'An arc has no fill',
    status: 'Leaning',
    why: 'Platforms disagree on what it would cover, and neither engine draws one. A pie slice is a `Sector`.',
    against: 'Closing the arc straight across, as SVG and canvas do, has its uses, and now needs a path.'
  },
  // Paint and stroke
  {
    id: 'gradient-units',
    page: '/foundation/paint/',
    choice: 'Gradients are measured by the shape’s box',
    status: 'Leaning',
    why: 'The same gradient then works on a shape of any size. SVG, CSS, DrawnUI and Figma do this.',
    against: 'Compose uses the shape’s own coordinates, which this offers as `local`. That suits a gradient shared by several shapes.'
  },
  {
    id: 'gradient-angle',
    page: '/foundation/paint/',
    choice: 'The bands of a linear gradient stay square to its line',
    status: 'Leaning',
    why: 'CSS, Flutter and Skia do this, so both engines get it without extra work.',
    against: 'SVG slants the bands when the box isn’t square, so a diagonal gradient copied from an SVG file looks a little different.'
  },
  {
    id: 'conic-gradient',
    page: '/foundation/paint/',
    choice: 'Include conic gradients',
    status: 'Leaning',
    why: 'A gauge that changes color along its arc needs one. DrawnUI, FerroUI, CSS, canvas and Figma have them. The name comes from CSS.',
    against: 'SVG doesn’t have them, so drawings that use one can’t be saved as plain SVG. Skia calls it a sweep gradient.'
  },
  {
    id: 'gradient-mixing',
    page: '/foundation/paint/',
    choice: 'Gradients mix in sRGB, unlike animated colors',
    status: 'Open',
    why: 'It is what browsers do unless told otherwise, and what designers see in their tools. Skia also mixes in sRGB, but an engine has to ask it for premultiplied alpha.',
    against: 'Animated colors here mix in OKLab, which avoids a gray middle. Using it for gradients too would be more consistent and often look better.'
  },
  {
    id: 'stroke-center',
    page: '/graphics/stroke/',
    choice: 'Strokes are centered on the edge',
    status: 'Open',
    first: true,
    why: 'Every platform can do this for any shape. In a layout, a container’s border is inside its edge.',
    against: 'CSS borders are inside the box, and Figma offers inside, center and outside. For buttons and cards, inside is what people want.'
  },
  {
    id: 'shadow-blur',
    page: '/foundation/shadows/',
    choice: 'Shadow blur means what it does in CSS and Figma',
    status: 'Leaning',
    why: 'Designers can copy the number across. It is twice the blur’s standard deviation.',
    against: 'SVG and DrawnUI use the standard deviation itself, so the same number looks twice as soft there.'
  },
  {
    id: 'shadow-see-through',
    page: '/foundation/shadows/',
    choice: 'A see-through shape and a see-through container cast different shadows',
    status: 'Open',
    why: 'Each does what engines already have for it: `drop-shadow()` for what is drawn, and `box-shadow` for boxes. A see-through card with a gray shadow inside it looks dirty.',
    against: 'One rule is easier to learn. With that of shapes, a `Rectangle` and a `Box` with the same look would be the same picture.'
  },
  {
    id: 'wide-color',
    page: '/foundation/paint/',
    choice: 'Colors are sRGB for now',
    status: 'Open',
    why: 'Every engine can show them, and a hex string is enough.',
    against: 'Most new phones and laptops show more color. CSS writes it as `color(display-p3 …)` or `oklch(…)`, and adding it later changes what a color is.'
  },
  // Text and images
  {
    id: 'text-wrap',
    page: '/graphics/text-line/',
    choice: 'A `TextLine` is one line, in one style',
    status: 'Open',
    first: true,
    why: 'A label at a point is simple, and every engine can draw it. Wrapping belongs with layout, where `Text` does it. A `Text` can also sit in a canvas.',
    against: 'An engine that supports Graphics but not Layout can’t wrap a label. An optional `width` on `TextLine` would allow it.'
  },
  {
    id: 'text-middle',
    page: '/graphics/text-line/',
    choice: '`middle` centers the capital letters',
    status: 'Leaning',
    why: 'Numbers and labels look centered in a circle or button, whatever the font. CSS can now do the same, with `text-box`.',
    against: 'SVG’s `middle` uses half the height of a small x, and canvas uses the middle of the font’s box. Neither centers capitals. Scripts without capitals may sit a little high or low.'
  },
  {
    id: 'image-source',
    page: '/graphics/image/',
    choice: 'An image source is a string that the app looks up',
    status: 'Leaning',
    why: 'The app decides whether it is a file, a web address or a name, and which ones are safe to load.',
    against: 'A drawing that says which kind it means can be checked, and moves between apps more easily.'
  },
  {
    id: 'image-alt',
    page: '/graphics/image/',
    choice: 'Images have no required description',
    status: 'Leaning',
    why: 'Every element can already have one through `accessibility`, and a drawing is usually described as a whole.',
    against: 'HTML’s `alt` shows the value of asking every time, above all for UI made by AI.'
  },
  // Layout
  {
    id: 'css-names',
    page: '/layout/',
    choice: 'Use CSS’s names for layout',
    status: 'Open',
    why: 'Web developers, React Native developers and AI models know them. Graphics follows SVG for the same reason.',
    against: 'Avalonia and .NET MAUI say `Spacing`, WPF and Avalonia say `HorizontalAlignment`, and Flutter has `mainAxisAlignment`. CSS’s names take time to learn.'
  },
  {
    id: 'element-or-setting',
    page: '/layout/',
    choice: 'A new arrangement is an element, and a look or size is a setting',
    status: 'Leaning',
    why: 'Adding padding changes a value, not the tree. The JSON is shorter, there is less for people and AI models to write, and an element is still the same one after its look changes.',
    against: 'In Flutter, `Padding` is an element. Each one is then simple to build and test, the nesting shows whether padding is inside or outside a background, and anyone can add more in the same way.'
  },
  {
    id: 'row-column-names',
    page: '/layout/containers/row/',
    choice: 'Call them `Row` and `Column`',
    status: 'Leaning',
    why: 'Flutter, Compose and A2UI have both, and the names say how the children run. CSS has only settings for this, `flex-direction: row` and `column`.',
    against: 'SwiftUI has `HStack` and `VStack`, and XAML has a `StackPanel` with an orientation. A row and a column can also be mistaken for those of a table or grid.'
  },
  {
    id: 'justify-names',
    page: '/layout/containers/row/',
    choice: '`justifyContent` and `alignItems`, not `justify` and `align`',
    status: 'Open',
    why: 'They say that they are about the children. A plain `align` could be read as the row’s own place in its parent, which is what `HorizontalAlignment` means in XAML.',
    against: 'A2UI, OpenUI and ChatKit widgets, which describe UI made by AI, use the short names.'
  },
  {
    id: 'wrap',
    page: '/layout/containers/row/',
    choice: 'A row can wrap',
    status: 'Open',
    why: 'Tags, buttons and cards need it on narrow screens, and a `Grid` would make them all the same width.',
    against: 'Compose, Flutter, WPF and Avalonia have a separate element for it. A `Grid` does the job of even columns better.'
  },
  {
    id: 'box-name',
    page: '/layout/containers/box/',
    choice: 'Call it `Box`',
    status: 'Leaning',
    why: 'MUI, Chakra, Radix and Shopify all have a `Box` for padding, a background and a border. `Border` would name only one of its settings, a row and a column are containers too, and a `Card` suggests a finished design.',
    against: 'XAML’s name is `Border`, and Flutter’s is `Container`. The boxes on the web take several children, and so does Compose’s, which puts them on top of each other.'
  },
  {
    id: 'box-one-child',
    page: '/layout/containers/box/',
    choice: 'A `Box` has one child, and a `ZStack` has several',
    status: 'Leaning',
    why: 'Two elements say what is meant. A second child in a `Box` is an error, where it would otherwise cover the first. WPF, Avalonia and Flutter also have an element for each.',
    against: 'Compose’s `Box` and a `div` do both jobs. Here, a `Box` has to become a `ZStack` when something goes on top of its child.'
  },
  {
    id: 'z-stack-name',
    page: '/layout/containers/z-stack/',
    choice: 'Call it `ZStack`',
    status: 'Leaning',
    why: 'It is SwiftUI’s name, and WordPress and NativeBase use it too. The Z says that the children are stacked in depth. A plain `Stack` is a row or column in most places.',
    against: 'Flutter’s name is `Stack`. The Z is easier to understand beside SwiftUI’s `HStack` and `VStack`, which we call `Row` and `Column`. `Layers` would explain itself, but few frameworks have it.'
  },
  {
    id: 'box-alignment',
    page: '/layout/containers/z-stack/',
    choice: 'Two settings place a child in a `Box` or `ZStack`, one for each direction',
    status: 'Open',
    why: 'They are CSS grid’s, and `alignItems` then means “top to bottom” here and in a `Row` alike. A child can stretch in one direction only. A `Grid` has the same two.',
    against: 'Compose, SwiftUI and Flutter have one setting with nine values, such as `bottomEnd`. That is shorter for the common cases.'
  },
  {
    id: 'grid-rows',
    page: '/layout/containers/grid/',
    choice: 'Rows are written with `GridRow`, or left out',
    status: 'Open',
    first: true,
    why: 'With a `GridRow`, the code has the shape of the picture, and a cell can be added without moving the others. SwiftUI, Slint, HTML tables and Android’s `TableLayout` do this. A gallery has no rows to write, so there the children fill the cells by themselves, as in CSS.',
    against: 'There are two ways to do one thing. CSS and Compose have no element for a row, and an engine built on them has to work out the numbers.'
  },
  {
    id: 'grid-numbers',
    page: '/layout/containers/grid/',
    choice: 'A child can’t name its row and column',
    status: 'Open',
    why: 'Order is enough for forms, tables and galleries, and nobody has to count, or renumber when a row is added. An adapter works out the numbers that WPF, FerroUI or DrawnUI need.',
    against: 'XAML has only `Grid.Row` and `Grid.Column`, and CSS and Compose have both ways. Numbers let children overlap, and come in any order. They could be added later without changing the rest.'
  },
  {
    id: 'grid-lengths',
    page: '/layout/containers/grid/',
    choice: 'A column’s width is a number, a percentage, `auto` or a share such as `1fr`',
    status: 'Leaning',
    why: 'CSS and Compose have these four, and `fr` is the name in both. A percentage suits a sidebar. A share suits columns that fill the grid, because it leaves room for the gaps and for columns with a fixed width.',
    against: 'XAML has no percentages, and writes a share as `*`. Percentages and shares look alike, and columns that add up to 100% don’t fit once there is a gap. A string such as `"1fr"` also has to be read by each engine.'
  },
  {
    id: 'grid-equal',
    page: '/layout/containers/grid/',
    choice: 'Equal shares are always equal',
    status: 'Open',
    why: 'A column doesn’t change its width when its content does. It works this way in XAML, and many CSS grids use `minmax(0, 1fr)` to get it.',
    against: 'In CSS, a plain `1fr` column gets wider for a long word or a picture, so the word stays whole and the picture doesn’t run past the edge.'
  },
  {
    id: 'grid-fit',
    page: '/layout/containers/grid/',
    choice: 'Have `minColumnWidth` for as many columns as fit',
    status: 'Open',
    why: 'Galleries need it on every screen size, and it takes one number. SwiftUI has `.adaptive(minimum:)`, and Compose and DrawnUI have a version too.',
    against: 'It takes the place of `columns` and does nothing beside a `GridRow`. CSS can also mix it with fixed columns.'
  },
  {
    id: 'grid-row-settings',
    page: '/layout/containers/grid-row/',
    choice: 'A row’s height goes on the `GridRow`, and there is no list of rows',
    status: 'Open',
    why: 'The height is beside what it applies to, so rows can be added or moved without changing a second list.',
    against: 'CSS and XAML have a list of rows beside the list of columns. Rows without a `GridRow` can’t have a height of their own here, and it is the only element that needs a certain parent.'
  },
  {
    id: 'line-height',
    page: '/layout/text/',
    choice: 'Lines are 1.5 times the font size by default',
    status: 'Open',
    why: 'A fixed number gives text the same height on every engine. It suits running text, and the font’s own spacing would differ between engines.',
    against: 'Most frameworks use the font’s own spacing. For large headings, 1.5 is too loose, so they have to set it.'
  },
  {
    id: 'long-words',
    page: '/layout/text/',
    choice: 'A word that is too long for a line is broken',
    status: 'Open',
    why: 'A long link or name stays readable, and nothing runs under what is beside it. Text in Compose, SwiftUI and Flutter does this too.',
    against: 'CSS lets the word run past the edge by default, and WPF has a setting for it. A break without a hyphen can be read as two words.'
  },
  {
    id: 'no-margin',
    page: '/layout/size/',
    choice: 'There is no `margin`',
    status: 'Open',
    why: 'The space between elements is up to their parent, through `gap` and `padding`. An element then works anywhere without bringing its own space.',
    against: 'CSS, Flutter and all the XAML frameworks have it. Uneven spaces need an extra `Box` with padding.'
  },
  {
    id: 'parent-places',
    page: '/layout/placing/',
    choice: 'The parent places a shape, and the shape keeps its own size',
    status: 'Leaning',
    first: true,
    why: 'There is one way to describe a circle, and it works in a chart and beside text. What has to fit its space is a `Box`. A `Row` can hold a shape without a `Canvas` around it.',
    against: 'In XAML and SwiftUI, layout can also stretch a shape. Here that takes a `Canvas` around it. It may also surprise people that `cx` has no effect in a row.'
  },
  {
    id: 'child-settings',
    page: '/layout/placing/',
    choice: 'Plain settings on a child, not attached properties',
    status: 'Open',
    first: true,
    why: 'There are only five. `grow` is shorter than `Row.grow`, and still works when a `Row` becomes a `Column`. CSS and React Native do the same.',
    against: 'XAML’s `Grid.Row` says which parent reads it, and lets anyone’s own container add settings. Here, one that no parent reads is ignored without a warning.'
  },
  {
    id: 'shape-space',
    page: '/layout/placing/',
    choice: 'A shape’s stroke doesn’t count in layout',
    status: 'Open',
    why: 'It is the same box that gradients use, and neighbors stay in place when the stroke changes.',
    against: 'XAML counts it. A ring with a thick stroke reaches into the gap beside it, and a `Line` takes up no height at all.'
  },
  {
    id: 'grow-adds',
    page: '/layout/placing/',
    choice: '`grow` adds to a child’s own size',
    status: 'Open',
    why: 'It is what `flex-grow` does in CSS, so it works together with `width` and `wrap`.',
    against: 'Compose’s `weight`, Flutter’s `Expanded` and XAML’s `*` give equal shares whatever the content. Here that also takes `width=0`.'
  },
  {
    id: 'own-look',
    page: '/layout/containers/',
    choice: 'Containers have their own background and border',
    status: 'Leaning',
    why: 'Any container can have a border without another element around it, as in CSS and WinUI. An engine that needs a second element for the border can add it out of sight.',
    against: 'In WPF and Avalonia, a separate `Border` does this, which keeps the containers simpler.'
  },
  {
    id: 'border-space',
    page: '/layout/look/',
    choice: 'A border takes up space inside the edge',
    status: 'Open',
    why: 'Content never runs under it. CSS, WPF, Avalonia and Flutter work this way.',
    against: 'In Compose and SwiftUI, a border is drawn over the content’s space, so adding one moves nothing. A container and a shape also differ here.'
  },
  {
    id: 'padding-sides',
    page: '/layout/look/',
    choice: 'Padding is set by direction, not for each side',
    status: 'Open',
    why: '`paddingHorizontal` and `paddingVertical` cover most designs, and nothing changes for languages that read right to left. React Native has the same names.',
    against: 'CSS and XAML set all four sides. A header with more space on top needs a second container.'
  },
  {
    id: 'one-algorithm',
    page: '/layout/sizing-rules/',
    choice: 'The steps are exact, and the same for every engine',
    status: 'Open',
    first: true,
    why: 'A screen should look the same everywhere, and tests can compare numbers. The steps fit in one file, and a browser follows them already.',
    against: 'Engines have layouts of their own. They would have to match this, or use a second one, such as the [shared code](/layout/shared-code/).'
  },
  {
    id: 'shared-layout',
    page: '/layout/shared-code/',
    choice: 'PortableUI provides layout code, and an engine may use its own',
    status: 'Leaning',
    first: true,
    why: 'Every engine gives the same result, and gets new layouts without work of its own. In DrawnUI and FerroUI, it drew the same screens and was fast enough.',
    against: 'An engine then has two layouts, which people have to choose between. An engine with its own has to add each new kind of layout itself.'
  },
  {
    id: 'layout-languages',
    page: '/layout/shared-code/',
    choice: 'The same code in TypeScript, C# and Rust, not one library',
    status: 'Leaning',
    why: 'It is about 1,000 lines, so an engine gets an ordinary package, and measuring text doesn’t cross between languages. Shared tests and thousands of random layouts keep the copies in step.',
    against: 'Every change has to be made three times. Taffy, the layout library of Servo and Zed, is one Rust library. Yoga, the one of React Native, is one C++ library.'
  },
  {
    id: 'who-narrows',
    page: '/layout/sizing-rules/',
    choice: 'Only text and containers give way in a full row',
    status: 'Open',
    why: 'Icons and pictures keep their shape, and a `width` means what it says.',
    against: 'In CSS, a child with a `width` narrows too unless told not to. In Compose, the first children get what they want and the last ones what is left.'
  },
  {
    id: 'container-baseline',
    page: '/layout/sizing-rules/',
    choice: 'The baseline of a container is that of its first child',
    status: 'Open',
    why: 'It is one short rule for every container, and close to what CSS does. Which child counts doesn’t depend on what is deeper inside.',
    against: 'A label with an icon in front hangs from the bottom of the icon. Compose and Flutter look only at children with text, so an icon makes no difference there.'
  },
  {
    id: 'right-to-left',
    page: '/layout/sizing-rules/',
    choice: 'Right to left mirrors the whole layout, except inside a `Canvas`',
    status: 'Open',
    why: 'It is one rule, and `start` and `end` then mean the same thing everywhere. Browsers and most frameworks mirror rows, grids and alignment too. A chart or an icon keeps its shape.',
    against: 'Nothing says yet how an app sets the direction, or how one part keeps its own, such as a phone number pad. An arrow in a `Canvas` has to be turned by the app.'
  },
  {
    id: 'layout-moves',
    page: '/layout/sizing-rules/',
    choice: 'Layout changes at once, and elements move to their new places',
    status: 'Open',
    why: 'Sizes are worked out once for each change, not on every frame, and text doesn’t break differently while it moves.',
    against: 'In CSS, SwiftUI and Compose, a size can animate and its neighbors follow it. Here each neighbor needs its own `transition`, or it jumps.'
  },
  {
    id: 'nested-canvas',
    page: '/graphics/canvas/',
    choice: 'A canvas can hold another canvas',
    status: 'Open',
    why: 'An icon or a chart made on its own fits into a larger one unchanged. SVG allows it too. Every parent can then hold any `UIElement`, so there is one rule to learn and one type fewer.',
    against: 'A `Group` with a transform does nearly the same, and an engine has to support a view box at every level.'
  },
  {
    id: 'canvas-size',
    page: '/graphics/canvas/',
    choice: 'In a layout, a view box is also a size',
    status: 'Open',
    why: 'An icon with a `viewBox` of 24 by 24 is then 24 units wide without saying so again.',
    against: 'A view box can count in anything, such as years and dollars in a chart. That one needs a size, or a parent that stretches it.'
  },
  // Behavior
  {
    id: 'behavior-elements',
    page: '/behavior/',
    choice: 'Every engine provides behavior without a look',
    status: 'Open',
    first: true,
    why: 'A component can then be written once and look the same on every engine, while the keyboard, screen readers and input methods still work as they should. The trial wrote seven components with five elements.',
    against: 'Each engine has to build these, though its own controls already do the same inside. An app that wants the platform’s own buttons gains nothing from them.'
  },
  {
    id: 'behavior-names',
    page: '/behavior/',
    choice: 'An “Area” is an invisible region, and nothing else gets a prefix or suffix',
    status: 'Open',
    why: '`PressArea` and `DragArea` say that they draw nothing, and leave `Button` and `Slider` free for components. `TextInput` draws its letters, so it isn’t an area.',
    against: 'Nothing in the names of the other three says that they are for writing components, and not for everyday use. A shared prefix would.'
  },
  {
    id: 'app-owns-value',
    page: '/behavior/',
    choice: 'An element asks for a change, and only the app makes it',
    status: 'Open',
    first: true,
    why: 'There is one place that knows whether something is on, so the screen and the app can’t differ, and the app can refuse a change. Flutter and Compose do the same, and so does React for what it calls a controlled input. Typing is the exception.',
    against: 'Every checkbox needs a line of code to work at all. In XAML and HTML, they change by themselves, and in SwiftUI they write to the app’s value directly. Where the app is on a server, a press shows nothing until the answer comes.'
  },
  {
    id: 'events-answered',
    page: '/behavior/',
    choice: 'The app answers every event, also when nothing changes',
    status: 'Open',
    why: 'Without an answer, the engine can’t tell a change that the app refused from one that is still on its way. In one program, the answer is only that the handler has run.',
    against: 'Today, only typing needs it. An app that is far away sends a message for every event, even where nothing happened.'
  },
  {
    id: 'events-apart',
    page: '/behavior/',
    choice: 'The definition names the events, and each language has its own handlers',
    status: 'Open',
    why: 'An element stays plain data that can be sent and compared. NX, C# and Rust each have their own way to say what happens on a tap.',
    against: 'Without a shared form for the report of an event, two engines that take the same JSON could still need different apps.'
  },
  {
    id: 'press-area-name',
    page: '/behavior/press-area/',
    choice: 'Call it `PressArea`',
    status: 'Open',
    why: 'It is a noun, like the names of other elements, and says that the element is only a region. “Press” suits a mouse, a finger and a key.',
    against: '`Pressable` is the name in React Native and React Aria, and means the same thing. `Tapped`, its event, uses a different word.'
  },
  {
    id: 'press-area-roles',
    page: '/behavior/press-area/',
    choice: 'One element with a `role`, not one for each kind of control',
    status: 'Open',
    why: 'Buttons, checkboxes, switches and options are all pressed in the same way. Only what a screen reader says differs.',
    against: 'Some combinations mean nothing, such as a button with `checked`, and nothing in the types stops them. A `Checkable` element would.'
  },
  {
    id: 'interaction-event',
    page: '/behavior/press-area/',
    choice: 'One event says whether it is hovered, pressed or focused',
    status: 'Open',
    why: 'A template needs all three together, and can’t miss one. New states, such as being dragged over, would fit in without a new event.',
    against: 'The app has to keep the state and pass it on. An engine could give it to the child directly, as SwiftUI’s `ButtonStyle` does, without going through the app.'
  },
  {
    id: 'required-label',
    page: '/behavior/press-area/',
    choice: 'A `label` is required',
    status: 'Open',
    why: 'Everything that can be used then has a name for a screen reader. Leaving it out is an error, not something to find later.',
    against: 'A button with text says its name twice. An engine could read the text inside it, as browsers do. Every element also has `accessibility.label`, so there are two places for a name.'
  },
  {
    id: 'drag-area-name',
    page: '/behavior/drag-area/',
    choice: 'Call it `DragArea`',
    status: 'Open',
    why: 'Most frameworks say “drag” for this, as in SwiftUI’s `DragGesture`, Compose’s `draggable` and WPF’s `DragDelta`.',
    against: 'People may expect drag and drop. In Slint, a `DragArea` is just that. `PanArea` avoids it, but “pan” suggests moving a map.'
  },
  {
    id: 'drag-both-numbers',
    page: '/behavior/drag-area/',
    choice: 'Each `Dragged` has both a `position` and a `translation`',
    status: 'Open',
    why: 'A slider needs one, and moving a shape the other. With both, neither has to know the size of the area or work anything out from the last event.',
    against: 'Two numbers that mean different things are easy to mix up. Two elements, or two events, would each be simpler.'
  },
  {
    id: 'drag-parent-space',
    page: '/behavior/drag-area/',
    choice: '`translation` is in the coordinates of the parent',
    status: 'Open',
    why: 'What moves is placed in its parent, so the number can be added to `x` and `y` directly. In a zoomed canvas, it stays under the finger without any math.',
    against: 'An engine has to undo the zoom and turns of every parent. Compose and SwiftUI give distances in the element’s own space unless told otherwise.'
  },
  {
    id: 'drag-steps',
    page: '/behavior/drag-area/',
    choice: 'Arrow keys send steps, not distances',
    status: 'Open',
    why: 'Only the app knows whether a step is 1 unit, 5% or a day. Having the keys on the element itself also makes it hard to forget them.',
    against: 'React Aria’s `useMove` sends the arrow keys as ordinary moves, so one handler does everything.'
  },
  {
    id: 'drag-axis',
    page: '/behavior/drag-area/',
    choice: 'It goes both ways unless told otherwise',
    status: 'Open',
    why: 'Moving something is the general case, and a slider says `axis=horizontal`.',
    against: 'On a phone, whoever forgets the `axis` of a slider makes a page that can’t be scrolled from there.'
  },
  {
    id: 'text-input-name',
    page: '/behavior/text-input/',
    choice: 'Call it `TextInput`, and leave `TextField` for the component',
    status: 'Open',
    why: 'React Native and Slint have the same name for the same thing. A `TextField` is then what people see, with its frame.',
    against: 'In React Native, it is what apps use directly. SwiftUI’s and Flutter’s `TextField`, and the `TextBox` of WPF, are closer to the component.'
  },
  {
    id: 'typing-shows-first',
    page: '/behavior/text-input/',
    choice: 'Typing shows at once, and the app answers afterwards',
    status: 'Open',
    first: true,
    why: 'Letters come fast, so nobody should have to wait for the app, above all if it is on a server. Compose had a field that followed the app’s value exactly. Late answers lost letters there, and it now has one that holds the text itself.',
    against: 'It is an exception to the rule that only the app makes a change. A letter that isn’t allowed can show until the answer comes. The engine has to know which text an answer is about.'
  },
  {
    id: 'input-kind-numbers',
    page: '/behavior/text-input/',
    choice: '`number` and `decimal` are two kinds, and only pick the keyboard',
    status: 'Open',
    why: 'Phones have one keyboard with only digits and one that adds a decimal point. A code needs the first, and a price the second. Compose has the same two names. HTML has them too, as `numeric` and `decimal`.',
    against: 'It looks as if `number` lets only numbers in. Compose has two more with a minus sign, which the iPhone’s number keyboards don’t have.'
  },
  {
    id: 'max-length-units',
    page: '/behavior/text-input/',
    choice: '`maxLength` counts UTF-16 units',
    status: 'Open',
    why: 'HTML and WPF do, so an engine can use the platform’s own setting. An app in JavaScript, C# or Java gets the same number when it counts.',
    against: 'Nobody who types an emoji expects it to count as two or more. Flutter counts what people see as one letter, and Rust and Swift count differently from UTF-16 as well.'
  },
  {
    id: 'text-input-draws',
    page: '/behavior/text-input/',
    choice: 'It draws its own text and caret',
    status: 'Open',
    why: 'Text, caret and selection have to match exactly, and the platform’s own input already does all three. An engine can use that.',
    against: 'It is the one behavior element with a look, and repeats the settings of `Text`. Letters can look slightly different from the `Text` beside them.'
  },
  {
    id: 'text-input-padding',
    page: '/behavior/text-input/',
    choice: 'Padding is part of the `TextInput`',
    status: 'Open',
    why: 'A press near the edge of a field should put the caret in it, and only the `TextInput` can do that.',
    against: 'The other containers have their padding on the frame. Here, a template that draws the frame can’t set it.'
  },
  {
    id: 'focus-group-element',
    page: '/behavior/focus-group/',
    choice: 'A group is an element around the others',
    status: 'Open',
    why: 'It fits any layout inside, and gives the group a name and a role for a screen reader. HTML’s proposal has the same roles.',
    against: 'A setting on `Row` and `Column` would save an element. In HTML, `focusgroup` is becoming an attribute on any element.'
  },
  {
    id: 'focus-group-tap',
    page: '/behavior/focus-group/',
    choice: 'Moving taps only with `tapOnMove`',
    status: 'Open',
    why: 'Radio buttons change as you move, and lists don’t. Both exist on every platform.',
    against: 'It could follow from `role`, with nothing to set and nothing to get wrong.'
  },
  {
    id: 'popup-in-place',
    page: '/behavior/popup/',
    choice: 'A popup is written where it belongs, and shown over everything',
    status: 'Open',
    why: 'It is placed beside its parent without naming it, and is there exactly when the code that adds it says so. WPF, Compose and the web’s `popover` do the same.',
    against: 'An engine has to lift it out of its place in the tree. In SwiftUI and Flutter, dialogs are shown with a call or a setting instead.'
  },
  {
    id: 'popup-app-closes',
    page: '/behavior/popup/',
    choice: 'Only the app closes a popup',
    status: 'Open',
    why: 'The app always knows whether it is open, and can keep it open. Compose has the same rule, with `onDismissRequest`.',
    against: 'A popup without a handler for `DismissRequested` can’t be closed at all. WPF and the web can close one by themselves.'
  },
  {
    id: 'popup-one-element',
    page: '/behavior/popup/',
    choice: 'Lists, menus and dialogs are one element',
    status: 'Open',
    why: 'They differ only in where they go, and in whether the rest can be used. An engine has one thing to build.',
    against: '`gap` and `matchWidth` mean nothing in the middle of the window, and `backdrop` nothing without `modal`. Phones also show dialogs and sheets in their own way.'
  },
  {
    id: 'scroll-in-layout',
    page: '/layout/scroll-view/',
    choice: 'Scrolling is part of Layout',
    status: 'Open',
    why: 'Apps use it directly, as they do a `Column`, and it decides how much space its child gets.',
    against: 'It takes input and moves the focus, so it needs more from an engine than the rest of Layout. An engine that only shows screens, such as one that makes pictures, has to leave it out.'
  },
  // Components
  {
    id: 'exact-brand-color',
    page: '/components/brand-color/',
    choice: 'The brand color is exact under text, and adjusted only where it has to stand out by itself',
    status: 'Open',
    why: 'Black or white text can be read on any color, so buttons can keep the real one. A switch or a slider has no text, and a yellow one would be hard to see on white. Most brand colors are only changed a little, for small text.',
    against: 'A light color shows up in two versions on one page, and a dark yellow doesn’t look much like yellow. A dark outline around the exact color would be truer to the brand, but busier.'
  },
  {
    id: 'one-brand-color',
    page: '/components/brand-color/',
    choice: 'An app gives one color, and the theme works out the rest',
    status: 'Open',
    why: 'One color is easy to give, and the result can be read in light and dark without a designer. An app can still set any of the others.',
    against: 'A designer would often pick a better dark version by eye. shadcn/ui has the app set each color, so nothing is a surprise.'
  },
  // Animation
  {
    id: 'timing-groups',
    page: '/foundation/animation/',
    choice: 'Two timings: one for movement, one for appearance',
    status: 'Leaning',
    why: 'Things that move suit a spring, and fades suit a short tween. Two settings cover most designs.',
    against: 'Some designs need a separate timing for one property, as CSS transitions allow.'
  },
  {
    id: 'animate-by-default',
    page: '/foundation/animation/',
    choice: 'Nothing animates without a `transition`',
    status: 'Leaning',
    why: 'A program that says nothing gets no surprises, and drawings that never change cost nothing.',
    against: 'Animating by default looks livelier with less work.'
  },
  {
    id: 'first-enter',
    page: '/foundation/animation/',
    choice: 'What is there at the start doesn’t enter',
    status: 'Open',
    why: 'A screen that opens shows its content at once, and only later additions move in. Compose does this for what is visible at the start, and React’s transition library does it by default.',
    against: 'In Motion, for React, the first elements enter too unless told not to. An opening animation then needs no second update.'
  },
  {
    id: 'exit-return',
    page: '/foundation/animation/',
    choice: 'An item that returns during its exit enters as new',
    status: 'Open',
    why: 'It is simple, and the engine doesn’t have to match the old element with the new one.',
    against: 'Turning the exit around looks better when someone changes their mind quickly.'
  },
  {
    id: 'shaders',
    page: '/foundation/animation/',
    choice: 'Custom shaders come later, as an optional part',
    status: 'Open',
    why: 'Shader languages differ between engines, so a shared one is a project of its own.',
    against: 'Effects are a strength of both engines, and leaving them out hides what drawn UI does best.'
  }
];
