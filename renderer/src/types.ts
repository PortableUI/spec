/** PortableUI as TypeScript sees it. The NX files are the definition. */

export type Color = string;

export interface GradientStop {
  offset: number;
  color: Color;
}

interface Gradient {
  stops: GradientStop[];
  units?: 'box' | 'local';
}

export type LinearGradient = Gradient & { type: 'linearGradient'; x1?: number; y1?: number; x2?: number; y2?: number };
export type RadialGradient = Gradient & { type: 'radialGradient'; cx?: number; cy?: number; r?: number };
export type ConicGradient = Gradient & { type: 'conicGradient'; cx?: number; cy?: number; startAngle?: number };
export type Paint = Color | LinearGradient | RadialGradient | ConicGradient;

export interface Shadow {
  color: Color;
  x?: number;
  y?: number;
  blur?: number;
}

export type Timing =
  | { type: 'none' }
  | { type: 'spring'; duration?: number; bounce?: number }
  | { type: 'tween'; duration?: number; easing?: { x1: number; y1: number; x2: number; y2: number } };

export interface Transition {
  movement?: Timing;
  appearance?: Timing;
}

export type Transform =
  | { type: 'translate'; x?: number; y?: number }
  | { type: 'scale'; x?: number; y?: number; cx?: number; cy?: number }
  | { type: 'rotate'; degrees: number; cx?: number; cy?: number }
  | { type: 'matrix'; a: number; b: number; c: number; d: number; e: number; f: number };

/** What a Row, Column, Box or ZStack reads from its children. */
interface LayoutChild {
  grow?: number;
  alignSelf?: Alignment;
  justifySelf?: Alignment;
}

interface Base extends LayoutChild {
  key?: string;
  opacity?: number;
  transform?: Transform[];
  clip?: FilledShape;
  transition?: Transition;
}

interface Stroked extends Base {
  stroke?: Paint;
  strokeWidth?: number;
  strokeLineCap?: 'butt' | 'round' | 'square';
  strokeLineJoin?: 'miter' | 'round' | 'bevel';
  strokeMiterLimit?: number;
  strokeDashArray?: number[];
  strokeDashOffset?: number;
  shadows?: Shadow[];
}

interface Filled extends Stroked {
  fill?: Paint;
}

export interface Point {
  x: number;
  y: number;
}

export interface CornerRadii {
  topLeft?: number;
  topRight?: number;
  bottomRight?: number;
  bottomLeft?: number;
}

export type Rectangle = Filled & {
  type: 'Rectangle';
  x?: number;
  y?: number;
  width?: number;
  height?: number;
  cornerRadius?: number;
  cornerRadii?: CornerRadii;
};
export type Circle = Filled & { type: 'Circle'; cx?: number; cy?: number; r: number };
export type Ellipse = Filled & { type: 'Ellipse'; cx?: number; cy?: number; rx: number; ry: number };
export type Line = Stroked & { type: 'Line'; x1: number; y1: number; x2: number; y2: number };
export type Polyline = Filled & { type: 'Polyline'; points: Point[]; fillRule?: 'nonzero' | 'evenodd' };
export type Polygon = Filled & { type: 'Polygon'; points: Point[]; fillRule?: 'nonzero' | 'evenodd' };
export type Path = Filled & { type: 'Path'; data: string; fillRule?: 'nonzero' | 'evenodd' };
export type Arc = Stroked & {
  type: 'Arc';
  cx?: number;
  cy?: number;
  r: number;
  startAngle?: number;
  sweepAngle: number;
};
export type Sector = Filled & {
  type: 'Sector';
  cx?: number;
  cy?: number;
  outerRadius: number;
  innerRadius?: number;
  startAngle?: number;
  sweepAngle: number;
};
export type FilledShape = Rectangle | Circle | Ellipse | Polyline | Polygon | Path | Sector;
export type Shape = FilledShape | Line | Arc;

export type TextLine = Base & {
  type: 'TextLine';
  x?: number;
  y?: number;
  textAnchor?: 'start' | 'middle' | 'end';
  verticalAnchor?: 'baseline' | 'middle';
  fontSize?: number;
  fontWeight?: number;
  fontFamily?: string;
  fontStyle?: 'normal' | 'italic';
  letterSpacing?: number;
  fill?: Paint;
  shadows?: Shadow[];
  text: string;
};
export type Fit = 'contain' | 'cover' | 'fill';
export type Image = Base & {
  type: 'Image';
  x?: number;
  y?: number;
  width?: number;
  height?: number;
  source: string;
  fit?: Fit;
};
export type Group = Base & { type: 'Group'; children?: Element[] };
export type Element = Shape | TextLine | Image | Group | LayoutElement;

export interface ViewBox {
  x?: number;
  y?: number;
  width: number;
  height: number;
}

export interface Drawing extends LayoutChild {
  type: 'Drawing';
  width?: number;
  height?: number;
  viewBox?: ViewBox;
  fit?: Fit;
  clipToBounds?: boolean;
  accessibility?: { label?: string; description?: string; hidden?: boolean };
  children?: Element[];
}

export type Alignment = 'stretch' | 'start' | 'center' | 'end' | 'baseline';
export type JustifyContent = 'start' | 'center' | 'end' | 'spaceBetween' | 'spaceAround' | 'spaceEvenly';

interface Sized extends Base {
  x?: number;
  y?: number;
  width?: number;
  height?: number;
  minWidth?: number;
  maxWidth?: number;
  minHeight?: number;
  maxHeight?: number;
}

interface ContainerBase extends Sized {
  padding?: number;
  paddingHorizontal?: number;
  paddingVertical?: number;
  background?: Paint;
  border?: Paint;
  borderWidth?: number;
  cornerRadius?: number;
  cornerRadii?: CornerRadii;
  shadows?: Shadow[];
  clipToBounds?: boolean;
  alignItems?: Alignment;
}

export type Row = ContainerBase & {
  type: 'Row';
  gap?: number;
  wrap?: boolean;
  justifyContent?: JustifyContent;
  children?: Child[];
};
export type Column = ContainerBase & {
  type: 'Column';
  gap?: number;
  justifyContent?: JustifyContent;
  children?: Child[];
};
export type Box = ContainerBase & { type: 'Box'; justifyItems?: Alignment; child?: Child };
export type ZStack = ContainerBase & { type: 'ZStack'; justifyItems?: Alignment; children?: Child[] };
export type Container = Row | Column | Box | ZStack;
export type Text = Sized & {
  type: 'Text';
  fontSize?: number;
  fontWeight?: number;
  fontFamily?: string;
  fontStyle?: 'normal' | 'italic';
  letterSpacing?: number;
  lineHeight?: number;
  textAlign?: 'start' | 'center' | 'end';
  maxLines?: number;
  fill?: Paint;
  shadows?: Shadow[];
  text: string;
};
export type LayoutElement = Container | Text;
/** What a container can hold. */
export type Child = Element | Drawing;
