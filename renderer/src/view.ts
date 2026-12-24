import { Scene } from './scene.ts';
import { canvasSvg } from './svg.ts';
import type { Canvas } from './types.ts';

let views = 0;

/** Shows a canvas inside `host`, and animates each update. For the examples on this site. */
export class CanvasView {
  /** 1 is real time; 0.2 is five times slower. */
  speed = 1;
  onFrame: ((shown: Canvas) => void) | undefined;
  readonly #host: HTMLElement;
  readonly #prefix = `view${views++}`;
  readonly #scene: Scene;
  #clock = 0;
  #last: number | undefined;
  #running = false;
  #reduced = matchMedia('(prefers-reduced-motion: reduce)');

  constructor(host: HTMLElement, canvas: Canvas) {
    this.#host = host;
    this.#scene = new Scene(canvas);
    this.#draw();
  }

  update(canvas: Canvas): void {
    this.#scene.reducedMotion = this.#reduced.matches;
    this.#scene.update(canvas);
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
    this.#host.innerHTML = canvasSvg(this.#scene.shown, this.#prefix);
    this.onFrame?.(this.#scene.shown);
  }
}
