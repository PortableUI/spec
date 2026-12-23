/** The part of PortableUI Graphics that the live examples draw. The schema in graphics/ is the full definition. */

export type Paint = { type: 'none' } | { type: 'color'; color: string };

export interface Stroke {
  paint: Paint;
  width?: number;
  cap?: 'butt' | 'round' | 'square';
}

export type Timing =
  | { type: 'none' }
  | { type: 'spring'; duration?: number; bounce?: number }
  | { type: 'tween'; duration?: number; easing?: { x1: number; y1: number; x2: number; y2: number } };

export interface Transition {
  movement?: Timing;
  appearance?: Timing;
}

export interface Arc {
  type: 'Arc';
  key?: string;
  cx: number;
  cy: number;
  radius: number;
  startAngle?: number;
  sweepAngle: number;
  fill?: Paint;
  stroke?: Stroke;
  transition?: Transition;
}

export interface TextLine {
  type: 'TextLine';
  key?: string;
  x: number;
  y: number;
  size?: number;
  weight?: number;
  anchor?: 'start' | 'middle' | 'end';
  fill?: Paint;
  text: string;
  transition?: Transition;
}

export type Element = Arc | TextLine;

export interface Drawing {
  type: 'Drawing';
  viewWidth: number;
  viewHeight: number;
  accessibility?: { label?: string; description?: string; hidden?: boolean };
  children: Element[];
}
