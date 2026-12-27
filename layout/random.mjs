/**
 * Writes tests of random layouts, one on each line, in the format of layout/tests. The places are what the TypeScript code
 * comes to, so the layout code in another language can be compared with it:
 *
 *   node layout/random.mjs 5000 | dotnet run --project layout/csharp/tests -- -
 *   node layout/random.mjs 5000 | cargo test --manifest-path layout/rust/Cargo.toml -- -
 *
 * The second argument is a seed, to get other layouts. browser.mjs compares the same layouts with a browser.
 */
import { layout } from '../renderer/src/layout.ts';
import { measure } from '../renderer/src/made-up-font.ts';

let seed = 1;
/** Mulberry32. It stays within 32 bits, because a number that loses its last digits soon repeats itself. */
const random = () => {
  seed = (seed + 0x6d2b79f5) | 0;
  let t = Math.imul(seed ^ (seed >>> 15), 1 | seed);
  t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
  return ((t ^ (t >>> 14)) >>> 0) / 2 ** 32;
};
const integer = (from, to) => from + Math.floor(random() * (to - from + 1));
const pick = (...options) => options[integer(0, options.length - 1)];
/** Something that is only there some of the time. */
const maybe = (chance, make) => (random() < chance ? make() : undefined);
const some = (from, to, make) => Array.from({ length: integer(from, to) }, make);
/** Mostly a whole number, but also none at all, and one whose sums are rounded. */
const size = (from, to) => (random() < 0.9 ? integer(from, to) : pick(0, 1 / 3, integer(from, to) * 1.1));

const alignment = () => pick('stretch', 'start', 'center', 'end', 'baseline');
const length = () => (random() < 0.9 ? pick(integer(10, 80), 'auto', 'auto', '1fr', '2fr', '0.5fr', '30%', '50%') : pick(0, '0fr', '0.1fr', '0%', '150%'));
const limits = () => ({
  width: maybe(0.15, () => size(30, 250)),
  height: maybe(0.15, () => size(30, 160)),
  minWidth: maybe(0.1, () => size(0, 120)),
  maxWidth: maybe(0.1, () => size(10, 200)),
  minHeight: maybe(0.1, () => size(10, 80)),
  maxHeight: maybe(0.1, () => size(5, 100))
});
const look = () => ({
  padding: maybe(0.4, () => size(1, 12)),
  paddingHorizontal: maybe(0.2, () => size(1, 12)),
  paddingVertical: maybe(0.2, () => size(1, 12)),
  border: maybe(0.3, () => '#000000'),
  borderWidth: maybe(0.3, () => integer(1, 4))
});
const word = () => 'x'.repeat(random() < 0.95 ? integer(1, 9) : integer(10, 30));
const words = () => some(1, 9, word).join(random() < 0.95 ? ' ' : '  ') + (random() < 0.95 ? '' : ' ');
const fontSize = () => maybe(0.6, () => (random() < 0.8 ? pick(10, 16, 20) : 10 + random() * 10));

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
      () => ({ minColumnWidth: integer(5, 90), children: some(0, 6, () => inGrid(depth)) }),
      () => ({ columns: maybe(0.85, () => some(1, 4, length)), children: some(0, 6, () => inGrid(depth)) }),
      () => ({
        minColumnWidth: maybe(0.1, () => integer(5, 90)),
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
    text: random() < 0.02 ? '' : random() < 0.9 ? words() : `${words()}\n${words()}`,
    fontSize: fontSize(),
    maxLines: maybe(0.1, () => integer(1, 3)),
    lineHeight: maybe(0.3, () => pick(1, 1.25, 2))
  }),
  TextLine: () => ({ text: words(), fontSize: fontSize() })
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

/** A number of layouts, each with the space it is given. */
export function randomLayouts(count, from = 1) {
  seed = from;
  return Array.from({ length: count }, () => ({
    width: size(80, 400),
    height: maybe(0.3, () => size(50, 400)),
    element: JSON.parse(JSON.stringify(container(3)))
  }));
}

if (import.meta.main) {
  const [, , count = 1000, from = 1] = process.argv;
  const lines = randomLayouts(Number(count), Number(from)).map(({ width, height, element }) => {
    const places = [...layout(element, { width, height }, measure)].map(([path, p]) => [path, [p.x, p.y, p.width, p.height]]);
    return `${JSON.stringify({ description: 'random', width, height, element, places: Object.fromEntries(places) })}\n`;
  });
  // If they repeated themselves, a comparison would show less than it seems to.
  if (new Set(lines).size < lines.length * 0.98) {
    throw new Error('Too many of the layouts are the same');
  }
  process.stdout.write(lines.join(''));
}
