# PortableUI Components, a trial

`Button`, `Switch` and `Input`, working in a browser. This is here to find out what components need before any of it goes
into the spec.

```sh
npm install                            # once, at the top of the repository
npm run build --workspace components   # writes components/web/dist/index.html, which opens without a server
npm test --workspace components
```

## How it is split

| Part | Where | Who provides it |
| --- | --- | --- |
| Behavior without a look: `Pressable`, `TextEditor` | [`nx/behavior.nx`](nx/behavior.nx) | Every engine |
| Portable components: `Button`, `Switch`, `Input` | [`nx/components.nx`](nx/components.nx) | Written once, in NX |
| A browser host for the trial | [`web/host.ts`](web/host.ts) | Only for this trial |

An engine never gets a `Button`. NX turns it into a `Pressable` with a `ZStack`, `Box` and `Text` inside.

- **State:** the app owns a value such as `checked`. A component sends an event that asks to change it.
- **Look:** the usual templates read NX's design tokens, so a theme is a set of token values. `template` replaces the look of
  one component, and `env.buttonTemplate` and the like replace it for everything inside an element.

## What it showed

Choices for the spec:

- **Presses go through what has no behavior.** The focus ring is drawn over an input, and would block it otherwise.
- **Padding belongs to `TextEditor`,** not to the frame around it, or a press near the edge wouldn't put the caret in it.
- **Places are relative to the parent.** An element with a `transition` doesn't move by itself when its parent moves.
- **Colors from the design tokens aren't all sRGB.** Something has to convert them before they are written as `#rrggbb`.
- **A `Shadow` has no spread,** which is how shadcn/ui draws its focus ring. A `Box` with a border over the edge does here.

For NX (0.14.0):

- **`action` isn't found** in a handler of an element from another file that is written as an attribute's value. As content,
  it works, so a template takes its editor as content.
- **`grow`, `alignSelf` and `justifySelf`** have to be passed on by hand in each component.

## What it doesn't do

- The host redraws the whole page for each change, and matches elements by position, not by `key`.
- A change of size isn't animated, and fades use curves where the spec has springs.
- There are no links, icons, or events to focus an element from the program.
- Only Chromium has been tested, and no screen reader. The names, roles and states are what Chromium reports.
