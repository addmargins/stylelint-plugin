# @addmargins/stylelint-plugin

Stylelint rules for the 4-point grid and WCAG 2.2 Level A and AA.

## Usage

Requires Node 24+ and Stylelint 16+.

```sh
pnpm add -D @addmargins/stylelint-plugin stylelint
```

`stylelint.config.js`:

```js
export default {
  extends: ["@addmargins/stylelint-plugin/recommended"],
};
```

Run `pnpm stylelint "**/*.css"`.

## Principles

- **Error, never warn.** Warnings get ignored. Every rule is an error: fix it or disable it inline. Unused disable comments are errors too.
- **Every rule has a source.** A rule enforces the 4-point grid or a WCAG 2.2 Level A or AA criterion, and its error message names that source.
- **Works in any project.** The rules read only your CSS. They need no class names, design tokens, or required options.

## Rules

All `error`.

| Rule                          | Enforces                                                                                                                  | Why                                                                                     | Source                                                                                               |
| ----------------------------- | ------------------------------------------------------------------------------------------------------------------------- | --------------------------------------------------------------------------------------- | ---------------------------------------------------------------------------------------------------- |
| `addmargins/spacing-grid`     | `margin`, `padding`, and `gap` are **multiples of 4px**.                                                                  | One spacing scale keeps the UI consistent and aligned.                                  | [4pt grid](https://developer.android.com/design/ui/mobile/guides/layout-and-content/grids-and-units) |
| `addmargins/contrast-minimum` | Text and background colors set together have a contrast of **4.5:1**, or **3:1** for large text and text of unknown size. | People with low vision can read the text.                                               | [WCAG 2.2 SC 1.4.3 (AA)](https://www.w3.org/WAI/WCAG22/Understanding/contrast-minimum)               |
| `addmargins/focus-visible`    | A focus style that removes the outline shows focus in another way.                                                        | Keyboard users can see where they are.                                                  | [WCAG 2.2 SC 2.4.7 (AA), F78](https://www.w3.org/WAI/WCAG22/Techniques/failures/F78)                 |
| `addmargins/resize-text`      | `font-size` has a part that is not a viewport unit, such as `calc(1rem + 2vw)`.                                           | Text sized only in viewport units stays the same size when the user zooms.              | [WCAG 2.2 SC 1.4.4 (AA), F94](https://www.w3.org/WAI/WCAG22/Techniques/failures/F94)                 |
| `addmargins/orientation`      | An `orientation` media query keeps content upright.                                                                       | Some people use a device in a fixed mount, such as on a wheelchair, and cannot turn it. | [WCAG 2.2 SC 1.3.4 (AA), ACT b33eff](https://www.w3.org/WAI/standards-guidelines/act/rules/b33eff/)  |

## What the rules do not check

The rules read one file of CSS at a time. They skip a value they cannot resolve there, so a clean run does not prove the rendered page passes.

- **Values they cannot see.** `var()`, Sass variables and mixins, `@apply`, and class names in your markup. Tailwind and design-token codebases set most of their spacing and color this way. If your source hides values behind mixins, lint the compiled CSS too.
- **`spacing-grid`**
  - Checks only px and rem. It skips arithmetic and every function except `min()`, `max()`, and `clamp()`.
  - Allows `-1px` for overlapping borders and visually hidden elements. It reports `-0.0625rem`, because rem scales with the user's font size.
  - Reads `1rem` as one size, set by `rootFontSize`. If your root font size changes at breakpoints, a rem value on the grid at one size can be off it at another.
- **`contrast-minimum`**
  - Checks only a block that sets both a text color and a background color. It skips colors with alpha, background images, and text in exactly its background color. It also skips a block when every selector contains `disabled` outside `:not()`.
  - Uses 3:1 for text from 18.66px to 24px with no font weight it can read, because that text may be bold. It does not read the `font` shorthand, so a size set there counts as unknown.
- **`focus-visible`**
  - Exempts focus on a `<dialog>` or on an element with `[tabindex="-1"]`, which the Tab key does not reach.
  - Ignores `@media` conditions. A focus style inside `@media (forced-colors: active)` counts, even though focus stays hidden outside that mode.
  - Reports a removed outline even when script or markup shows focus, such as a class added on focus or `aria-activedescendant`.
- **`resize-text`** skips `font-size` inside `@media` queries on `width`, `height`, `aspect-ratio`, or `orientation`, as F94 allows for text adjusted to the screen.

## Options

`addmargins/spacing-grid` reads `1rem` as 16px. If your project changes the root font size, set `rootFontSize`:

```js
export default {
  extends: ["@addmargins/stylelint-plugin/recommended"],
  rules: {
    "addmargins/spacing-grid": [true, { rootFontSize: 10 }],
  },
};
```
