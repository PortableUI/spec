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

const typeName = ({ $type }) => $type.split('.').at(-1);

/** The element at the end of a file. If it is a component written in NX, this is what the component draws. */
function evaluate(modules, entry, defs) {
  const artifact = host.buildWorkspaceArtifact({ modules, entry });
  const prepared = new Map(
    artifact.generateNxIr({ modules: [] }).map(({ bytes, metadata }) => [metadata.identity, prepareNxIrModule(bytes)])
  );
  artifact.dispose();
  const link = (identity) => linkNxIrProgram(prepared.get(identity), { resolve: (name) => prepared.get(name) });
  const { $type, ...props } = evaluateFunction(link(entry), 'root');
  if ($type in defs) {
    return { $type, ...props };
  }
  const home = [...prepared.keys()].find((name) =>
    modules.some(({ identity, source }) => identity === name && source.includes(`component <${$type} `))
  );
  return evaluateComponent(link(home), $type, props, {}).rendered;
}

/** An NX value in the form the schema gives it, without the properties that have their default value. */
function json(value, schema, defs) {
  if (schema.$ref) {
    return json(value, defs[schema.$ref.replace('#/$defs/', '')], defs);
  }
  if (Array.isArray(value)) {
    return value.map((item) => json(item, schema.items, defs));
  }
  if (typeof value !== 'object') {
    return value;
  }
  if (value.$type === 'Paint.color') {
    return hex(value.color);
  }
  if (value.$type === 'Color.srgb') {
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

function hex({ r, g, b, alpha }) {
  const channels = [r, g, b, ...(alpha < 1 ? [alpha] : [])];
  return `#${channels.map((value) => Math.round(value * 255).toString(16).padStart(2, '0')).join('')}`;
}
