# @addmargins/stylelint-plugin

Stylelint rule for the 4-point grid.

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

| Rule                      | Enforces                                                                   | Why                                                    | Source                                                                                               |
| ------------------------- | -------------------------------------------------------------------------- | ------------------------------------------------------ | ---------------------------------------------------------------------------------------------------- |
| `addmargins/spacing-grid` | `margin`, `padding`, `gap`, and `border-spacing` are **multiples of 4px**. | One spacing scale keeps the UI consistent and aligned. | [4pt grid](https://developer.android.com/design/ui/mobile/guides/layout-and-content/grids-and-units) |

## Options

`addmargins/spacing-grid` has two options.

### `rootFontSize`

The rule reads `1rem` as 16px. If your project changes the root font size, set it in px:

```js
export default {
  extends: ["@addmargins/stylelint-plugin/recommended"],
  rules: {
    "addmargins/spacing-grid": [true, { rootFontSize: 10 }],
  },
};
```

### `tokens`

If your project keeps spacing in custom properties or Sass variables, set patterns that match their names. The rule then checks the values where you define them:

```js
export default {
  extends: ["@addmargins/stylelint-plugin/recommended"],
  rules: {
    "addmargins/spacing-grid": [true, { tokens: ["/^--space-/"] }],
  },
};
```

`--space-8: 6px` is now an error.
