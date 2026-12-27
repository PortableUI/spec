const files = import.meta.glob<string>('../../{foundation,graphics,layout,behavior}/{nx,examples}/*.nx', {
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

/** Whether a type is only there for others to extend. */
export const isAbstract = (name: string): boolean => declaration(name).includes('export abstract ');

/** Every element type, in the order of the definition. */
const elements = [...declarations].filter(([, text]) => / component </.test(text)).map(([name]) => name);

/** The element types that extend another directly, or the ones that extend nothing. */
export const extending = (name?: string): string[] => elements.filter((element) => bases(element)[0] === name);

/** The part of an NX example between the imports and the end. */
export function exampleSource(name: string): string {
  const source = Object.entries(files).find(([path]) => path.endsWith(`/examples/${name}.nx`))?.[1];
  if (!source) {
    throw new Error(`There is no example named ${name}`);
  }
  return source.replace(/^(?:import .*\n)*\n/, '').trimEnd();
}

/** The NX of an example. For a plain canvas, this is only what is inside it. */
export function exampleChildren(name: string): string {
  const source = exampleSource(name);
  const children = /^<Canvas\n.*?^>\n(.*)\n<\/Canvas>$/ms.exec(source)?.[1];
  return children ? children.replace(/^  /gm, '') : source;
}
