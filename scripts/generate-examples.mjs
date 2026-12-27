// Turns the NX examples of a part into the JSON an engine receives.
import { evaluateComponent, evaluateFunction, linkNxIrProgram, prepareNxIrModule } from '@nx-lang/ir-runtime';
import { definition, host, nxFiles } from './nx.mjs';

/** The examples as JSON text. The schema says which values are defaults, which are left out. */
export function generateExamples(part, { $defs }) {
  const examples = nxFiles(`${part.name}/examples`);
  const modules = [...definition(part), ...examples];
  return examples.map(({ identity }) => {
    const element = evaluate(modules, identity, $defs);
    const text = `${JSON.stringify(json(element, $defs[typeName(element)], $defs), null, 2)}\n`;
    return { path: identity.replace(/\.nx$/, '.json'), text };
  });
}

/** What a parent reads from a component is passed to the outermost element the component draws. */
const handedOn = ['key', 'grow', 'alignSelf', 'justifySelf', 'columnSpan', 'rowSpan'];

/**
 * What `percent` in foundation.nx, and `fr` and `auto` in layout.nx, make of 0%, 0fr and auto. Each percent more adds
 * 1e290, and each share 1e190. No real coordinate is this large.
 */
const percent = 1e300;
const share = 1e200;
const auto = 1e100;

/** A length, a coordinate or a grid's size in the form JSON gives it. */
export function size(value) {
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

const typeName = ({ $type }) => $type.split('.').at(-1);

/** The element at the end of a file, with what each component written in NX draws in place of the component. */
function evaluate(modules, entry, defs) {
  const artifact = host.buildWorkspaceArtifact({ modules, entry });
  const prepared = new Map(
    artifact.generateNxIr({ modules: [] }).map(({ bytes, metadata }) => [metadata.identity, prepareNxIrModule(bytes)])
  );
  artifact.dispose();
  const link = (identity) => linkNxIrProgram(prepared.get(identity), { resolve: (name) => prepared.get(name) });
  const expand = (value) => {
    if (Array.isArray(value)) {
      return value.map(expand);
    }
    if (typeof value !== 'object') {
      return value;
    }
    const { $type, ...props } = value;
    const home = [...prepared.keys()].find((name) =>
      modules.some(({ identity, source }) => identity === name && source.includes(`component <${$type} `))
    );
    if ($type in defs || !home) {
      return Object.fromEntries(Object.entries(value).map(([name, item]) => [name, expand(item)]));
    }
    const outermost = expand(evaluateComponent(link(home), $type, props, {}).rendered);
    return { ...outermost, ...Object.fromEntries(handedOn.filter((name) => props[name]).map((name) => [name, props[name]])) };
  };
  return expand(evaluateFunction(link(entry), 'root'));
}

/** An NX value in the form the schema gives it, without the properties that have their default value. */
function json(value, schema, defs) {
  if (schema.$ref) {
    return json(value, defs[schema.$ref.replace('#/$defs/', '')], defs);
  }
  if (Array.isArray(value)) {
    return value.map((item) => json(item, schema.items, defs));
  }
  if (typeof value === 'number') {
    return size(value);
  }
  if (typeof value !== 'object') {
    return value;
  }
  if (value.$type === 'Paint.color') {
    return hex(value.color);
  }
  if (value.$type.startsWith('Color.')) {
    return hex(value);
  }
  const type = typeName(value);
  const shape = objectSchema(schema, type, defs);
  const properties = Object.entries(value)
    .filter(([name]) => name !== '$type')
    .map(([name, item]) => [name, json(item, shape.properties[name], defs), shape.properties[name].default])
    .filter(([, item, fallback]) => JSON.stringify(item) !== JSON.stringify(fallback))
    .map(([name, item]) => [name, item]);
  return { ...(shape.properties.type ? { type } : {}), ...Object.fromEntries(properties) };
}

/** The schema of the object with this type, among the choices `schema` gives. */
function objectSchema(schema, type, defs) {
  const target = schema.$ref ? defs[schema.$ref.replace('#/$defs/', '')] : schema;
  if (!target.oneOf) {
    return target.properties?.type?.const === type || !target.properties?.type ? target : undefined;
  }
  return target.oneOf.map((choice) => objectSchema(choice, type, defs)).find((found) => found?.properties?.type);
}

function hex({ $type, r, g, b, alpha }) {
  if ($type !== 'Color.srgb') {
    throw new Error(`Colors are sRGB, so ${$type} can't be used`);
  }
  const channels = [r, g, b, ...(alpha < 1 ? [alpha] : [])];
  return `#${channels.map((value) => Math.round(value * 255).toString(16).padStart(2, '0')).join('')}`;
}
