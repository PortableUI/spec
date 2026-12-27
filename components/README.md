# PortableUI Components, a trial

`Button`, `Switch`, `TextField`, `RadioGroup`, `Slider`, `Select` and `Dialog`, working in a browser. This is here to find
out what components need from the spec.

```sh
npm install                            # once, at the top of the repository
npm run build --workspace components   # writes components/web/dist/index.html, which opens without a server
npm test --workspace components
npm run build && npm run test:browser  # at the top, tests the host and the site's examples in Chrome
```

`CHROME_PATH` names another Chrome or Chromium than the one that is installed.

## How it is split

| Part | Where | Who provides it |
| --- | --- | --- |
| Behavior without a look, in the table below | [`../behavior/`](../behavior) | Every engine |
| The portable components | [`nx/components.nx`](nx/components.nx) | Written once, in NX |
| A browser host for the trial | [`web/`](web) | Only for this trial, and the examples on the site |

| Behavior element | What it does | Used by |
| --- | --- | --- |
| `PressArea` | Taps by mouse, touch or key, and says when it is hovered, pressed or focused | All but `TextField`, `Slider` and `Dialog` |
| `DragArea` | Says where in it a pointer is, how far that is from where it was pressed, and takes the arrow keys | `Slider` |
| `TextInput` | Typing. It draws its own text and caret. | `TextField` |
| `FocusGroup` | Makes several things one stop for Tab, with the arrow keys moving inside | `RadioGroup`, `Select` |
| `Popup` | Shows its child over the page, beside its parent or in the middle of the window | `Select`, `Dialog` |

An "Area" is an invisible region around content that you give it. The names have no other prefix or suffix. Apps mostly use
the components, but a `PressArea` also makes a card that can be tapped, and a `DragArea` a shape that can be moved.
[`ScrollView`](../layout/nx/layout.nx) is apart from these, because it belongs with Layout: apps use it directly, like a
`Column`. The [spec has draft pages](../site/src/content/docs/behavior/index.mdx) for all of them.

An engine never gets a `Button`. NX turns it into a `PressArea` with a `ZStack`, `Box` and `Text` inside.

- **State:** the app owns a value such as `checked`. A component sends an event that asks to change it. Only typing shows
  before the app answers.
- **Look:** a template draws a component, and reads its sizes and colors from tokens. `template` replaces the look of one
  component, and `env.buttonTemplate` and the like replace it for everything inside an element.

## Themes

A theme is values for tokens, and a template for each component. There are two, each light and dark:

| | [`portableTheme`](nx/themes/portable.nx) | [`shadcnTheme`](nx/themes/shadcn.nx) |
| --- | --- | --- |
| Color | Everything comes from one brand color | Black, white and gray, like shadcn/ui |
| Size | 44 high with 16-point text, which fits a finger | 36 high with 14-point text |
| Shape | Round buttons, and cards on a tinted page | Small corners, thin outlines, a white page |

```nx
<Column env.brand=#15803d>
  provide env with portableTheme { <Button>Save</Button> }
</Column>
```

- **`env.brand`** is the app's color. `portableTheme` uses it exactly where there is text on it, and makes it darker or lighter
  where it has to stand out by itself, such as in a switch. [A page of the spec](../site/src/content/docs/components/brand-color.mdx)
  says how, and shows it for any color. The tests check the contrast for eleven. `shadcnTheme` uses it in place of black, just
  as it is, and picks black or white text for it.
- **`env.colorMode`** picks light or dark in both.
- **Tokens** are those of NX's `@nx/design`, and the few more in [`nx/tokens.nx`](nx/tokens.nx), such as how high controls are.
- **To change a theme,** put another bundle over it: `provide env with portableTheme with { radius.md=4 }`. The demo does that
  with four templates of its own.

`shadcnTheme` follows shadcn/ui's Vega style with its neutral colors, as they were in December 2026. It is a look, not a copy
of its components, and it doesn't follow their later changes. The focus ring is inside the edge, not outside it, and what is
behind a dialog isn't blurred. Its thin outlines have as little contrast as shadcn/ui's.

## What it showed

Choices for the spec:

- **Presses go through what has no behavior.** The focus ring is drawn over an input, and would block it otherwise. Text lets
  them through too, so it can't be selected.
- **Padding belongs to `TextInput`,** not to the frame around it, or a press near the edge wouldn't put the caret in it.
- **Places are relative to the parent.** An element with a `transition` doesn't move by itself when its parent moves.
- **Only the app closes a popup.** It is open while it is in the tree. Escape, a press outside, or the focus leaving asks the
  app to take it away, so a form can refuse. The engine moves the focus in, and back when it closes.
- **A press outside an open list also does what it does there,** so choosing something else takes one press. A press outside
  a modal popup only closes it. A press on the popup's own parent counts as inside, or the button that opens a list would
  close it and open it again.
- **A `DragArea` says two things.** Its `position` is a part of the area's size, because a component can't know its size in
  pixels. That was enough to write the minimum, maximum and step of a slider in NX. Its `translation` is how far the pointer
  is from where it was pressed, for something that moves along with it.
- **A `translation` is in the coordinates of the parent.** An item in a zoomed canvas then follows the pointer without the app
  knowing the zoom. It counts from the press, so that snapping doesn't add up errors.
- **A canvas with something to use in it isn't a picture.** A screen reader would skip what is inside one.
- **`ValueCommitted` is apart from `ValueChanged`,** for what should only happen when a slider is let go.
- **The thumb's width is needed twice.** The template draws it, and `DragArea` needs it as padding, so that the ends are
  where the thumb stops. It is a token, `env.control.thumb`, that a theme sets along with its template. For a template
  without a thumb it is 0.
- **A finger on a slider doesn't count until it moves sideways or is lifted,** or scrolling the page would change the slider.
  `axis` says which way that is. With both, a finger never scrolls the page.
- **A `ScrollView` in a `Column` has to be able to get shorter than its child,** which nothing else in a column does.
- **Colors from the design tokens aren't all sRGB.** The templates convert them with `toGamut`.
- **A `Shadow` has no spread,** which is how shadcn/ui draws its focus ring. A `Box` with a border over the edge does here.

For NX (0.14.0):

- **`action` isn't found** in a handler of an element from another file that is written as an attribute's value. As content,
  it works, so a template takes its editor as content.
- **A handler can't add an action only sometimes.** `if` without `else` isn't allowed among its actions, so `Slider` repeats
  `ValueChanged` in both branches.
- **No way to get the first item of a list,** so `Select` can't work out the label of the chosen option as one string. It
  gives its template a list of labels instead.
- **`grow`, `alignSelf` and `justifySelf`** have to be passed on by hand in each component.
- **A theme from another file can't be changed with `with`** as a value: `let mine = { portableTheme with { … } }` compiles only
  if both are in one file. After `provide env with`, it works.
- **`radius=<design.RadiusScale.Update md=8 />` in a bundle is refused** when `@nx/design` is imported under a name.
  `radius.md=8` works.

## What it doesn't do

- Items in a canvas stay in the order they are in, so a dragged one can pass behind another.
- The host redraws the whole page for each change, and matches elements by position, not by `key`.
- A change of size isn't animated, and fades use curves where the spec has springs.
- There are no links or icons, and a program can't move the focus.
- `enter` works only on a `Popup`, and `exit` on nothing, so a popup fades in but closes at once.
- A dialog taller than the window doesn't scroll, and the page behind a dialog still does.
- Everything assumes that text goes from left to right.
- Only Chromium has been tested, and no screen reader. The names, roles and states are what Chromium reports.
