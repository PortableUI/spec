const files = import.meta.glob<string>('../../graphics/{nx,examples}/*.nx', {
  eager: true,
  query: '?raw',
  import: 'default'
});

/** Every declaration in graphics/nx as it is written there, comments included. */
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
    throw new Error(`Nothing in graphics/nx declares ${name}`);
  }
  return text;
}

/** The part of an NX example between the imports and the end. */
export function exampleSource(name: string): string {
  const source = files[`../../graphics/examples/${name}.nx`];
  if (!source) {
    throw new Error(`There is no example named ${name}`);
  }
  return source.replace(/^(?:import .*\n)*\n/, '').trimEnd();
}

/** The element that follows the comment `label` in an NX example. */
export function exampleElement(name: string, label: string): string {
  const lines = exampleSource(name).split('\n');
  const start = lines.findIndex((line) => line.trim() === `// ${label}`) + 1;
  if (start === 0) {
    throw new Error(`The example ${name} has no comment "${label}"`);
  }
  const indent = lines[start].search(/\S/);
  const ends = (line: string) => line.search(/\S/) === indent && /(?:\/>|<\/\w+>)$/.test(line);
  const end = lines.findIndex((line, index) => index >= start && ends(line));
  return lines.slice(start, end + 1).map((line) => line.slice(indent)).join('\n');
}
