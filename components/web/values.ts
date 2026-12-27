import { Occurrence, type HostMirror, type MValue } from '@nx-lang/value-stream';

type Fields = Record<string, unknown>;

/** What `percent`, `fr` and `auto` in the NX files make of 0%, 0fr and auto. Each percent more adds 1e290, and each share 1e190. */
const percent = 1e300;
const share = 1e200;
const auto = 1e100;

/** What an NX session shows, as the element that the spec's JSON describes. A handler is the number that names it. */
export function toElement(mirror: HostMirror): unknown {
  const last = (name: string) => name.split('.').at(-1)!;
  const record = (type: number, fields: Iterable<readonly [number, MValue]>): unknown => {
    const { name, kind, fields: declared } = mirror.types[type];
    const values: Fields = {};
    for (const [index, field] of fields) {
      const value = read(field);
      if (value !== undefined) {
        // A list of one can come as just that one.
        const { name, occurrence } = declared[index];
        const isList = occurrence === Occurrence.zeroOrMore || occurrence === Occurrence.oneOrMore;
        values[name] = isList && !Array.isArray(value) ? [value] : value;
      }
    }
    if (/(^|\.)(srgb|displayP3|oklab|oklch)$/.test(name) && 'alpha' in values) {
      return cssColor(last(name), values as Record<string, number>);
    }
    return /(^|\.)color$/.test(name) && 'color' in values ? values.color : { type: last(name), ...values };
  };
  const read = (value: MValue): unknown => {
    switch (value.k) {
      case 'empty':
        return undefined;
      case 'int':
        return Number(value.v);
      case 'float':
        return size(value.v);
      case 'case': {
        // `Timing.none` is an object, because the other cases of `Timing` are. A case of a plain list of names is a string.
        const { name, cases } = mirror.types[value.type];
        const others = cases.map((other) => `${name}.${other}`);
        const isObject = mirror.types.some((type) => others.includes(type.name));
        return isObject ? { type: cases[value.index] } : cases[value.index];
      }
      case 'node': {
        const node = mirror.node(value.key)!;
        return record(node.type!, node.fields);
      }
      case 'record':
        return record(value.type, value.fields);
      case 'list':
        return value.items.map(read);
      case 'handler':
        return value.token;
      case 'bool':
      case 'string':
        return value.v;
      default:
        throw new Error(`An element can't have a ${value.k}`);
    }
  };
  return read(mirror.root!);
}

export function size(value: number): number | string {
  if (value === auto) {
    return 'auto';
  }
  if (Math.abs(value) < auto / 1e10) {
    return value;
  }
  const [zero, unit] = value > percent / 2 ? [percent, '%'] : [share, 'fr'];
  const count = Number(((value - zero) / (zero / 1e10)).toFixed(4));
  if (Math.abs(count) > 1e6) {
    throw new Error('A percentage, a share or auto was used in a sum. Do the sum first, as in percent(40 + 10)');
  }
  return `${count}${unit}`;
}

function cssColor(space: string, { alpha, ...c }: Record<string, number>): string {
  switch (space) {
    case 'srgb':
      return `#${[c.r, c.g, c.b, ...(alpha < 1 ? [alpha] : [])]
        .map((value) => Math.round(value * 255).toString(16).padStart(2, '0')).join('')}`;
    case 'displayP3':
      return `color(display-p3 ${c.r} ${c.g} ${c.b} / ${alpha})`;
    default:
      return `${space}(${Object.values(c).join(' ')} / ${alpha})`;
  }
}
