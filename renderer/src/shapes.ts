import type { CornerRadii } from './types.ts';

const round = (n: number) => +n.toFixed(4);

export function pointAt(cx: number, cy: number, radius: number, degrees: number): [number, number] {
  const a = (degrees * Math.PI) / 180;
  return [round(cx + radius * Math.cos(a)), round(cy + radius * Math.sin(a))];
}

/** SVG path data for an arc, or an empty string when there is nothing to draw. */
export function arcPath(cx: number, cy: number, radius: number, start: number, sweep: number): string {
  sweep = Math.min(360, Math.max(-360, sweep));
  if (radius <= 0 || Math.abs(sweep) < 0.0001) {
    return '';
  }
  const flag = sweep > 0 ? 1 : 0;
  const [x0, y0] = pointAt(cx, cy, radius, start);
  if (Math.abs(sweep) === 360) {
    // One SVG arc can't return to its own start, so a full circle takes two halves.
    const [x1, y1] = pointAt(cx, cy, radius, start + 180);
    return `M${x0} ${y0}A${radius} ${radius} 0 1 ${flag} ${x1} ${y1}A${radius} ${radius} 0 1 ${flag} ${x0} ${y0}Z`;
  }
  const [x1, y1] = pointAt(cx, cy, radius, start + sweep);
  return `M${x0} ${y0}A${radius} ${radius} 0 ${Math.abs(sweep) > 180 ? 1 : 0} ${flag} ${x1} ${y1}`;
}

/** SVG path data for a slice of a circle or ring, or an empty string when there is nothing to draw. */
export function sectorPath(
  cx: number, cy: number, outer: number, inner: number, start: number, sweep: number
): string {
  const edge = arcPath(cx, cy, outer, start, sweep);
  if (!edge || inner >= outer) {
    return '';
  }
  // The inner edge goes back the other way, which leaves the middle of a full ring empty.
  const back = arcPath(cx, cy, inner, start + sweep, -sweep);
  if (Math.abs(sweep) >= 360) {
    return edge + back;
  }
  return `${edge}L${(back || `M${cx} ${cy}`).slice(1)}Z`;
}

/** SVG path data for a rectangle with a radius for each corner. */
export function rectanglePath(x: number, y: number, width: number, height: number, radii: CornerRadii): string {
  const most = Math.min(width, height) / 2;
  const [tl, tr, br, bl] = [radii.topLeft, radii.topRight, radii.bottomRight, radii.bottomLeft].map((radius) =>
    Math.min(most, radius ?? 0)
  );
  const corner = (radius: number, endX: number, endY: number) => `A${radius} ${radius} 0 0 1 ${endX} ${endY}`;
  return (
    `M${x + tl} ${y}H${x + width - tr}${corner(tr, x + width, y + tr)}` +
    `V${y + height - br}${corner(br, x + width - br, y + height)}` +
    `H${x + bl}${corner(bl, x, y + height - bl)}V${y + tl}${corner(tl, x + tl, y)}Z`
  );
}
