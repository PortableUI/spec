// Writes graphics/schema.json from the NX files in graphics/nx. With --check, only reports whether it is up to date.
//
// NX reads the files and lists what they declare. This turns that list into the JSON an engine receives: each element
// and union case names itself in `type`, and a color is a hex string, also where it is a whole paint.
import { readFileSync, writeFileSync } from 'node:fs';
import { createNxHost, loadNxModule } from '@nx-lang/sdk-wasm';

const graphics = new URL('../graphics/', import.meta.url);
const files = ['basics.nx', 'graphics.nx'];
const output = new URL('schema.json', graphics);

const host = createNxHost(await loadNxModule());
const uri = (file) => `nx://portableui/${file}`;
const snapshot = host.createLanguageSnapshot(
  files.map((file) => ({ uri: uri(file), identity: file, source: readFileSync(new URL(`nx/${file}`, graphics), 'utf8') }))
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
function defaultValue(text) {
  if (/^#[0-9a-fA-F]{6}$/.test(text)) {
    return text;
  }
  const element = /^<([\w.]+)((?:\s+\w+=[^\s"<>{}]+)*)\s*\/>$/.exec(text);
  if (element) {
    const [union, unionCase] = element[1].split('.');
    const fields = [...element[2].matchAll(/(\w+)=(\S+)/g)].map(([, name, value]) => [name, defaultValue(value)]);
    if (element[1] === 'Paint.color') {
      return fields[0][1];
    }
    const isCase = declarations.get(union)?.kind === 'union';
    return { ...(isCase ? { type: unionCase } : {}), ...Object.fromEntries(fields) };
  }
  if (/^(true|false|-?\d+(\.\d+)?)$/.test(text)) {
    return JSON.parse(text);
  }
  if (/^\w+$/.test(text)) {
    return text;
  }
  throw new Error(`Can't write the default ${text} as JSON`);
}

/** An object with the given properties and no others. `type` names it, where it has one. */
function objectSchema(properties = [], type) {
  const schema = { type: 'object', properties: type ? { type: { const: type } } : {} };
  const required = type ? ['type'] : [];
  if (declarations.get(type)?.kind === 'component') {
    schema.properties.key = { type: 'string', description: 'Identifies the element among its siblings.' };
  }
  for (const { name, type: propertyType, default: fallback, doc, flags, bounds } of properties) {
    schema.properties[name] = {
      ...typeSchema(propertyType, bounds),
      ...(fallback === undefined ? {} : { default: defaultValue(fallback) }),
      ...described(doc)
    };
    if (fallback === undefined && !flags?.includes('optional')) {
      required.push(name);
    }
  }
  return { ...schema, ...(required.length > 0 ? { required } : {}), additionalProperties: false };
}

function declarationSchema(declaration) {
  const { name, kind, type, bounds, properties, cases } = declaration;
  if (name === 'Color') {
    return { type: 'string', pattern: '^#([0-9a-fA-F]{6}|[0-9a-fA-F]{8})$', description: 'sRGB, #rrggbb or #rrggbbaa.' };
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
        return { oneOf: [ref('Color'), ...gradients.map(({ name, properties }) => objectSchema(properties, name))] };
      }
      return cases.some((unionCase) => unionCase.properties)
        ? { oneOf: cases.map((unionCase) => objectSchema(unionCase.properties, unionCase.name)) }
        : { enum: cases.map((unionCase) => unionCase.name) };
    case 'component':
      return abstract.has(name)
        ? { oneOf: [...own].filter((other) => !abstract.has(other) && extendsFrom(other, name)).map(ref) }
        : objectSchema(properties, name);
    case 'record':
      return objectSchema(properties);
    default:
      throw new Error(`Can't write ${name}, a ${kind}, as JSON Schema`);
  }
}

const extendsFrom = (name, base) => declarations.get(name).bases.includes(base);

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

// Start at the drawing and follow what each type refers to.
const definitions = new Map();
ref('Drawing');
for (const name of used) {
  const declaration = declarations.get(name);
  if (!declaration) {
    throw new Error(`Nothing declares ${name}`);
  }
  const schema = declarationSchema(declaration);
  definitions.set(name, { ...schema, ...(schema.description ? {} : described(declaration.doc)) });
}

const schema = {
  $schema: 'https://json-schema.org/draft/2020-12/schema',
  title: 'PortableUI Graphics, draft',
  $comment: 'Generated from graphics/nx by scripts/generate-schema.mjs. Edit the NX files instead.',
  $ref: '#/$defs/Drawing',
  $defs: Object.fromEntries([...definitions].sort(([a], [b]) => (a < b ? -1 : 1)))
};
const text = `${JSON.stringify(schema, null, 2)}\n`;
if (!process.argv.includes('--check')) {
  writeFileSync(output, text);
} else if (readFileSync(output, 'utf8') !== text) {
  console.error('graphics/schema.json is out of date. Run "npm run schema" and commit the result.');
  process.exitCode = 1;
}
snapshot.dispose();
host.dispose();
