import type { Popup } from '@portableui/renderer/types.ts';
import { firstStop } from './focus.ts';

interface Open {
  node: HTMLElement;
  /** What had the focus before it opened. */
  back: Element | null;
}

const isDialog = (node: Element): node is HTMLDialogElement => node.matches('dialog');
/** How near a popup comes to the edge of the window. */
const margin = 8;

/** Shows each popup on the page over everything else, places it, and moves the focus in and out. */
export class Popups {
  /** Those that are open, the last one on top. */
  #open: Open[] = [];
  readonly #container: HTMLElement;
  readonly #elementOf: (node: HTMLElement) => Popup;
  readonly #dismiss: (node: HTMLElement) => void;
  readonly #reduced = matchMedia('(prefers-reduced-motion: reduce)');
  /** Whether the last thing the user did was press a key. */
  #byKey = false;

  constructor(container: HTMLElement, elementOf: (node: HTMLElement) => Popup, dismiss: (node: HTMLElement) => void) {
    this.#container = container;
    this.#elementOf = elementOf;
    this.#dismiss = dismiss;
    this.#listen();
  }

  /** Call this after the page has changed. `active` is what had the focus before. */
  update(active: Element | null): void {
    const closed = this.#open.filter(({ node }) => !node.isConnected);
    this.#open = this.#open.filter(({ node }) => node.isConnected);
    const added = [...this.#container.querySelectorAll<HTMLElement>('[data-popup]')].filter(
      (node) => !this.#open.some((open) => open.node === node)
    );
    // They count as open before the focus moves, because moving it can change the page again.
    this.#open.push(...added.map((node) => ({ node, back: active })));
    for (const { node } of this.#open) {
      if (isDialog(node) ? !node.open : !node.matches(':popover-open')) {
        isDialog(node) ? node.showModal() : node.showPopover();
      }
    }
    this.place();
    added.forEach((node) => this.#enter(node));

    const opened = added.at(-1);
    if (opened?.isConnected) {
      (firstStop(opened) ?? opened).focus({ preventScroll: true });
    } else if (closed.length > 0 && (document.activeElement ?? document.body) === document.body) {
      // Where the focus went elsewhere by itself, it stays there.
      (closed[0].back as HTMLElement | null)?.focus({ preventScroll: true });
    }
  }

  /** Puts each popup beside its parent, on the side with room for it. */
  place(): void {
    for (const { node } of this.#open) {
      const { placement = 'below', gap = 4, matchWidth, maxHeight = Infinity } = this.#elementOf(node);
      if (placement === 'window') {
        continue;
      }
      const beside = node.parentElement!.getBoundingClientRect();
      const scrolled = [...node.querySelectorAll('[data-scroll]')].map((view) => [view, view.scrollTop] as const);
      Object.assign(node.style, { left: '0', top: '0', maxHeight: '', minWidth: matchWidth ? `${beside.width}px` : '' });
      const { offsetWidth: width, offsetHeight: wanted } = node;
      const room = { below: innerHeight - margin - beside.bottom - gap, above: beside.top - gap - margin };
      const other = placement === 'below' ? 'above' : 'below';
      const side = room[placement] >= wanted || room[placement] >= room[other] ? placement : other;
      const height = Math.min(wanted, maxHeight, Math.max(0, room[side]));
      Object.assign(node.style, {
        left: `${Math.max(margin, Math.min(beside.left, document.documentElement.clientWidth - margin - width))}px`,
        top: `${side === 'below' ? beside.bottom + gap : beside.top - gap - height}px`,
        maxHeight: `${height}px`
      });
      // Measuring it at its full height can have scrolled it.
      scrolled.forEach(([view, top]) => (view.scrollTop = top));
    }
  }

  #enter(node: HTMLElement): void {
    const { enter, transition } = this.#elementOf(node);
    if (!enter) {
      return;
    }
    const { opacity = 1, x = 0, y = 0, scale = 1 } = enter;
    const timing = transition?.appearance ?? { type: 'tween' };
    const how = { duration: timing.type === 'none' ? 0 : (timing.duration ?? 200), easing: 'cubic-bezier(0.2,0,0,1)' };
    const moved = this.#reduced.matches ? {} : { transform: `translate(${x}px,${y}px) scale(${scale})` };
    node.animate([{ opacity, ...moved }, {}], how);
    if (isDialog(node)) {
      node.animate([{ opacity: 0 }, {}], { ...how, pseudoElement: '::backdrop' });
    }
  }

  /** Asks the popups that `target` is outside of to close, from the top one down. A modal one stops it. */
  #leave(target: Node, ignoresParent = false): void {
    for (const { node } of this.#open.toReversed()) {
      if (node.contains(target) || isDialog(node) || (!ignoresParent && node.parentElement?.contains(target))) {
        return;
      }
      this.#dismiss(node);
    }
  }

  #listen(): void {
    const on = <K extends keyof DocumentEventMap>(type: K, handle: (event: DocumentEventMap[K]) => void) =>
      document.addEventListener(type, handle, { capture: true });

    on('keydown', (event) => {
      this.#byKey = true;
      const top = this.#open.at(-1);
      // The page can have opened a dialog of its own over them.
      const other = (event.target as Element).closest?.('dialog:not([data-popup])');
      if (event.key === 'Escape' && top && !event.isComposing && (!other || other.contains(top.node))) {
        // Otherwise the browser closes the dialog that a list is in, and not the list.
        event.preventDefault();
        this.#dismiss(top.node);
      }
    });

    // A modal one waits for the click, or letting go would press what was behind it.
    let behind: HTMLElement | undefined;
    const isBehind = (node: HTMLElement | undefined, { target, clientX: x, clientY: y }: MouseEvent) => {
      const box = node?.getBoundingClientRect();
      return target === node && !!box && (x < box.left || x > box.right || y < box.top || y > box.bottom);
    };
    on('pointerdown', (event) => {
      this.#byKey = false;
      const top = this.#open.at(-1)?.node;
      behind = top && isDialog(top) && isBehind(top, event) ? top : undefined;
      this.#leave(event.target as Node);
    });
    on('click', (event) => {
      if (behind && isBehind(behind, event)) {
        this.#dismiss(behind);
      }
      behind = undefined;
    });

    // Pressing the parent moves the focus there too, and the parent closes it by itself.
    on('focusin', (event) => this.#leave(event.target as Node, this.#byKey));
    // A phone's back gesture. The page can have dialogs of its own.
    on('cancel', (event) => {
      const asked = this.#open.find(({ node }) => node === event.target);
      if (asked) {
        event.preventDefault();
        this.#dismiss(asked.node);
      }
    });
    on('scroll', (event) => {
      if (!this.#open.some(({ node }) => node.contains(event.target as Node))) {
        this.place();
      }
    });
    addEventListener('resize', () => this.place());
  }
}
