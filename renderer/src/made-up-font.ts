import type { Measure } from './layout.ts';

/** Measures text in the made-up font that layout/tests/README.md describes. */
export const measure: Measure = (text, width) => {
  const { fontSize = 16 } = text;
  const lineHeight = fontSize * (text.type === 'Text' ? (text.lineHeight ?? 1.5) : 1.5);
  const words = text.text.split(' ').map((word) => (word.length * fontSize) / 2);
  const lines = [0];
  for (const word of words) {
    const used = lines.at(-1)! && lines.at(-1)! + fontSize / 2;
    if (text.type === 'Text' && used > 0 && used + word > width) {
      lines.push(word);
    } else {
      lines[lines.length - 1] = used + word;
    }
  }
  return {
    width: Math.max(...lines),
    height: lines.length * lineHeight,
    longestWord: Math.max(...words),
    baseline: lineHeight / 2 + fontSize * 0.3
  };
};
