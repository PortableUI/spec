import schema from '../../behavior/schema.json';
import { bases, declaration, propertyNames } from './nx.ts';

/** The parts of JSON Schema that the generated schemas use. */
interface Schema {
  $ref?: string;
  const?: string;
  enum?: string[];
  oneOf?: Schema[];
  type?: string;
  items?: Schema;
  properties?: Record<string, Schema>;
  required?: string[];
  minimum?: number;
  exclusiveMinimum?: number;
  maximum?: number;
  exclusiveMaximum?: number;
  default?: unknown;
  description?: string;
  /** What an element can report, by name. */
  events?: Record<string, Schema>;
}

export interface Property {
  name: string;
  /** As HTML. */
  type: string;
  /** As HTML. */
  fallback: string;
  description: string;
}

export interface Event {
  name: string;
  /** The values that come with it, as HTML. */
  values: string;
  description: string;
}

/** One table of properties, or a choice between several. */
export interface Section {
  /** Undefined for the element the page is about, which its title already names. */
  name?: string;
  description?: string;
  groups: { name?: string; description?: string; properties: Property[] }[];
}

const definitions = schema.$defs as unknown as Record<string, Schema>;
const target = ({ $ref }: Schema) => $ref?.replace('#/$defs/', '');

/** Where the types that have a page or section of their own are explained, and what a table calls them. */
const linked: Record<string, [text: string, href: string]> = {
  Paint: ['color or gradient', '/foundation/paint/'],
  Color: ['color', '/foundation/paint/#colors'],
  Shadow: ['`Shadow`', '/foundation/shadows/'],
  Transform: ['`Transform`', '/foundation/transforms/'],
  Transition: ['`Transition`', '/foundation/animation/#changes'],
  Offstage: ['`Offstage`', '/foundation/animation/#arrival-and-removal'],
  Accessibility: ['`Accessibility`', '/foundation/ui-element/#accessibility'],
  FilledShape: ['`FilledShape`', '/graphics/shapes/filled-shape/'],
  UIElement: ['`UIElement`', '/foundation/ui-element/'],
  GridLength: ['`GridLength`', '/layout/containers/grid/#column-widths'],
  GridRow: ['`GridRow`', '/layout/containers/grid-row/'],
  Interaction: ['`Interaction`', '/behavior/press-area/#interaction'],
  Offset: ['`Offset`', '/behavior/drag-area/#offset'],
  RangeValue: ['`RangeValue`', '/behavior/drag-area/#rangevalue'],
  CanvasCoordinate: ['number or percentage', '/graphics/canvas/#percentages'],
  CanvasLength: ['number or percentage', '/graphics/canvas/#percentages']
};
const units: Record<string, string> = {
  Coordinate: 'number',
  Length: 'number ≥&nbsp;0',
  Angle: 'number, in degrees',
  Duration: 'number, in milliseconds'
};

const code = (text: string) => `<code>${text}</code>`;

function typeText(property: Schema): string {
  const name = target(property);
  if (name && units[name]) {
    return units[name];
  }
  if (name && linked[name]) {
    const [text, href] = linked[name];
    return `<a href="${href}">${text.replace(/`(\w+)`/, '<code>$1</code>')}</a>`;
  }
  const { enum: choices, type, items, properties, oneOf } = name ? definitions[name] : property;
  if (choices) {
    return `${choices.slice(0, -1).map(code).join(', ')} or ${code(choices.at(-1)!)}`;
  }
  if (items) {
    return `list of ${typeText(items).replace('number', 'numbers')}`;
  }
  if (name && (properties || oneOf)) {
    return code(name);
  }
  if (oneOf) {
    return oneOf.map(typeText).join(' or ');
  }
  return [type, range(name ? definitions[name] : property)].filter(Boolean).join(' ');
}

/** The range of a number, as HTML. */
function range({ minimum, exclusiveMinimum, maximum, exclusiveMaximum }: Schema): string | undefined {
  const value = (sign: string, limit?: number) =>
    limit === undefined ? undefined : `${sign}&nbsp;${String(limit).replace('-', '−')}`;
  if (minimum !== undefined && maximum !== undefined) {
    return `${value('from', minimum)} ${value('to', maximum)}`;
  }
  const limits = [
    value('≥', minimum),
    value('&gt;', exclusiveMinimum),
    value('≤', maximum),
    value('&lt;', exclusiveMaximum)
  ];
  return limits.filter(Boolean).join(' and ') || undefined;
}

function defaultText(value: unknown): string {
  if (typeof value !== 'object' || value === null) {
    return code(String(value));
  }
  return code('type' in value ? String(value.type) : Object.values(value).join(', '));
}

/** What a property is for, and what the values mean where its type says so. */
function meaning(property: Schema): string {
  const name = target(property);
  const type = name ? definitions[name] : undefined;
  const explained = name && !units[name] && !linked[name] && !type?.properties && !type?.oneOf;
  return [property.description, explained ? type?.description : undefined].filter(Boolean).join(' ');
}

function rows({ properties = {}, required = [] }: Schema, names: string[]): Property[] {
  return names.map((name) => {
    const property = properties[name];
    const missing = required.includes(name) ? 'Required' : 'None';
    return {
      name,
      type: typeText(property),
      fallback: property.default !== undefined ? defaultText(property.default) : missing,
      description: meaning(property)
    };
  });
}

const fieldNames = ({ properties = {} }: Schema) => Object.keys(properties).filter((name) => name !== 'type');

/**
 * The properties that types add to what they extend, as tables. Types that only name a set of values have none. `only`
 * leaves out an element's other properties.
 */
export function sections(types: string[], only?: string[]): Section[] {
  const result: Section[] = [];
  for (const type of types) {
    const definition = definitions[type];
    const component = / component </.test(declaration(type));
    if (component && propertyNames(type).length > 0) {
      // The schema has no abstract types, but whatever extends one has its properties.
      const names = propertyNames(type).filter((name) => !only || only.includes(name));
      const owner = [definition, ...Object.values(definitions)].find((one) =>
        names.every((name) => one?.properties?.[name])
      );
      if (!owner) {
        throw new Error(`The schema has nothing with the properties of ${type}`);
      }
      // A page about several abstract types shows them as one table.
      const last = result.at(-1);
      if (last && !last.name) {
        last.groups[0].properties.push(...rows(owner, names));
      } else {
        result.push({ groups: [{ properties: rows(owner, names) }] });
      }
    } else if (component) {
      continue;
    } else if (definition.oneOf) {
      const groups = definition.oneOf
        .filter((choice) => !choice.$ref)
        .map((choice) => ({
          name: choice.properties!.type.const,
          description: choice.description,
          properties: rows(choice, fieldNames(choice))
        }));
      result.push({ name: type, description: definition.description, groups });
    } else if (definition.properties) {
      const groups = [{ properties: rows(definition, fieldNames(definition)) }];
      result.push({ name: type, description: definition.description, groups });
    }
  }
  return result;
}

/** The events of an element, which are its own. No element inherits any. */
export const events = (type: string): Event[] =>
  Object.entries(definitions[type]?.events ?? {}).map(([name, { properties = {}, description = '' }]) => ({
    name,
    values: Object.entries(properties).map(([field, value]) => `${code(field)}: ${typeText(value)}`).join('<br>') || 'Nothing',
    description
  }));

/** The properties an element gets from each type it inherits from, nearest first. */
export const inherited = (type: string): { from: string; names: string[] }[] =>
  bases(type)
    .map((from) => ({ from, names: propertyNames(from) }))
    .filter(({ names }) => names.length > 0);
