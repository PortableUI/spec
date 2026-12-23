import { fromLab, toLab } from './color.ts';
import { Track } from './motion.ts';
import type { Drawing, Element, Timing } from './types.ts';

const none: Timing = { type: 'none' };

interface Item {
  element: Element;
  tracks: Map<string, Track>;
}

/** Which properties of an element animate, and in which group. */
function values(e: Element): [name: string, group: 'movement' | 'appearance', value: number[]][] {
  const out: [string, 'movement' | 'appearance', number[]][] = [];
  if (e.type === 'Arc') {
    out.push(['cx', 'movement', [e.cx]], ['cy', 'movement', [e.cy]], ['radius', 'movement', [e.radius]]);
    out.push(['startAngle', 'movement', [e.startAngle ?? 0]], ['sweepAngle', 'movement', [e.sweepAngle]]);
    if (e.stroke) {
      out.push(['strokeWidth', 'movement', [e.stroke.width ?? 1]]);
      if (e.stroke.paint.type === 'color') {
        out.push(['stroke', 'appearance', toLab(e.stroke.paint.color)]);
      }
    }
  } else {
    out.push(['x', 'movement', [e.x]], ['y', 'movement', [e.y]], ['size', 'movement', [e.size ?? 16]]);
  }
  if (e.fill?.type === 'color') {
    out.push(['fill', 'appearance', toLab(e.fill.color)]);
  }
  return out;
}

/** The values on screen for one drawing: it takes new drawings, and moves toward them as time passes. */
export class Scene {
  drawing: Drawing;
  reducedMotion = false;
  #items = new Map<string, Item>();

  constructor(drawing: Drawing) {
    this.drawing = drawing;
    this.update(drawing);
  }

  /** Aims every value at the new drawing. New elements appear at once. */
  update(drawing: Drawing): void {
    this.drawing = drawing;
    const next = new Map<string, Item>();
    drawing.children.forEach((element, i) => {
      const id = `${element.type}:${element.key ?? i}`;
      const old = this.#items.get(id);
      const tracks = new Map<string, Track>();
      for (const [name, group, value] of values(element)) {
        const track = old?.tracks.get(name);
        if (!track) {
          tracks.set(name, new Track(value));
          continue;
        }
        const standard: Timing = group === 'movement' ? { type: 'spring' } : { type: 'tween' };
        const timing = element.transition ? (element.transition[group] ?? standard) : none;
        track.aim(value, this.reducedMotion && group === 'movement' ? none : timing);
        tracks.set(name, track);
      }
      next.set(id, { element, tracks });
    });
    this.#items = next;
  }

  /** Moves every value to where it is at `now`, in ms. Returns whether anything is still moving. */
  tick(now: number): boolean {
    let active = false;
    for (const { tracks } of this.#items.values()) {
      for (const track of tracks.values()) {
        track.tick(now);
        active ||= track.active;
      }
    }
    return active;
  }

  /** The elements in drawing order, with a way to read what each one shows now. */
  get items(): { element: Element; number(name: string): number; color(name: string): string | undefined }[] {
    return [...this.#items.values()].map(({ element, tracks }) => ({
      element,
      number: (name) => tracks.get(name)?.shown[0] ?? 0,
      color: (name) => {
        const track = tracks.get(name);
        return track && fromLab(track.shown);
      }
    }));
  }
}
