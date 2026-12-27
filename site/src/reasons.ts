/**
 * Why PortableUI differs from other frameworks, in a few words each. Several comparison pages give the same reason, so
 * it is written once here. Where a decision or a page explains more, the reason links to it. Backticks mark code.
 */
export interface Reason {
  text: string;
  link?: `/${string}`;
}

export const reasons = {
  // Form
  kept: { text: 'The engine can animate it, test it and describe it to a screen reader' },
  types: { text: 'Each type lists only the settings it uses' },
  coordinates: { text: 'The parent decides where an element goes', link: '/parts/#one-kind-of-element-two-kinds-of-parents' },
  points: { text: 'A shape is described the same way everywhere' },
  percentages: { text: 'It is data, and one chart fits any width', link: '/graphics/canvas/#canvas-percentages' },
  'percent-place': { text: 'As in SVG, 50% is always the middle', link: '/graphics/canvas/#percentages' },
  'path-size': { text: 'An outline means the same everywhere, as in SVG' },
  names: { text: 'SVG’s names, which people, design tools and AI models know', link: '/compare/svg/#svg-names' },
  color: { text: 'As in CSS and design tools' },
  'one-paint': { text: 'One setting says it all, and a color can change to a gradient' },
  'group-paint': { text: 'A shape can move without knowing its parents', link: '/graphics/group/#no-inheritance' },
  // Shapes
  'no-fill': { text: 'Black is rarely wanted', link: '/graphics/shapes/#no-default-fill' },
  corners: { text: 'Tabs and sheets round only some corners', link: '/graphics/shapes/rectangle/#corner-radius' },
  'corner-ellipse': { text: 'One number covers nearly every design', link: '/graphics/shapes/rectangle/#corner-radius' },
  'fill-rule': { text: 'SVG’s default, so a path copied from there looks the same' },
  'line-fill': { text: 'As in SVG. Without a `fill`, it stays a line' },
  'arc-box': { text: 'It matches `Circle`, and a wider stroke doesn’t move it', link: '/graphics/shapes/arc/#arc-center' },
  'arc-sweep': { text: 'The sign gives the direction, and a gauge changes one number', link: '/graphics/shapes/arc/#arc-sweep' },
  'arc-animates': { text: 'An angle can animate, and a full circle is possible', link: '/graphics/shapes/arc/#arc-sweep' },
  'arc-circular': { text: 'Gauges, rings and charts are circular', link: '/graphics/shapes/arc/#arc-circular' },
  degrees: { text: 'Easier to read and write in data', link: '/graphics/shapes/arc/#arc-degrees' },
  donut: { text: 'Donut charts need the hole', link: '/graphics/shapes/sector/#sector' },
  // Stroke
  'stroke-width': { text: 'SVG’s default. A stroke shows once it has a paint' },
  centered: { text: 'Every engine can do it for any shape', link: '/graphics/stroke/#stroke-center' },
  cap: { text: 'SVG’s default, which ends exactly at the point' },
  'one-cap': { text: 'Different ends are rare, and SVG has one setting' },
  'cap-join': { text: 'Ends and corners are separate choices, as in SVG' },
  miter: { text: 'SVG’s default, which cuts off long spikes sooner' },
  dashes: { text: 'As in SVG. Changing the width leaves the dashes alone' },
  'has-dashes': { text: 'Charts and selections use them' },
  'flat-stroke': { text: 'Shorter, and one setting can change alone', link: '/compare/svg/#flat-stroke' },
  // Paint and shadows
  'gradient-direction': { text: 'SVG’s default' },
  'gradient-units': { text: 'One gradient works on a shape of any size', link: '/foundation/paint/#gradient-units' },
  fractions: { text: 'Fractions of the box, as in SVG' },
  'gradient-circle': { text: 'As in SVG, it fits the box' },
  'conic-zero': { text: 'The same zero as an arc, so the two line up', link: '/graphics/shapes/arc/#arc-zero' },
  conic: { text: 'A gauge that changes color along its arc needs one', link: '/foundation/paint/#conic-gradient' },
  stops: { text: 'A color can’t lose its place' },
  shadows: { text: 'Designs often layer a sharp shadow and a soft one' },
  'shadow-start': { text: 'Nothing is added that you didn’t ask for' },
  blur: { text: 'Numbers copy across from CSS and design tools', link: '/foundation/shadows/#shadow-blur' },
  // Any element
  pivot: { text: 'SVG’s rule. `cx` and `cy` give another point', link: '/foundation/transforms/#transform-pivot' },
  clip: { text: 'Its numbers can animate', link: '/graphics/clipping/#clip-shape' },
  bounds: { text: 'Shadows and focus rings can reach past the edge', link: '/graphics/canvas/#clip-to-bounds' },
  opacity: { text: 'Overlapping parts don’t show through each other' },
  transition: { text: 'The program only sends new values', link: '/foundation/animation/' },
  pointer: { text: 'Plain data can’t hold a handler', link: '/graphics/canvas/#pointer' },
  // Text and images
  text: { text: 'Wrapping belongs with layout, in `Text`', link: '/layout/text/' },
  middle: { text: 'Labels look centered in any font', link: '/graphics/text-line/#text-middle' },
  'letter-spacing': { text: 'As in CSS, 0 means no change' },
  contain: { text: 'Nothing is cut off unless you ask' },
  // Layout
  look: { text: 'No extra element just for a border', link: '/layout/containers/#own-look' },
  margin: { text: 'The parent makes the space', link: '/layout/size/#no-margin' },
  placement: { text: 'Shorter, and there are only five', link: '/layout/placing/#child-settings' },
  cells: { text: 'Nobody has to count, or renumber', link: '/layout/containers/grid/#grid-numbers' },
  'row-heights': { text: 'The height is beside the row it is for', link: '/layout/containers/grid-row/#grid-row-settings' },
  'auto-narrows': { text: 'Text stays readable on a narrow screen', link: '/layout/sizing-rules/#columns-of-a-grid' },
  spreading: { text: 'Buttons and headers often need it' },
  grow: { text: 'As in CSS, so it works with `width` and `wrap`', link: '/layout/placing/#grow-adds' },
  narrows: { text: 'Icons keep their shape, and a `width` means what it says', link: '/layout/sizing-rules/#who-narrows' },
  stretch: { text: 'CSS’s default' },
  'no-gap': { text: 'Nothing is added that you didn’t ask for' },
  sides: { text: 'Covers most designs, in any reading direction', link: '/layout/look/#padding-sides' },
  'line-height': { text: 'The same height on every engine', link: '/layout/text/#line-height' },
  'shape-stretch': { text: 'A shape means the same everywhere, and a `Box` stretches', link: '/layout/placing/#parent-places' },
  'border-inside': { text: 'Content never runs under it', link: '/layout/look/#border-space' },
  'box-align': { text: '`alignItems` means the same in a `Row`', link: '/layout/containers/z-stack/#box-alignment' }
} satisfies Record<string, Reason>;
