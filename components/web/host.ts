import { linkNxIrProgram, prepareNxIrModule } from '@nx-lang/ir-runtime';
import { startSession, type NxSession } from '@nx-lang/ir-runtime/session';
import { HostMirror, type MValue } from '@nx-lang/value-stream';
import { elementHtml } from '@portableui/renderer/html.ts';
import { contents } from '@portableui/renderer/layout.ts';
import { Track } from '@portableui/renderer/motion.ts';
import type {
  DragArea, Element as UIElement, FocusGroup, Popup, Pressable, TextEditor, Timing
} from '@portableui/renderer/types.ts';
import { moveFocus, updateGroups } from './focus.ts';
import { Popups } from './popups.ts';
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
 * the state, and this draws its elements. Pressing and typing are the browser's own `button` and `input`.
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
  #lastDrag = NaN;
  #running = false;
  /** While the page is being changed, the focus events are about nodes that are going away. */
  #drawing = false;
  readonly #popups: Popups;

  constructor(container: HTMLElement, modules: Record<string, Uint8Array>, entry: string, options: HostOptions) {
    const prepared = new Map(Object.entries(modules).map(([name, bytes]) => [name, prepareNxIrModule(bytes)]));
    const program = linkNxIrProgram(prepared.get(entry)!, { resolve: (name) => prepared.get(name) });
    this.#container = container;
    this.#session = startSession(program, options);
    this.#mirror.apply(this.#session.firstBatch);
    this.#popups = new Popups(
      container,
      (node) => this.#elementOf(node) as Popup,
      (node) => this.#send((this.#elementOf(node) as Popup).onDismissRequested, { $type: 'Popup.DismissRequested' })
    );
    this.#listen();
    this.#draw();
  }

  // Drawing

  #draw(): void {
    this.shown = toElement(this.#mirror) as UIElement;
    const places = this.#places();
    const active = document.activeElement;
    const next = document.createElement('template');
    next.innerHTML = elementHtml(this.shown, 'e');
    this.#drawing = true;
    patchChildren(this.#container, next.content);
    this.#drawing = false;
    updateGroups(this.#container);
    this.#move(places);
    for (const editor of this.#container.querySelectorAll<HTMLInputElement>('input,textarea')) {
      const { value } = this.#elementOf(editor) as TextEditor;
      // Setting the same text again would move the caret.
      if (editor.value !== value) {
        editor.value = value;
      }
    }
    this.#popups.update(active);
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
      const { type, onInteractionChanged } = this.#elementOf(node) as Pressable | DragArea;
      this.#send(onInteractionChanged, {
        $type: `${type}.InteractionChanged`,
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
    const area = (target: EventTarget | null) =>
      (target as Element | null)?.closest?.<HTMLElement>('[data-drag]:not([aria-disabled])') ?? undefined;
    const editor = (target: EventTarget | null) =>
      (target as Element).matches('input,textarea') ? (target as HTMLInputElement) : undefined;

    on('pointerover', (event) => event.pointerType === 'mouse' && this.#hover(pressable(event.target) ?? area(event.target)));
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

    // It keeps the pointer until it is let go. A finger may be about to scroll the page, so it doesn't count until it moves
    // sideways, or is lifted. If the page does scroll, the browser takes the pointer away.
    let dragged: HTMLElement | undefined;
    let start: PointerEvent | undefined;
    on('pointerdown', (event) => {
      dragged = event.button === 0 ? area(event.target) : undefined;
      if (dragged) {
        dragged.setPointerCapture(event.pointerId);
        this.#interact(dragged, { pressed: true });
        start = event.pointerType === 'touch' ? event : undefined;
        if (!start) {
          this.#drag(dragged, event);
        }
      }
    });
    on('pointermove', (event) => {
      if (!dragged) {
        return;
      }
      if (start) {
        const [x, y] = [Math.abs(event.clientX - start.clientX), Math.abs(event.clientY - start.clientY)];
        if (x < 4 || x < y) {
          return;
        }
        start = undefined;
      }
      this.#drag(dragged, event);
    });
    on('pointerup', (event) => {
      if (dragged && !(start && Math.abs(event.clientY - start.clientY) > 10)) {
        this.#drag(dragged, event);
      }
    });
    on('lostpointercapture', () => {
      if (dragged) {
        this.#interact(dragged, { pressed: false });
      }
      dragged = undefined;
    });

    // The browser turns a tap, Space, Enter and a screen reader's press into a click.
    on('click', (event) => {
      const node = pressable(event.target);
      if (node) {
        this.#send((this.#elementOf(node) as Pressable).onTapped, { $type: 'Pressable.Tapped' });
      }
    });
    on('keydown', (event) => {
      if (!(event.target as Element).isConnected) {
        return; // Escape has just closed the popup it was in.
      }
      const node = pressable(event.target);
      if (node && (event.key === ' ' || event.key === 'Enter')) {
        this.#interact(node, { pressed: true, focused: true });
        if (event.repeat) {
          event.preventDefault(); // Holding Enter is one tap.
        }
      }
      if (node?.matches('[role=combobox]') && (event.key === 'ArrowDown' || event.key === 'ArrowUp')) {
        event.preventDefault();
        node.click();
        return;
      }
      const slider = area(event.target);
      if (slider) {
        this.#step(slider, event);
      }
      const target = event.target as Element;
      const group = target.closest<HTMLElement>('[data-group]') ??
        (target.matches('[data-popup]') ? target.querySelector<HTMLElement>('[data-group]') : null);
      if (group) {
        moveFocus(event, group, this.#elementOf(group) as FocusGroup);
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

  #drag(node: HTMLElement, event: PointerEvent): void {
    const { paddingHorizontal = 0, onDragged } = this.#elementOf(node) as DragArea;
    const box = node.getBoundingClientRect();
    const position = (event.clientX - box.left - paddingHorizontal) / (box.width - paddingHorizontal * 2);
    this.#dragTo(onDragged, Math.min(1, Math.max(0, position)), event.type === 'pointerdown');
  }

  #dragTo(token: number | undefined, position: number, starts: boolean): void {
    if (starts || position !== this.#lastDrag) {
      this.#lastDrag = position;
      this.#send(token, { $type: 'DragArea.Dragged', position });
    }
  }

  #step(node: HTMLElement, event: KeyboardEvent): void {
    const { onDragged, onStepped } = this.#elementOf(node) as DragArea;
    const steps: Record<string, number> = {
      ArrowRight: 1, ArrowUp: 1, ArrowLeft: -1, ArrowDown: -1, PageUp: 10, PageDown: -10, Home: -Infinity, End: Infinity
    };
    const by = steps[event.key];
    if (by === undefined || event.ctrlKey || event.metaKey || event.altKey) {
      return;
    }
    event.preventDefault();
    this.#interact(node, { focused: true });
    if (Number.isFinite(by)) {
      this.#send(onStepped, { $type: 'DragArea.Stepped', by });
    } else {
      this.#dragTo(onDragged, by > 0 ? 1 : 0, true);
    }
  }

  #focus(node: HTMLElement, focused: boolean): void {
    if (this.#drawing) {
      return;
    }
    if (node.matches('button[data-node],[data-drag]')) {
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
      if (child instanceof Element) {
        [child, ...child.querySelectorAll('[style]')].forEach((e) => styles.set(e, e.getAttribute('style')));
      }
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

/** The style each node was last given, because motion and popups add to it. */
const styles = new WeakMap<Element, string | null>();

function patchAttributes(node: Element, next: Element): void {
  for (const { name } of [...node.attributes]) {
    // A dialog that is open has `open`.
    if (!next.hasAttribute(name) && name !== 'open') {
      node.removeAttribute(name);
    }
  }
  for (const { name, value } of next.attributes) {
    if ((name === 'style' ? styles.get(node) : node.getAttribute(name)) !== value) {
      node.setAttribute(name, value);
    }
  }
  styles.set(node, next.getAttribute('style'));
}
