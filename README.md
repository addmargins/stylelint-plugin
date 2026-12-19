# @addmargins/stylelint-plugin

Small, opinionated Stylelint preset of design principles.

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
- **Works in any project.** The rules read only your CSS. They need no class names, design tokens, or required options.

## Rules

All `error`.

| Rule                           | Enforces                                                                                      | Why                                                            |
| ------------------------------ | --------------------------------------------------------------------------------------------- | -------------------------------------------------------------- |
| `addmargins/spacing-grid`      | `margin`, `padding`, `gap`, and `border-spacing` are **multiples of 4px**.                    | One spacing scale keeps the UI consistent and aligned.         |
| `addmargins/min-font-size`     | `font-size` is **11px or larger**.                                                            | Text should be a size that most people can read easily.        |
| `addmargins/no-px-font-size`   | `font-size` is **not in px**.                                                                 | Font sizes should be relative to the user's default font size. |
| `addmargins/no-transition-all` | `transition` and `transition-property` **list properties**, with no written or implied `all`. | `all` can animate layout properties, which causes jank.        |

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

If your project keeps font sizes in variables, list them in `variables`, as names or regular expressions. `addmargins/min-font-size` and `addmargins/no-px-font-size` then check them too:

```js
const variables = ["--lead", "/^--font-size-/"];

export default {
  extends: ["@addmargins/stylelint-plugin/recommended"],
  rules: {
    "addmargins/min-font-size": [true, { variables }],
    "addmargins/no-px-font-size": [true, { variables }],
  },
};
```
