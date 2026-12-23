const escape = (text: string) => text.replace(/[&<>]/g, (c) => `&#${c.charCodeAt(0)};`);

/** Text as HTML, with `code` between backticks. */
export const withCode = (text: string): string => escape(text).replace(/`([^`]+)`/g, '<code>$1</code>');

/** JSON the way the example files are written: on one line where it fits, and otherwise one item a line. */
export function formatJson(value: unknown, width = 76, indent = 0): string {
  if (typeof value !== 'object' || value === null) {
    return JSON.stringify(value);
  }
  const list = Array.isArray(value);
  const [open, close] = list ? ['[', ']'] : ['{', '}'];
  const items = (inner: (value: unknown) => string) =>
    list ? value.map(inner) : Object.entries(value).map(([name, item]) => `"${name}": ${inner(item)}`);
  const line = items((item) => formatJson(item, Infinity)).join(', ');
  const short = list ? `[${line}]` : `{ ${line} }`;
  if (indent + short.length <= width) {
    return short;
  }
  const pad = ' '.repeat(indent + 2);
  return `${open}\n${items((item) => formatJson(item, width, indent + 2)).map((item) => pad + item).join(',\n')}\n${' '.repeat(indent)}${close}`;
}
