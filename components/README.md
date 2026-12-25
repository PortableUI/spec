# PortableUI Components, a trial

`Button`, `Switch`, `Input`, `RadioGroup`, `Slider`, `Select` and `Dialog`, working in a browser. This is here to find out
what components need before any of it goes into the spec.

```sh
npm install                            # once, at the top of the repository
npm run build --workspace components   # writes components/web/dist/index.html, which opens without a server
npm test --workspace components
```

## How it is split

| Part | Where | Who provides it |
| --- | --- | --- |
| Behavior without a look, in the table below | [`nx/behavior.nx`](nx/behavior.nx) | Every engine |
| The portable components | [`nx/components.nx`](nx/components.nx) | Written once, in NX |
| A browser host for the trial | [`web/`](web) | Only for this trial |

| Behavior element | What it does | Used by |
| --- | --- | --- |
| `Pressable` | Taps by mouse, touch or key, and says when it is hovered, pressed or focused | All but `Input` and `Slider` |
| `TextEditor` | Typing | `Input` |
| `FocusGroup` | Makes several things one stop for Tab, with the arrow keys moving inside | `RadioGroup`, `Select` |
| `DragArea` | Says where in it a pointer is, from 0 to 1, and takes the arrow keys | `Slider` |
| `Popup` | Shows its child over the page, beside its parent or in the middle of the window | `Select`, `Dialog` |
| `ScrollView` | Scrolls what doesn't fit | `Select` |

An engine never gets a `Button`. NX turns it into a `Pressable` with a `ZStack`, `Box` and `Text` inside.

- **State:** the app owns a value such as `checked`. A component sends an event that asks to change it.
- **Look:** the usual templates read NX's design tokens, so a theme is a set of token values. `template` replaces the look of
  one component, and `env.buttonTemplate` and the like replace it for everything inside an element.

## What it showed

Choices for the spec:

- **Presses go through what has no behavior.** The focus ring is drawn over an input, and would block it otherwise.
- **Padding belongs to `TextEditor`,** not to the frame around it, or a press near the edge wouldn't put the caret in it.
- **Places are relative to the parent.** An element with a `transition` doesn't move by itself when its parent moves.
- **Only the app closes a popup.** It is open while it is in the tree. Escape, a press outside, or the focus leaving asks the
  app to take it away, so a form can refuse. The engine moves the focus in, and back when it closes.
- **A press outside an open list also does what it does there,** so choosing something else takes one press. A press outside
  a modal popup only closes it. A press on the popup's own parent counts as inside, or the button that opens a list would
  close it and open it again.
- **A drag is a part of the area's width,** because a component can't know its size in pixels. That was enough to write the
  minimum, maximum and step of a slider in NX.
- **The thumb's width is needed twice.** The template draws it, and `DragArea` needs it as padding, so that the ends are
  where the thumb stops. `Slider` has 10 written into it, which is off by up to 10 pixels for a template without a thumb.
- **A finger on a slider doesn't count until it moves sideways or is lifted,** or scrolling the page would change the slider.
- **A `ScrollView` in a `Column` has to be able to get shorter than its child,** which nothing else in a column does.
- **Colors from the design tokens aren't all sRGB.** Something has to convert them before they are written as `#rrggbb`.
- **A `Shadow` has no spread,** which is how shadcn/ui draws its focus ring. A `Box` with a border over the edge does here.

For NX (0.14.0):

- **`action` isn't found** in a handler of an element from another file that is written as an attribute's value. As content,
  it works, so a template takes its editor as content.
- **No way to get the first item of a list,** so `Select` can't work out the label of the chosen option as one string. It
  gives its template a list of labels instead.
- **`grow`, `alignSelf` and `justifySelf`** have to be passed on by hand in each component.

## What it doesn't do

- The host redraws the whole page for each change, and matches elements by position, not by `key`.
- A change of size isn't animated, and fades use curves where the spec has springs.
- There are no links or icons, and a program can't move the focus.
- `enter` works only on a `Popup`, and `exit` on nothing, so a popup fades in but closes at once.
- A dialog taller than the window doesn't scroll, and the page behind a dialog still does.
- Everything assumes that text goes from left to right.
- Only Chromium has been tested, and no screen reader. The names, roles and states are what Chromium reports.
