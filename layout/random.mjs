/**
 * Writes tests of random layouts, one on each line, in the format of layout/tests. The places are what the TypeScript code
 * comes to, so the layout code in another language can be compared with it:
 *
 *   node layout/random.mjs 5000 | dotnet run --project layout/csharp/tests -- -
 *   node layout/random.mjs 5000 | cargo test --manifest-path layout/rust/Cargo.toml -- -
 *
 * The second argument is a seed, to get other layouts.
 */
import { layout } from '../renderer/src/layout.ts';
import { measure } from '../renderer/src/made-up-font.ts';

let seed = Number(process.argv[3] ?? 1);
const random = () => (seed = (seed * 1103515245 + 12345) % 2 ** 31) / 2 ** 31;
const integer = (from, to) => from + Math.floor(random() * (to - from + 1));
const pick = (...options) => options[integer(0, options.length - 1)];
/** Something that is only there some of the time. */
const maybe = (chance, make) => (random() < chance ? make() : undefined);
const some = (from, to, make) => Array.from({ length: integer(from, to) }, make);

const alignment = () => pick('stretch', 'start', 'center', 'end', 'baseline');
const length = () => pick(integer(10, 80), 'auto', 'auto', '1fr', '2fr', '0.5fr', '30%', '50%');
const limits = () => ({
  width: maybe(0.15, () => integer(30, 250)),
  height: maybe(0.15, () => integer(30, 160)),
  minWidth: maybe(0.1, () => integer(0, 120)),
  maxWidth: maybe(0.1, () => integer(40, 200)),
  minHeight: maybe(0.1, () => integer(10, 80)),
  maxHeight: maybe(0.1, () => integer(30, 100))
});
const look = () => ({
  padding: maybe(0.4, () => integer(1, 12)),
  paddingHorizontal: maybe(0.2, () => integer(1, 12)),
  paddingVertical: maybe(0.2, () => integer(1, 12)),
  border: maybe(0.3, () => '#000000'),
  borderWidth: maybe(0.3, () => integer(1, 4))
});
const words = () => some(1, 9, () => 'x'.repeat(integer(1, 9))).join(' ');

const containers = {
  Row: (depth) => ({ wrap: maybe(0.3, () => true), ...line(depth) }),
  Column: (depth) => line(depth),
  Box: (depth) => ({ justifyItems: maybe(0.5, alignment), child: maybe(0.9, () => element(depth)) }),
  ZStack: (depth) => ({ justifyItems: maybe(0.5, alignment), children: some(0, 3, () => element(depth)) }),
  Grid: (depth) => ({
    justifyItems: maybe(0.4, alignment),
    gap: maybe(0.5, () => integer(1, 12)),
    rowGap: maybe(0.2, () => integer(0, 12)),
    columnGap: maybe(0.2, () => integer(0, 12)),
    ...pick(
      () => ({ minColumnWidth: integer(20, 90), children: some(0, 6, () => element(depth)) }),
      () => ({ columns: maybe(0.85, () => some(1, 4, length)), children: some(0, 6, () => inGrid(depth)) }),
      () => ({
        columns: maybe(0.85, () => some(1, 4, length)),
        children: some(1, 4, () => (random() < 0.7 ? gridRow(depth) : inGrid(depth)))
      })
    )()
  })
};
const line = (depth) => ({
  gap: maybe(0.5, () => integer(1, 12)),
  justifyContent: maybe(0.5, () => pick('start', 'center', 'end', 'spaceBetween', 'spaceAround', 'spaceEvenly')),
  children: some(0, 4, () => element(depth))
});
const inGrid = (depth) => ({
  ...element(depth),
  columnSpan: maybe(0.25, () => integer(1, 3)),
  rowSpan: maybe(0.25, () => integer(1, 3))
});
const gridRow = (depth) => ({
  type: 'GridRow',
  height: maybe(0.4, length),
  alignItems: maybe(0.4, alignment),
  children: some(0, 4, () => inGrid(depth))
});

const others = {
  Rectangle: () => ({ width: integer(5, 90), height: integer(5, 60) }),
  Circle: () => ({ r: integer(3, 20) }),
  Image: () => ({ source: 'x', width: maybe(0.7, () => integer(5, 90)), height: maybe(0.7, () => integer(5, 60)) }),
  Canvas: () => ({
    ...limits(),
    ...look(),
    viewBox: maybe(0.8, () => ({ width: integer(10, 80), height: integer(10, 60) }))
  }),
  Text: () => ({
    ...limits(),
    text: words(),
    fontSize: maybe(0.6, () => pick(10, 16, 20)),
    lineHeight: maybe(0.3, () => pick(1, 1.25, 2))
  }),
  TextLine: () => ({ text: words(), fontSize: maybe(0.6, () => pick(10, 16, 20)) })
};

function container(depth) {
  const type = pick(...Object.keys(containers));
  return { type, ...limits(), ...look(), alignItems: maybe(0.5, alignment), ...containers[type](depth - 1) };
}
function element(depth) {
  const type = pick(...Object.keys(others), 'Text');
  return {
    ...(depth > 0 && random() < 0.55 ? container(depth) : { type, ...others[type]() }),
    grow: maybe(0.25, () => pick(0.3, 1, 2)),
    alignSelf: maybe(0.2, alignment),
    justifySelf: maybe(0.2, alignment)
  };
}

const lines = [];
for (let i = Number(process.argv[2] ?? 1000); i > 0; i--) {
  const width = integer(80, 400);
  const height = maybe(0.3, () => integer(50, 400));
  const e = JSON.parse(JSON.stringify(container(3)));
  const places = [...layout(e, { width, height }, measure)].map(([path, p]) => [path, [p.x, p.y, p.width, p.height]]);
  lines.push(`${JSON.stringify({ description: 'random', width, height, element: e, places: Object.fromEntries(places) })}\n`);
}
process.stdout.write(lines.join(''));
