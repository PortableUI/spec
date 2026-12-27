import type { NxSession } from '@nx-lang/ir-runtime/session';
import type { HostMirror } from '@nx-lang/value-stream';
import { elementHtml } from '@portableui/renderer/html.ts';
import { contents, isLayout } from '@portableui/renderer/layout.ts';
import { Track } from '@portableui/renderer/motion.ts';
import type {
  DragArea, Element as UIElement, FocusGroup, Popup, PressArea, TextInput, Timing
} from '@portableui/renderer/types.ts';
import { moveFocus, updateGroups } from './focus.ts';
import { Popups } from './popups.ts';
import { start, type Modules, type ProgramOptions } from './program.ts';
import { toElement } from './values.ts';

interface Interaction {
  hovered: boolean;
  pressed: boolean;
  focused: boolean;
}
type Offset = { x: number; y: number };
const idle: Interaction = { hovered: false, pressed: false, focused: false };

export interface HostOptions extends ProgramOptions {
  /** Starts the names of its nodes, without a hyphen. Two programs on a page need different ones. */
  prefix?: string;
}

/**
 * Runs an NX component in a browser: a trial of what an engine has to do for PortableUI Components. The NX session keeps
 * the state, and this draws its elements. Pressing and typing are the browser's own `button` and `input`. The page also needs
 * `host.css`.
 */
export class ComponentHost {
  /** The elements being shown. */
  shown!: UIElement;
  readonly #container: HTMLElement;
  readonly #session: NxSession;
  readonly #mirror: HostMirror;
  readonly #prefix: string;
  readonly #interactions = new WeakMap<Element, Interaction>();
  /** Where each element that moves with a transition is drawn, relative to its own place. */
  readonly #tracks = new Map<HTMLElement, Track>();
  readonly #reduced = matchMedia('(prefers-reduced-motion: reduce)');
  #under: HTMLElement | undefined;
  #lastDrag = '';
  /** The input that an input method is composing in. */
  #composing: EventTarget | null = null;
  #running = false;
  /** The time of the last frame, in ms. */
  #time = 0;
  /** While the page is being changed, the focus events are about nodes that are going away. */
  #drawing = false;
  readonly #popups: Popups;

  constructor(container: HTMLElement, modules: Modules, entry: string, { prefix = 'e', ...options }: HostOptions) {
    this.#container = container;
    container.classList.add('nx-host');
    this.#prefix = prefix;
    ({ session: this.#session, mirror: this.#mirror } = start(modules, entry, options));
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
    next.innerHTML = elementHtml(this.shown, this.#prefix);
    const pressables = this.#container.querySelectorAll<HTMLElement>('button[data-node],[data-drag]');
    this.#drawing = true;
    patchChildren(this.#container, next.content);
    this.#drawing = false;
    // What comes back in the same node later starts anew.
    [...pressables].filter((node) => !isPressable(node)).forEach((node) => this.#interactions.delete(node));
    updateGroups(this.#container);
    this.#move(places);
    for (const editor of this.#container.querySelectorAll<HTMLInputElement>('input,textarea')) {
      this.#answer(editor);
    }
    this.#popups.update(active);
  }

  /**
   * Shows the app's text in place of what was typed, if they differ. The program answers each event before the next one, so
   * this is never about older text. While an input method is composing, it waits.
   */
  #answer(editor: HTMLInputElement): void {
    if (!editor.isConnected || editor === this.#composing) {
      return;
    }
    const { value } = this.#elementOf(editor) as TextInput;
    // Setting the same text again would move the caret.
    if (editor.value !== value) {
      editor.value = value;
    }
  }

  /** Where the elements that move are, relative to their parents, so that one doesn't move because its parent does. */
  #places(): Map<HTMLElement, [number, number]> {
    const moving = this.#container.querySelectorAll<HTMLElement>('[data-moves]');
    return new Map([...moving].map((node) => [node, [node.offsetLeft, node.offsetTop]]));
  }

  #move(before: Map<HTMLElement, [number, number]>): void {
    // While something moves, a change counts from the last frame. Changes on every frame would otherwise stop time.
    const now = this.#tracks.size > 0 ? this.#time : performance.now();
    for (const [node, [x, y]] of this.#places()) {
      const [oldX, oldY] = before.get(node) ?? [x, y];
      const { movement = { type: 'spring' }, delay } = this.#elementOf(node).transition ?? {};
      const track = this.#tracks.get(node);
      if (oldX === x && oldY === y) {
        continue;
      }
      const moving = track ?? new Track([oldX, oldY]);
      const timing: Timing = this.#reduced.matches ? { type: 'none' } : movement;
      moving.aim([x, y], timing, now, delay);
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
    this.#time = Math.max(this.#time, now);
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
    return path.reduce((e, i) => (e.type === 'Canvas' ? drawnApart(e.children) : contents(e as never))[i] as UIElement, this.shown);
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
    if (isPressable(node) && Object.keys(idle).some((name) => before[name as never] !== after[name as never])) {
      this.#interactions.set(node, after);
      const { type, onInteractionChanged } = this.#elementOf(node) as PressArea | DragArea;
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

    // Until the pointer that pressed something lets go, others are ignored, such as a second finger. The app can take away what
    // is pressed.
    const isFree = (node: HTMLElement | undefined, by: PointerEvent, event: PointerEvent) =>
      !node || !isPressable(node) || by.pointerId === event.pointerId;

    // Sliding off lets go of it, and sliding back on presses it again, as with a browser's own button.
    let held: HTMLElement | undefined;
    let press: PointerEvent;
    on('pointerdown', (event) => {
      if (isFree(held, press, event)) {
        held = event.button === 0 ? pressable(event.target) : undefined;
        press = event;
        if (held) {
          this.#interact(held, { pressed: true });
        }
      }
    });
    document.addEventListener('pointermove', (event) => {
      if (held && event.pointerId === press.pointerId) {
        this.#interact(held, { pressed: held.contains(document.elementFromPoint(event.clientX, event.clientY)) });
      }
    });
    for (const type of ['pointerup', 'pointercancel'] as const) {
      document.addEventListener(type, (event) => {
        if (held && event.pointerId === press.pointerId) {
          const node = held;
          held = undefined;
          this.#interact(node, { pressed: false });
        }
      });
    }

    // It keeps the pointer until it is let go. A finger may be about to scroll the page, so it doesn't count until it moves
    // the way the area does, or is lifted. If the page does scroll, the browser takes the pointer away.
    let dragged: HTMLElement | undefined;
    let start: PointerEvent;
    let waits = false;
    const isDragging = (event: PointerEvent) => event.pointerId === start?.pointerId && isPressable(dragged!);
    on('pointerdown', (event) => {
      if (!isFree(dragged, start, event)) {
        return;
      }
      dragged = event.button === 0 ? area(event.target) : undefined;
      if (dragged) {
        dragged.setPointerCapture(event.pointerId);
        start = event;
        waits = event.pointerType === 'touch' && (this.#elementOf(dragged) as DragArea).axis !== 'both';
        this.#interact(dragged, { pressed: true });
        if (!waits && isDragging(event)) {
          this.#drag(dragged, event, start);
        }
      }
    });
    on('pointermove', (event) => {
      if (!dragged || !isDragging(event)) {
        return;
      }
      if (waits) {
        const { along, across } = this.#moved(dragged, event, start);
        if (along < 4 || along < across) {
          return;
        }
        waits = false;
      }
      this.#drag(dragged, event, start);
    });
    on('pointerup', (event) => {
      if (dragged && isDragging(event) && !(waits && this.#moved(dragged, event, start).across > 10)) {
        this.#drag(dragged, event, start);
      }
    });
    on('lostpointercapture', (event) => {
      if (dragged && event.pointerId === start.pointerId) {
        const node = dragged;
        dragged = undefined;
        this.#interact(node, { pressed: false });
      }
    });

    // The browser turns a tap, Space, Enter and a screen reader's press into a click.
    on('click', (event) => {
      const node = pressable(event.target);
      if (node) {
        this.#send((this.#elementOf(node) as PressArea).onTapped, { $type: 'PressArea.Tapped' });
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
        this.#send((this.#elementOf(input) as TextInput).onSubmitted, {
          $type: 'TextInput.Submitted', value: input.value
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
    on('compositionstart', (event) => (this.#composing = event.target));
    on('compositionend', (event) => {
      this.#composing = null;
      this.#answer(event.target as HTMLInputElement);
    });
    on('input', (event) => {
      const input = editor(event.target);
      if (input) {
        this.#send((this.#elementOf(input) as TextInput).onValueChanged, {
          $type: 'TextInput.ValueChanged', value: input.value
        });
        this.#answer(input);
      }
    });
  }

  /** How far a finger has moved the way an area does, and the other way. */
  #moved(node: HTMLElement, event: PointerEvent, start: PointerEvent): { along: number; across: number } {
    const [x, y] = [Math.abs(event.clientX - start.clientX), Math.abs(event.clientY - start.clientY)];
    return (this.#elementOf(node) as DragArea).axis === 'vertical' ? { along: y, across: x } : { along: x, across: y };
  }

  #drag(node: HTMLElement, event: PointerEvent, start: PointerEvent): void {
    const e = this.#elementOf(node) as DragArea;
    const { axis = 'both', paddingHorizontal = 0, paddingVertical = 0 } = e;
    const part = (at: number, size: number, padding: number) =>
      size > padding * 2 ? Math.min(1, Math.max(0, (at - padding) / (size - padding * 2))) : 0;
    const moved = space(node.parentElement!, node, e).inverse()
      .transformPoint({ x: event.clientX - start.clientX, y: event.clientY - start.clientY });
    // Where the pointer is in the area's own units, counted from its middle, which is the one point that turning and scaling
    // leave in the middle of its box on the screen.
    const box = node.getBoundingClientRect();
    const [width, height] = [getComputedStyle(node).width, getComputedStyle(node).height].map(parseFloat);
    const at = space(node, node, e).inverse().transformPoint({
      x: event.clientX - (box.left + box.right) / 2, y: event.clientY - (box.top + box.bottom) / 2
    });
    this.#dragTo(
      e.onDragged,
      {
        x: part(at.x + width / 2, width, paddingHorizontal),
        y: part(at.y + height / 2, height, paddingVertical)
      },
      { x: axis === 'vertical' ? 0 : moved.x, y: axis === 'horizontal' ? 0 : moved.y },
      event.type === 'pointerdown'
    );
  }

  #dragTo(token: number | undefined, position: Offset, translation: Offset, starts: boolean): void {
    const drag = JSON.stringify([position, translation]);
    if (starts || drag !== this.#lastDrag) {
      this.#lastDrag = drag;
      this.#send(token, {
        $type: 'DragArea.Dragged', position: { $type: 'Offset', ...position }, translation: { $type: 'Offset', ...translation }
      });
    }
  }

  #step(node: HTMLElement, event: KeyboardEvent): void {
    const { range, onDragged, onStepped } = this.#elementOf(node) as DragArea;
    const steps: Record<string, [x: number, y: number]> = {
      ArrowRight: [1, 0], ArrowLeft: [-1, 0], ArrowUp: [0, -1], ArrowDown: [0, 1], PageUp: [0, -10], PageDown: [0, 10]
    };
    const step = steps[event.key];
    const toEnd = range && ['Home', 'End'].indexOf(event.key);
    if (event.ctrlKey || event.metaKey || event.altKey || (!step && !(toEnd !== undefined && toEnd >= 0))) {
      return;
    }
    event.preventDefault();
    this.#interact(node, { focused: true });
    if (step) {
      this.#send(onStepped, { $type: 'DragArea.Stepped', x: step[0], y: step[1] });
    } else {
      this.#dragTo(onDragged, { x: toEnd!, y: toEnd! }, { x: 0, y: 0 }, true);
    }
  }

  #focus(node: HTMLElement, focused: boolean): void {
    if (this.#drawing) {
      return;
    }
    updateGroups(this.#container);
    if (node.matches('button[data-node],[data-drag]')) {
      this.#interact(node, focused ? { focused: node.matches(':focus-visible') } : { focused, pressed: false });
    } else if (node.matches('input,textarea')) {
      this.#send((this.#elementOf(node) as TextInput).onFocusChanged, { $type: 'TextInput.FocusChanged', focused });
    }
  }
}

/** Whether a node still shows something to press or drag. When the page changes, a node can go, or show something else. */
const isPressable = (node: HTMLElement): boolean => node.isConnected && node.matches('button[data-node],[data-drag]');

/** What a canvas draws as pages of their own, in the order that `svg.ts` numbers them. */
const drawnApart = (children: UIElement[] = []): UIElement[] =>
  children.flatMap((e) => (e.type === 'Group' ? drawnApart(e.children) : e.type === 'Canvas' || isLayout(e) ? [e] : []));

/**
 * How coordinates are turned and scaled on the screen: those of `node` itself, which shows `e`, if `from` is `node`, and
 * those of its parent if `from` is around it.
 */
function space(from: Element, node: Element, e: UIElement): DOMMatrix {
  let space = new DOMMatrix();
  const holder: Element | null | undefined = node.parentElement?.parentElement;
  for (let outer: Element | null = from; outer && !outer.matches('[data-popup]'); outer = outer.parentElement) {
    if (outer instanceof SVGForeignObjectElement) {
      // In a canvas, the element's own transform is on a group around it, which isn't the parent.
      const isOwn = from !== node && holder === outer && (!!e.transform || (e.opacity ?? 1) !== 1);
      const parent = (isOwn ? outer.parentElement!.parentElement : outer) as unknown as SVGGraphicsElement;
      space = DOMMatrix.fromMatrix(parent.getScreenCTM()!).multiply(space);
      break;
    }
    const { transform } = getComputedStyle(outer);
    space = transform === 'none' ? space : new DOMMatrix(transform).multiply(space);
  }
  return new DOMMatrix([space.a, space.b, space.c, space.d, 0, 0]);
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
