import { arcPath } from './arc.ts';
import { Scene } from './scene.ts';
import type { Drawing } from './types.ts';

const ns = 'http://www.w3.org/2000/svg';

/** Draws a PortableUI drawing as SVG inside `host`, and animates each update. For the examples on this site. */
export class DrawingView {
  readonly svg: SVGSVGElement;
  /** 1 is real time; 0.2 is five times slower. */
  speed = 1;
  onFrame: ((scene: Scene) => void) | undefined;
  #scene: Scene;
  #title = document.createElementNS(ns, 'title');
  #nodes: SVGElement[] = [];
  #clock = 0;
  #last: number | undefined;
  #running = false;
  #reduced = matchMedia('(prefers-reduced-motion: reduce)');

  constructor(host: HTMLElement, drawing: Drawing) {
    this.svg = document.createElementNS(ns, 'svg');
    this.svg.append(this.#title);
    this.svg.setAttribute('role', 'img');
    this.#scene = new Scene(drawing);
    host.replaceChildren(this.svg);
    this.#draw();
  }

  update(drawing: Drawing): void {
    this.#scene.reducedMotion = this.#reduced.matches;
    this.#scene.update(drawing);
    if (!this.#running) {
      this.#running = true;
      this.#last = undefined;
      requestAnimationFrame(this.#frame);
    }
  }

  #frame = (time: number): void => {
    this.#clock += this.#last === undefined ? 0 : (time - this.#last) * this.speed;
    this.#last = time;
    this.#running = this.#scene.tick(this.#clock);
    this.#draw();
    if (this.#running) {
      requestAnimationFrame(this.#frame);
    }
  };

  #draw(): void {
    const { viewWidth, viewHeight, accessibility } = this.#scene.drawing;
    this.svg.setAttribute('viewBox', `0 0 ${viewWidth} ${viewHeight}`);
    this.#title.textContent = [accessibility?.label, accessibility?.description].filter(Boolean).join(': ');
    const items = this.#scene.items;
    items.forEach(({ element, number, color }, i) => {
      const tag = element.type === 'Arc' ? 'path' : 'text';
      let node = this.#nodes[i];
      if (node?.tagName !== tag) {
        const fresh = document.createElementNS(ns, tag);
        node ? node.replaceWith(fresh) : this.svg.append(fresh);
        node = this.#nodes[i] = fresh;
      }
      const set = (attributes: Record<string, string | number>) => {
        for (const [name, value] of Object.entries(attributes)) {
          node.setAttribute(name, String(value));
        }
      };
      set({ fill: color('fill') ?? 'none', stroke: color('stroke') ?? 'none' });
      if (element.type === 'Arc') {
        set({
          d: arcPath(number('cx'), number('cy'), Math.max(0, number('radius')), number('startAngle'), number('sweepAngle')),
          'stroke-width': Math.max(0, number('strokeWidth')),
          'stroke-linecap': element.stroke?.cap ?? 'butt'
        });
      } else {
        set({
          x: number('x'),
          y: number('y'),
          'font-size': number('size'),
          'font-weight': element.weight ?? 400,
          'text-anchor': element.anchor ?? 'start'
        });
        node.textContent = element.text;
      }
    });
    for (const extra of this.#nodes.splice(items.length)) {
      extra.remove();
    }
    this.onFrame?.(this.#scene);
  }
}
