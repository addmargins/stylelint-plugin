# @addmargins/stylelint-plugin

Small, opinionated Stylelint preset of design principles, each with a source.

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
- **Every rule has a source.** The error message names it.
- **Works in any project.** The rules read only your CSS. They need no class names, design tokens, or required options.

## Rules

All `error`.

| Rule                           | Enforces                                                                                      | Why                                                     | Source                                                                                                                     |
| ------------------------------ | --------------------------------------------------------------------------------------------- | ------------------------------------------------------- | -------------------------------------------------------------------------------------------------------------------------- |
| `addmargins/spacing-grid`      | `margin`, `padding`, `gap`, and `border-spacing` are **multiples of 4px**.                    | One spacing scale keeps the UI consistent and aligned.  | [4pt grid](https://developer.android.com/design/ui/mobile/guides/layout-and-content/grids-and-units)                       |
| `addmargins/min-font-size`     | `font-size` is **11px or larger**.                                                            | Smaller text is hard to read.                           | [Human Interface Guidelines](https://developer.apple.com/design/human-interface-guidelines/typography#Ensuring-legibility) |
| `addmargins/no-px-font-size`   | `font-size` is **not in px**.                                                                 | px ignores the default font size set in the browser.    | [MDN](https://developer.mozilla.org/en-US/docs/Web/CSS/Reference/Properties/font-size#pixels)                              |
| `addmargins/no-transition-all` | `transition` and `transition-property` **list properties**, with no written or implied `all`. | `all` can animate layout properties, which causes jank. | [Web Interface Guidelines](https://vercel.com/design/guidelines#never-transition-all)                                      |

`stylelint --fix` changes px font sizes to rem.

## Options

`addmargins/spacing-grid`, `addmargins/min-font-size`, and `addmargins/no-px-font-size` read `1rem` as 16px. If your project changes the root font size, set `rootFontSize`:

```js
export default {
  extends: ["@addmargins/stylelint-plugin/recommended"],
  rules: {
    "addmargins/spacing-grid": [true, { rootFontSize: 10 }],
    "addmargins/min-font-size": [true, { rootFontSize: 10 }],
    "addmargins/no-px-font-size": [true, { rootFontSize: 10 }],
  },
};
```
