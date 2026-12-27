/**
 * PortableUI as TypeScript sees it. The NX files are the definition. Where the JSON can also have a percentage, these
 * types only have the number it stands for, which `withoutPercentages` works out.
 */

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
  delay?: number;
}

export type Transform =
  | { type: 'translate'; x?: number; y?: number }
  | { type: 'scale'; x?: number; y?: number; cx?: number; cy?: number }
  | { type: 'rotate'; degrees: number; cx?: number; cy?: number }
  | { type: 'matrix'; a: number; b: number; c: number; d: number; e: number; f: number };

interface Base {
  key?: string;
  opacity?: number;
  transform?: Transform[];
  clip?: FilledShape;
  accessibility?: { label?: string; description?: string; hidden?: boolean };
  transition?: Transition;
  grow?: number;
  alignSelf?: Alignment;
  justifySelf?: Alignment;
  columnSpan?: number;
  rowSpan?: number;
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

export interface CanvasPoint {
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
  width: number;
  height: number;
  cornerRadius?: number;
  cornerRadii?: CornerRadii;
};
export type Circle = Filled & { type: 'Circle'; cx?: number; cy?: number; r: number };
export type Ellipse = Filled & { type: 'Ellipse'; cx?: number; cy?: number; rx: number; ry: number };
export type Line = Stroked & { type: 'Line'; x1: number; y1: number; x2: number; y2: number };
export type Polyline = Filled & { type: 'Polyline'; points: CanvasPoint[]; fillRule?: 'nonzero' | 'evenodd' };
export type Polygon = Filled & { type: 'Polygon'; points: CanvasPoint[]; fillRule?: 'nonzero' | 'evenodd' };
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

export type Alignment = 'stretch' | 'start' | 'center' | 'end' | 'baseline';
export type JustifyContent = 'start' | 'center' | 'end' | 'spaceBetween' | 'spaceAround' | 'spaceEvenly';

interface Sized extends Omit<Base, 'clip'> {
  /** Where it is in the canvas that holds it. */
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
}

interface Aligning {
  alignItems?: Alignment;
}

export type Row = ContainerBase & Aligning & {
  type: 'Row';
  gap?: number;
  wrap?: boolean;
  justifyContent?: JustifyContent;
  children?: Element[];
};
export type Column = ContainerBase & Aligning & {
  type: 'Column';
  gap?: number;
  justifyContent?: JustifyContent;
  children?: Element[];
};
export type Box = ContainerBase & Aligning & { type: 'Box'; justifyItems?: Alignment; child?: Element };
export type ZStack = ContainerBase & Aligning & { type: 'ZStack'; justifyItems?: Alignment; children?: Element[] };
/** A length, a percentage of the grid such as `30%`, `auto`, or a share such as `1fr`. */
export type GridLength = number | string;
export type Grid = ContainerBase & Aligning & {
  type: 'Grid';
  columns?: GridLength[];
  minColumnWidth?: number;
  gap?: number;
  columnGap?: number;
  rowGap?: number;
  justifyItems?: Alignment;
  children?: (Element | GridRow)[];
};
/** Only in a `Grid`, so it isn't an `Element` here. */
export type GridRow = Omit<Base, 'clip'> & Aligning & {
  type: 'GridRow';
  height?: GridLength;
  background?: Paint;
  children?: Element[];
};
export type Canvas = ContainerBase & { type: 'Canvas'; viewBox?: ViewBox; fit?: Fit; children?: Element[] };
export type Container = Row | Column | Box | ZStack | Grid | Canvas;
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

/** The behavior in `behavior/nx/behavior.nx`, a trial. Each event is the handler that takes it, if there is one. */
export type Handler = number;
export type PressArea = Sized & {
  type: 'PressArea';
  label: string;
  role?: 'button' | 'checkbox' | 'switch' | 'radio' | 'comboBox' | 'option';
  checked?: boolean;
  expanded?: boolean;
  enabled?: boolean;
  child: Element;
  onTapped?: Handler;
  onInteractionChanged?: Handler;
};
export type TextInput = Sized & {
  type: 'TextInput';
  label: string;
  value: string;
  placeholder?: string;
  kind?: 'text' | 'email' | 'number' | 'decimal' | 'password' | 'search' | 'tel' | 'url';
  maxLength?: number;
  multiline?: boolean;
  enabled?: boolean;
  readOnly?: boolean;
  invalid?: boolean;
  paddingHorizontal?: number;
  paddingVertical?: number;
  fontSize?: number;
  fontWeight?: number;
  fontFamily?: string;
  lineHeight?: number;
  fill?: Paint;
  placeholderFill?: Paint;
  onValueChanged?: Handler;
  onSubmitted?: Handler;
  onFocusChanged?: Handler;
};
export type FocusGroup = Sized & {
  type: 'FocusGroup';
  label: string;
  role?: 'radioGroup' | 'listBox' | 'toolbar';
  tapOnMove?: boolean;
  loop?: boolean;
  child: Element;
};
export type DragArea = Sized & {
  type: 'DragArea';
  label: string;
  axis?: 'horizontal' | 'vertical' | 'both';
  range?: { value: number; minimum: number; maximum: number; text?: string };
  enabled?: boolean;
  paddingHorizontal?: number;
  paddingVertical?: number;
  child: Element;
  onDragged?: Handler;
  onStepped?: Handler;
  onInteractionChanged?: Handler;
};
export type Popup = Sized & {
  type: 'Popup';
  label: string;
  placement?: 'below' | 'above' | 'window';
  gap?: number;
  matchWidth?: boolean;
  modal?: boolean;
  backdrop?: Paint;
  /** Only a popup has this so far. */
  enter?: { opacity?: number; x?: number; y?: number; scale?: number };
  child: Element;
  onDismissRequested?: Handler;
};
export type ScrollView = Sized & { type: 'ScrollView'; child: Element };
/** What holds one child and adds behavior to it. */
export type Wrapper = PressArea | FocusGroup | DragArea | Popup | ScrollView;
export type LayoutElement = Container | Text | TextInput | Wrapper;
