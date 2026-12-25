import { linkNxIrProgram, prepareNxIrModule } from '@nx-lang/ir-runtime';
import { startSession, type NxSession } from '@nx-lang/ir-runtime/session';
import { HostMirror, type MValue } from '@nx-lang/value-stream';
import { elementHtml } from '@portableui/renderer/html.ts';
import { contents } from '@portableui/renderer/layout.ts';
import { Track } from '@portableui/renderer/motion.ts';
import type { Element as UIElement, Pressable, TextEditor, Timing } from '@portableui/renderer/types.ts';
import { toElement } from './values.ts';

interface Interaction {
  hovered: boolean;
  pressed: boolean;
  focused: boolean;
}
const idle: Interaction = { hovered: false, pressed: false, focused: false };

export interface HostOptions {
  /** The component to show. It is in the entry module. */
  root: string;
  arguments?: Record<string, never>;
}

/**
 * Runs an NX component in a browser: a trial of what an engine has to do for PortableUI Components. The NX session keeps
 * the state, this draws its elements, and the two pieces of behavior are the browser's own `button` and `input`.
 */
export class ComponentHost {
  /** The elements being shown. */
  shown!: UIElement;
  readonly #container: HTMLElement;
  readonly #session: NxSession;
  readonly #mirror = new HostMirror();
  readonly #interactions = new WeakMap<Element, Interaction>();
  /** Where each element that moves with a transition is drawn, relative to its own place. */
  readonly #tracks = new Map<HTMLElement, Track>();
  readonly #reduced = matchMedia('(prefers-reduced-motion: reduce)');
  #under: HTMLElement | undefined;
  #running = false;

  constructor(container: HTMLElement, modules: Record<string, Uint8Array>, entry: string, options: HostOptions) {
    const prepared = new Map(Object.entries(modules).map(([name, bytes]) => [name, prepareNxIrModule(bytes)]));
    const program = linkNxIrProgram(prepared.get(entry)!, { resolve: (name) => prepared.get(name) });
    this.#container = container;
    this.#session = startSession(program, options);
    this.#mirror.apply(this.#session.firstBatch);
    this.#listen();
    this.#draw();
  }

  // Drawing

  #draw(): void {
    this.shown = toElement(this.#mirror) as UIElement;
    const places = this.#places();
    const next = document.createElement('template');
    next.innerHTML = elementHtml(this.shown, 'e');
    patchChildren(this.#container, next.content);
    this.#move(places);
    for (const editor of this.#container.querySelectorAll<HTMLInputElement>('input,textarea')) {
      const { value } = this.#elementOf(editor) as TextEditor;
      // Setting the same text again would move the caret.
      if (editor.value !== value) {
        editor.value = value;
      }
    }
  }

  /** Where the elements that move are, relative to their parents, so that one doesn't move because its parent does. */
  #places(): Map<HTMLElement, [number, number]> {
    const moving = this.#container.querySelectorAll<HTMLElement>('[data-moves]');
    return new Map([...moving].map((node) => [node, [node.offsetLeft, node.offsetTop]]));
  }

  #move(before: Map<HTMLElement, [number, number]>): void {
    for (const [node, [x, y]] of this.#places()) {
      const [oldX, oldY] = before.get(node) ?? [x, y];
      const { movement = { type: 'spring' } } = this.#elementOf(node).transition ?? {};
      const track = this.#tracks.get(node);
      if (oldX === x && oldY === y) {
        continue;
      }
      const moving = track ?? new Track([oldX, oldY]);
      const timing: Timing = this.#reduced.matches ? { type: 'none' } : movement;
      moving.aim([x, y], timing);
      this.#tracks.set(node, moving);
    }
    for (const node of this.#tracks.keys()) {
      if (!node.isConnected) {
        this.#tracks.delete(node);
      }
    }
    this.#frame(performance.now());
  }

  #frame = (now: number): void => {
    for (const [node, track] of this.#tracks) {
      track.tick(now);
      const [x, y] = track.shown.map((shown, i) => shown - track.target[i]);
      node.style.translate = track.active ? `${x}px ${y}px` : '';
      if (!track.active) {
        this.#tracks.delete(node);
      }
    }
    if (this.#tracks.size > 0 && !this.#running) {
      this.#running = true;
      requestAnimationFrame((time) => {
        this.#running = false;
        this.#frame(time);
      });
    }
  };

  /** The element that a node of the page shows. Its path is in the attribute. */
  #elementOf(node: HTMLElement): UIElement {
    const [, ...path] = (node.dataset.node ?? node.dataset.moves)!.split('-').map(Number);
    return path.reduce((e, i) => contents(e as never)[i] as UIElement, this.shown);
  }

  // Events

  /** Tells the program that something happened, and shows what it changed at once. */
  #send(token: number | undefined, action: Record<string, unknown> & { $type: string }): void {
    if (token === undefined) {
      return;
    }
    this.#session.dispatchActions([{ token, action: action as never }]);
    const batch = this.#session.flush();
    if (batch) {
      this.#mirror.apply(batch);
      this.#draw();
    }
  }

  #interact(node: HTMLElement, change: Partial<Interaction>): void {
    const before = this.#interactions.get(node) ?? idle;
    const after = { ...before, ...change };
    if (node.isConnected && Object.keys(idle).some((name) => before[name as never] !== after[name as never])) {
      this.#interactions.set(node, after);
      const { onInteractionChanged } = this.#elementOf(node) as Pressable;
      this.#send(onInteractionChanged, {
        $type: 'Pressable.InteractionChanged',
        interaction: { $type: 'Interaction', ...after }
      });
    }
  }

  #hover(node: HTMLElement | undefined): void {
    if (node !== this.#under) {
      const left = this.#under;
      this.#under = node;
      if (left) {
        this.#interact(left, { hovered: false });
      }
      if (node) {
        this.#interact(node, { hovered: true });
      }
    }
  }

  #listen(): void {
    const on = <K extends keyof HTMLElementEventMap>(type: K, handle: (event: HTMLElementEventMap[K]) => void) =>
      this.#container.addEventListener(type, handle);
    const pressable = (target: EventTarget | null) =>
      (target as Element | null)?.closest?.<HTMLElement>('button[data-node]:enabled') ?? undefined;
    const editor = (target: EventTarget | null) =>
      (target as Element).matches('input,textarea') ? (target as HTMLInputElement) : undefined;

    on('pointerover', (event) => event.pointerType === 'mouse' && this.#hover(pressable(event.target)));
    on('pointerleave', () => this.#hover(undefined));

    // Sliding off lets go of it, and sliding back on presses it again, as with a browser's own button.
    let held: HTMLElement | undefined;
    on('pointerdown', (event) => {
      held = event.button === 0 ? pressable(event.target) : undefined;
      if (held) {
        this.#interact(held, { pressed: true });
      }
    });
    document.addEventListener('pointermove', (event) => {
      if (held) {
        this.#interact(held, { pressed: held.contains(document.elementFromPoint(event.clientX, event.clientY)) });
      }
    });
    for (const type of ['pointerup', 'pointercancel'] as const) {
      document.addEventListener(type, () => {
        if (held) {
          this.#interact(held, { pressed: false });
        }
        held = undefined;
      });
    }

    // The browser turns a tap, Space, Enter and a screen reader's press into a click.
    on('click', (event) => {
      const node = pressable(event.target);
      if (node) {
        this.#send((this.#elementOf(node) as Pressable).onTapped, { $type: 'Pressable.Tapped' });
      }
    });
    on('keydown', (event) => {
      const node = pressable(event.target);
      if (node && (event.key === ' ' || event.key === 'Enter')) {
        this.#interact(node, { pressed: true, focused: true });
      }
      const input = editor(event.target);
      if (input?.matches('input') && event.key === 'Enter' && !event.isComposing) {
        this.#send((this.#elementOf(input) as TextEditor).onSubmitted, {
          $type: 'TextEditor.Submitted', value: input.value
        });
      }
    });
    on('keyup', (event) => {
      const node = pressable(event.target);
      if (node) {
        this.#interact(node, { pressed: false });
      }
    });

    on('focusin', (event) => this.#focus(event.target as HTMLElement, true));
    on('focusout', (event) => this.#focus(event.target as HTMLElement, false));
    on('input', (event) => {
      const input = editor(event.target);
      if (input) {
        this.#send((this.#elementOf(input) as TextEditor).onValueChanged, {
          $type: 'TextEditor.ValueChanged', value: input.value
        });
      }
    });
  }

  #focus(node: HTMLElement, focused: boolean): void {
    if (node.matches('button[data-node]')) {
      this.#interact(node, focused ? { focused: node.matches(':focus-visible') } : { focused, pressed: false });
    } else if (node.matches('input,textarea')) {
      this.#send((this.#elementOf(node) as TextEditor).onFocusChanged, { $type: 'TextEditor.FocusChanged', focused });
    }
  }
}

/**
 * Makes the children of `node` like those of `next`, keeping every node that can stay, so that the focus, the caret and
 * running fades survive. It matches them by position only: an element's `key` isn't used yet.
 */
function patchChildren(node: Node, next: Node): void {
  const old = [...node.childNodes];
  const wanted = [...next.childNodes];
  wanted.forEach((child, i) => {
    if (old[i]?.nodeName !== child.nodeName) {
      old[i] ? node.replaceChild(child, old[i]) : node.appendChild(child);
    } else if (child instanceof Element) {
      patchAttributes(old[i] as Element, child);
      if (child.nodeName !== 'TEXTAREA') {
        patchChildren(old[i], child);
      }
    } else if (old[i].nodeValue !== child.nodeValue) {
      old[i].nodeValue = child.nodeValue;
    }
  });
  old.slice(wanted.length).forEach((child) => node.removeChild(child));
}

function patchAttributes(node: Element, next: Element): void {
  for (const { name } of [...node.attributes]) {
    if (!next.hasAttribute(name)) {
      node.removeAttribute(name);
    }
  }
  for (const { name, value } of next.attributes) {
    if (node.getAttribute(name) !== value) {
      node.setAttribute(name, value);
    }
  }
}
