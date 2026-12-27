import type { Measure } from './layout.ts';

/** Measures text in the made-up font that layout/tests/README.md describes. */
export const measure: Measure = (text, width) => {
  const { fontSize = 16 } = text;
  const letter = fontSize / 2;
  const wraps = text.type === 'Text';
  const lineHeight = fontSize * (wraps ? (text.lineHeight ?? 1.5) : 1.5);
  /** How many letters each line has. */
  const lines: number[] = [];
  // Sums are rounded, so a line may be a hair too long.
  const space = width + 1e-6;
  const fits = (letters: number) => !wraps || letters * letter <= space;
  const paragraphs = wraps ? text.text.split('\n') : [text.text.replaceAll('\n', ' ')];
  for (const paragraph of paragraphs) {
    let used = 0;
    paragraph.split(' ').forEach((word, i) => {
      used += i > 0 ? 1 : 0;
      // Only a word starts a line. The spaces before it stay on the last one, whether they fit or not.
      if (word === '' || (used > 0 && fits(used + word.length))) {
        used += word.length;
        return;
      }
      if (used > 0) {
        lines.push(used);
      }
      // A word that is too long for a whole line is broken inside, but no line is empty.
      for (used = word.length; used > 1 && !fits(used); ) {
        const most = Math.max(1, Math.floor(space / letter));
        lines.push(most);
        used -= most;
      }
    });
    lines.push(used);
  }
  const words = paragraphs.flatMap((paragraph) => paragraph.split(' '));
  return {
    width: Math.max(...lines) * letter,
    height: Math.min(lines.length, (wraps && text.maxLines) || Infinity) * lineHeight,
    longestWord: Math.max(...words.map(({ length }) => length)) * letter,
    baseline: lineHeight / 2 + fontSize * 0.3
  };
};
