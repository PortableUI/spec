import type { Timing } from './types.ts';

/** Distance from the target and speed after `t` ms, by the spring formula in the spec. */
export function springAt(duration: number, bounce: number, y0: number, v0: number, t: number): [number, number] {
  const w = (2 * Math.PI) / duration;
  const z = 1 - bounce;
  if (z >= 1) {
    const b = v0 + w * y0;
    const e = Math.exp(-w * t);
    return [e * (y0 + b * t), e * (b - w * (y0 + b * t))];
  }
  const wd = w * Math.sqrt(1 - z * z);
  const b = (v0 + z * w * y0) / wd;
  const e = Math.exp(-z * w * t);
  const c = Math.cos(wd * t);
  const s = Math.sin(wd * t);
  return [e * (y0 * c + b * s), e * ((b * wd - z * w * y0) * c - (y0 * wd + z * w * b) * s)];
}

/** The y of a cubic Bézier easing curve at x. */
export function easingAt(x: number, x1: number, y1: number, x2: number, y2: number): number {
  const at = (u: number, a: number, b: number) => 3 * (1 - u) ** 2 * u * a + 3 * (1 - u) * u ** 2 * b + u ** 3;
  let lo = 0;
  let hi = 1;
  for (let i = 0; i < 40; i++) {
    const mid = (lo + hi) / 2;
    if (at(mid, x1, x2) < x) {
      lo = mid;
    } else {
      hi = mid;
    }
  }
  return at((lo + hi) / 2, y1, y2);
}

/** One animated value, held as a list of numbers that move separately. */
export class Track {
  shown: number[];
  target: number[];
  #speed: number[];
  #from: number[] = [];
  #fromSpeed: number[] = [];
  /** When it starts to move. Undefined until the next tick says what time it is. */
  #start: number | undefined;
  /** How long it still has to wait after the next tick, if that one sets the start. */
  #delay = 0;
  #waiting = false;
  #timing: Timing | undefined;

  constructor(value: number[]) {
    this.shown = value;
    this.target = value;
    this.#speed = value.map(() => 0);
  }

  get active(): boolean {
    return this.#timing !== undefined;
  }

  /**
   * Aims at a new target from the value on screen. The same target again changes nothing. `now` is the time of this
   * change, in ms. Without it, the next tick is time zero, which is only right for something at rest: a program can send
   * a new target on every frame, and time would then never pass. Only a value at rest waits for `delay`.
   * Without one, there is no transition, and a wait is over.
   */
  aim(target: number[], timing: Timing, now?: number, delay?: number): void {
    if (target.every((v, i) => v === this.target[i])) {
      return;
    }
    this.target = target;
    this.#from = this.shown.map((v, i) => v - target[i]);
    this.#fromSpeed = this.#speed;
    // A new target during the wait doesn't make it longer.
    if (!this.#waiting || delay === undefined) {
      this.#waiting = !this.active && !!delay;
      this.#delay = this.#waiting ? delay! : 0;
      this.#start = now === undefined ? undefined : now + this.#delay;
    }
    this.#timing = timing;
  }

  /** Moves to where the value is at `now`, in ms. */
  tick(now: number): void {
    const timing = this.#timing;
    if (!timing) {
      return;
    }
    this.#start ??= now + this.#delay;
    if (this.#waiting && now < this.#start) {
      return;
    }
    this.#waiting = false;
    const t = Math.max(0, now - this.#start);
    // With a duration of 0, a spring or a tween changes at once.
    let done = timing.type === 'none' || timing.duration === 0;
    if (!done && timing.type === 'spring') {
      const duration = timing.duration ?? 400;
      const next = this.#from.map((y0, i) => springAt(duration, timing.bounce ?? 0, y0, this.#fromSpeed[i], t));
      this.shown = next.map(([y], i) => this.target[i] + y);
      this.#speed = next.map(([, v]) => v);
      done = next.every(([y, v]) => Math.abs(y) < 0.001 && Math.abs(v) * duration < 0.001);
    } else if (!done && timing.type === 'tween') {
      const duration = timing.duration ?? 200;
      const e = timing.easing ?? { x1: 0.2, y1: 0, x2: 0, y2: 1 };
      const p = easingAt(Math.min(1, t / duration), e.x1, e.y1, e.x2, e.y2);
      this.shown = this.#from.map((y0, i) => this.target[i] + y0 * (1 - p));
      this.#speed = this.#speed.map(() => 0);
      done = t >= duration;
    }
    if (done) {
      this.shown = this.target;
      this.#speed = this.#speed.map(() => 0);
      this.#timing = undefined;
    }
  }
}
