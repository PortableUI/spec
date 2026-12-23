const files = import.meta.glob<string>('../../{foundation,graphics,layout}/{nx,examples}/*.nx', {
  eager: true,
  query: '?raw',
  import: 'default'
});

/** Every declaration in the definition as it is written there, comments included. */
const declarations = new Map(
  Object.entries(files)
    .filter(([path]) => path.includes('/nx/'))
    .flatMap(([, source]) => source.split(/\n\n+|(?<!\/\/\/[^\n]*)\n(?=export )/))
    .flatMap((text): [string, string][] => {
      const name = /^export (?:abstract )?(?:type|external component) <?(\w+)/m.exec(text)?.[1];
      return name ? [[name, text.trimEnd()]] : [];
    })
);

/** The NX that declares a type. */
export function declaration(name: string): string {
  const text = declarations.get(name);
  if (!text) {
    throw new Error(`Nothing in the definition declares ${name}`);
  }
  return text;
}

/** The names of the properties a component adds to what it extends. */
export const propertyNames = (name: string): string[] =>
  [...declaration(name).matchAll(/^  (?:content )?(\w+)\??:/gm)].map(([, property]) => property);

/** What a component extends, nearest first. */
export function bases(name: string): string[] {
  const base = / extends (\w+)/.exec(declaration(name))?.[1];
  return base ? [base, ...bases(base)] : [];
}

/** The part of an NX example between the imports and the end. */
export function exampleSource(name: string): string {
  const source = Object.entries(files).find(([path]) => path.endsWith(`/examples/${name}.nx`))?.[1];
  if (!source) {
    throw new Error(`There is no example named ${name}`);
  }
  return source.replace(/^(?:import .*\n)*\n/, '').trimEnd();
}

/** The NX of everything inside the drawing of an example. */
export function exampleChildren(name: string): string {
  const children = /^>\n(.*)\n<\/Drawing>$/ms.exec(exampleSource(name))?.[1];
  if (!children) {
    throw new Error(`The example ${name} isn't a drawing with children`);
  }
  return children.replace(/^  /gm, '');
}
