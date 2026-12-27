import type { FocusGroup } from '@portableui/renderer/types.ts';

const items = (group: Element) => [...group.querySelectorAll<HTMLElement>('button:enabled')];

/** The one that the Tab key goes to: what has the focus, or what is checked, or the first. */
function stopOf(group: Element): HTMLElement | undefined {
  const all = items(group);
  return (
    all.find((item) => item === document.activeElement) ??
    all.find((item) => item.matches('[aria-checked=true],[aria-selected=true]')) ??
    all[0]
  );
}

/** Makes each group on the page one stop for the Tab key. Call this after the page has changed, or the focus has moved. */
export function updateGroups(page: Element): void {
  for (const group of page.querySelectorAll('[data-group]')) {
    const stop = stopOf(group);
    items(group).forEach((item) => (item.tabIndex = item === stop ? 0 : -1));
  }
}

/** What takes the focus first inside `node`. */
export const firstStop = (node: Element): HTMLElement | undefined =>
  [...node.querySelectorAll<HTMLElement>('button,input,textarea,[tabindex="0"]')].find(
    (item) => item.tabIndex === 0 && !item.matches(':disabled')
  );

let typed = '';
let typedAt = 0;

/** Moves the focus in a group for a key, if it is one that does. */
export function moveFocus(event: KeyboardEvent, group: Element, { role, loop = true, tapOnMove }: FocusGroup): void {
  const all = items(group);
  const at = all.indexOf(document.activeElement as HTMLElement);
  const step = { ArrowDown: 1, ArrowRight: 1, ArrowUp: -1, ArrowLeft: -1 }[event.key];
  let next: HTMLElement | undefined;
  // Something else in the group, such as a text input in a toolbar, has its own use for these keys.
  if (event.ctrlKey || event.metaKey || event.altKey || (event.target as Element).matches('input,textarea,[data-drag]')) {
    return;
  }
  if (step) {
    next = loop ? all[(at + step + all.length) % all.length] : all[Math.min(all.length - 1, Math.max(0, at + step))];
  } else if (event.key === 'Home' || event.key === 'End') {
    next = all.at(event.key === 'Home' ? 0 : -1);
  } else if (role === 'listBox' && event.key.length === 1 && event.key !== ' ') {
    // The same letter again goes on to the next one. Typed quickly, letters make a word.
    typed = event.timeStamp - typedAt < 800 && typed !== event.key ? typed + event.key : event.key;
    typedAt = event.timeStamp;
    const from = typed.length === 1 ? at + 1 : Math.max(0, at);
    next = [...all.slice(from), ...all.slice(0, from)].find((item) =>
      item.ariaLabel!.toLowerCase().startsWith(typed.toLowerCase())
    );
  } else {
    return;
  }
  event.preventDefault();
  if (next && next !== document.activeElement) {
    next.focus();
    if (tapOnMove) {
      next.click();
    }
  }
}
