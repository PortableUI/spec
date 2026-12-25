const linear = (c: number) => (c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4);
const gamma = (c: number) => (c <= 0.0031308 ? c * 12.92 : 1.055 * c ** (1 / 2.4) - 0.055);

/** `#rrggbb` or `#rrggbbaa` as OKLab with premultiplied alpha, the form colors mix in. */
export function toLab(hex: string): number[] {
  const part = (i: number) => parseInt(hex.slice(i, i + 2), 16) / 255;
  const [r, g, b] = [linear(part(1)), linear(part(3)), linear(part(5))];
  const a = hex.length === 9 ? part(7) : 1;
  const l = Math.cbrt(0.4122214708 * r + 0.5363325363 * g + 0.0514459929 * b);
  const m = Math.cbrt(0.2119034982 * r + 0.6806995451 * g + 0.1073969566 * b);
  const s = Math.cbrt(0.0883024619 * r + 0.2817188376 * g + 0.6299787005 * b);
  return [
    a * (0.2104542553 * l + 0.793617785 * m - 0.0040720468 * s),
    a * (1.9779984951 * l - 2.428592205 * m + 0.4505937099 * s),
    a * (0.0259040371 * l + 0.7827717662 * m - 0.808675766 * s),
    a
  ];
}

export function fromLab([pl, pa, pb, alpha]: number[]): string {
  if (alpha <= 0) {
    return '#00000000';
  }
  const [L, A, B] = [pl / alpha, pa / alpha, pb / alpha];
  const l = (L + 0.3963377774 * A + 0.2158037573 * B) ** 3;
  const m = (L - 0.1055613458 * A - 0.0638541728 * B) ** 3;
  const s = (L - 0.0894841775 * A - 1.291485548 * B) ** 3;
  const byte = (c: number) =>
    Math.round(Math.min(1, Math.max(0, c)) * 255)
      .toString(16)
      .padStart(2, '0');
  const rgb = [
    4.0767416621 * l - 3.3077115913 * m + 0.2309699292 * s,
    -1.2684380046 * l + 2.6097574011 * m - 0.3413193965 * s,
    -0.0041960863 * l - 0.7034186147 * m + 1.707614701 * s
  ];
  return `#${rgb.map((c) => byte(gamma(Math.max(0, c)))).join('')}${alpha < 1 ? byte(alpha) : ''}`;
}
