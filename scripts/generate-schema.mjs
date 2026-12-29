// Turns the NX files that define a part into the JSON Schema of what an engine receives.
//
// NX reads the files and lists what they declare. This turns that list into JSON: each element and union case names
// itself in `type`, a color is a hex string, also where it is a whole paint, a percentage is a string such as "50%", and
// a share of a grid is one such as "1fr".
//
// An element's `events` are what an engine can send back about it. JSON Schema ignores a keyword it doesn't know.
import { definition, host } from './nx.mjs';

export function generateSchema(part) {
  const sources = definition(part);
  const files = sources.map(({ identity }) => identity);
  const uri = (file) => `nx://portableui/${file}`;
  const snapshot = host.createLanguageSnapshot(
    sources.map(({ identity, source }) => ({ uri: uri(identity), identity, source }))
  );
  const problems = snapshot.diagnostics().documents.flatMap(({ identity, diagnostics }) =>
    diagnostics.map(({ message }) => `${identity}: ${message}`)
  );
  if (problems.length > 0) {
    throw new Error(problems.join('\n'));
  }

  /** Every declaration in the files and those they refer to, by name, with the names of its bases. */
  const declarations = new Map();
  /** The names declared in the files themselves. */
  const own = new Set();
  const abstract = new Set();
  const trees = files.map((file) => snapshot.sourceTree(uri(file)));
  for (const tree of trees) {
    for (const declaration of tree.declarations) {
      const bases = declaration.bases?.map((index) => tree.declarations[index].name) ?? [];
      if (!declarations.has(declaration.name) || files.includes(declaration.module)) {
        declarations.set(declaration.name, { ...declaration, bases });
      }
    }
    for (const node of tree.nodes.filter(({ role }) => role === 'declaration')) {
      own.add(node.name);
      if (node.flags?.includes('abstract')) {
        abstract.add(node.name);
      }
    }
  }

  const used = new Set();
  const ref = (name) => {
    used.add(name);
    return { $ref: `#/$defs/${name}` };
  };
  const described = (doc) => (doc ? { description: doc.replace(/\s*\n\s*/g, ' ') } : {});

  const primitives = { float64: 'number', int: 'integer', string: 'string', boolean: 'boolean' };

  /** The schema of a type as NX spells it. `finite` needs nothing, because JSON has no other numbers. */
  function typeSchema(type, bounds) {
    if (type.endsWith('+')) {
      return { type: 'array', items: typeSchema(type.slice(0, -1)), minItems: 1 };
    }
    const name = type.split(' where ')[0];
    if (!(name in primitives)) {
      return ref(name.split('.').at(-1));
    }
    const schema = { type: primitives[name] };
    if (bounds?.min !== undefined && bounds.min !== -Number.MAX_VALUE) {
      schema[bounds.minExclusive ? 'exclusiveMinimum' : 'minimum'] = bounds.min;
    }
    if (bounds?.max !== undefined && bounds.max !== Number.MAX_VALUE) {
      schema[bounds.maxExclusive ? 'exclusiveMaximum' : 'maximum'] = bounds.max;
    }
    return schema;
  }

  /** A default as JSON. Defaults are literals, case names, or an element whose attributes are literals. */
  function defaultValue(text, units = []) {
    if (/^#[0-9a-fA-F]{6}$/.test(text)) {
      return text;
    }
    const element = /^<([\w.]+)((?:\s+\w+=[^\s"<>{}]+)*)\s*\/>$/.exec(text);
    if (element) {
      const [union, unionCase] = element[1].split('.');
      const fields = [...element[2].matchAll(/(\w+)=(\S+)/g)].map(([, name, value]) => [name, defaultValue(value)]);
      const isCase = declarations.get(union)?.kind === 'union';
      return { ...(isCase ? { type: unionCase } : {}), ...Object.fromEntries(fields) };
    }
    if (/^(true|false|-?\d+(\.\d+)?)$/.test(text)) {
      return JSON.parse(text);
    }
    // JSON has a number with a unit, such as a duration, as just the number that NX stores.
    const [, number, unit] = /^(-?\d+(?:\.\d+)?)([a-z]+)$/.exec(text) ?? [];
    const factor = units.find(({ name }) => name === unit)?.factor;
    if (factor) {
      return number * factor;
    }
    if (/^[A-Za-z_]\w*$/.test(text)) {
      return text;
    }
    throw new Error(`Can't write the default ${text} as JSON`);
  }

  /** An object with the given properties and no others. `type` names it, where it has one. */
  function objectSchema(properties = [], type) {
    const schema = { type: 'object', properties: type ? { type: { const: type } } : {} };
    const required = type ? ['type'] : [];
    for (const { name, type: propertyType, default: fallback, doc, flags, bounds, units } of properties) {
      schema.properties[name] = {
        ...typeSchema(propertyType, bounds),
        ...(fallback === undefined ? {} : { default: defaultValue(fallback, units) }),
        ...described(doc)
      };
      if (fallback === undefined && !flags?.includes('optional')) {
        required.push(name);
      }
    }
    return { ...schema, ...(required.length > 0 ? { required } : {}), additionalProperties: false };
  }

  /**
   * What an element can report, by name, with the values that come along. The list of declarations leaves this out, so it
   * is read from the text.
   */
  function eventSchemas({ module, range }) {
    const text = Buffer.from(sources.find(({ identity }) => identity === module).source)
      .subarray(range.startByte, range.endByte).toString();
    const block = /^  emits \{\n(.*?)^  \}/ms.exec(text)?.[1] ?? '';
    const events = [...block.matchAll(/((?:^ *\/\/\/ .*\n)*)^    (\w+) \{(.*?)\}(?: *\/\/\/ (.*))?$/gm)];
    return events.map(([, above, name, fields, beside]) => {
      const properties = [...fields.matchAll(/(\w+): (\w+)/g)].map(([, name, type]) => [name, typeSchema(type)]);
      const doc = beside ?? above.replace(/^ *\/\/\/ /gm, '').trim();
      return [name, { type: 'object', properties: Object.fromEntries(properties), ...described(doc) }];
    });
  }

  /** The elements that only one parent can have. NX can't say so, and lets any element go in any container. */
  const onlyIn = { GridRow: 'Grid' };

  /** The schema of an element, where some of its children can't be in any other. */
  function componentSchema(declaration) {
    const { name, properties } = declaration;
    const schema = objectSchema(properties, name);
    const events = eventSchemas(declaration);
    if (events.length > 0) {
      schema.events = Object.fromEntries(events);
    }
    const extra = Object.keys(onlyIn).filter((child) => onlyIn[child] === name);
    if (extra.length > 0) {
      schema.properties.children.items = { oneOf: [ref('UIElement'), ...extra.map(ref)] };
    }
    return schema;
  }

  const caseSchema = ({ name, properties, doc }) => ({ ...objectSchema(properties, name), ...described(doc) });

  /** A length without a unit, which JSON writes as just the number. */
  function plainLength(cases) {
    const [value] = cases.find(({ name }) => name === 'length').properties;
    const { type, bounds } = declarations.get(value.type);
    return typeSchema(type, bounds);
  }

  function declarationSchema(declaration) {
    const { name, kind, type, bounds, properties, cases } = declaration;
    if (name === 'Color') {
      return { type: 'string', pattern: '^#([0-9a-fA-F]{6}|[0-9a-fA-F]{8})$', description: 'sRGB, #rrggbb or #rrggbbaa.' };
    }
    if (name === 'CanvasCoordinate' || name === 'CanvasLength') {
      const pattern = name === 'CanvasLength' ? '^\\d+(\\.\\d+)?%$' : '^-?\\d+(\\.\\d+)?%$';
      return { oneOf: [plainLength(cases), { type: 'string', pattern }], ...described(declaration.doc) };
    }
    if (name === 'GridLength') {
      const written = [{ const: 'auto' }, { type: 'string', pattern: '^\\d+(\\.\\d+)?(fr|%)$' }];
      return { oneOf: [plainLength(cases), ...written], ...described(declaration.doc) };
    }
    switch (kind) {
      case 'alias': {
        // An alias of another module's alias, such as Duration, takes that one's type and description.
        const target = files.includes(declaration.module) ? imported(type) : undefined;
        return { ...typeSchema(target?.type ?? type, bounds), ...described(declaration.doc ?? target?.doc) };
      }
      case 'union':
        if (name === 'Paint') {
          const [, ...gradients] = cases;
          return { oneOf: [ref('Color'), ...gradients.map(caseSchema)] };
        }
        return cases.some((unionCase) => unionCase.properties)
          ? { oneOf: cases.map(caseSchema) }
          : { enum: cases.map((unionCase) => unionCase.name) };
      case 'component':
        return abstract.has(name)
          ? { oneOf: [...own].filter((other) => canStandFor(other, name)).map(ref) }
          : componentSchema(declaration);
      case 'record':
        return objectSchema(properties);
      default:
        throw new Error(`Can't write ${name}, a ${kind}, as JSON Schema`);
    }
  }

  /** Whether an element can go wherever its base can. */
  const canStandFor = (name, base) =>
    !abstract.has(name) && !(name in onlyIn) && declarations.get(name).bases.includes(base);

  /** The declaration in a library that `type`, such as design.Duration, names. */
  function imported(type) {
    if (!type.includes('.') || type.includes(' ')) {
      return undefined;
    }
    const name = type.split('.').at(-1);
    const found = trees
      .flatMap((tree) => tree.declarations)
      .find((declaration) => declaration.name === name && !files.includes(declaration.module));
    if (!found) {
      throw new Error(`No library declares ${type}`);
    }
    return found;
  }

  // Start at what an engine receives and follow what each type refers to.
  const definitions = new Map();
  ref(part.receives);
  for (const name of used) {
    const declaration = declarations.get(name);
    if (!declaration) {
      throw new Error(`Nothing declares ${name}`);
    }
    const schema = declarationSchema(declaration);
    definitions.set(name, { ...schema, ...(schema.description ? {} : described(declaration.doc)) });
  }

  snapshot.dispose();
  return {
    $schema: 'https://json-schema.org/draft/2020-12/schema',
    title: `${part.title}, draft`,
    $comment: `Generated from ${part.folders.map((folder) => `${folder}/nx`).join(' and ')}. Edit the NX files instead.`,
    $ref: `#/$defs/${part.receives}`,
    $defs: Object.fromEntries([...definitions].sort(([a], [b]) => (a < b ? -1 : 1)))
  };
}
