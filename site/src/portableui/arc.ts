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
