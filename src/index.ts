import type { RulePlugin } from "./rule.ts";
import contrastMinimum from "./rules/contrast-minimum.ts";
import focusVisible from "./rules/focus-visible.ts";
import orientation from "./rules/orientation.ts";
import resizeText from "./rules/resize-text.ts";
import spacingGrid from "./rules/spacing-grid.ts";

const plugins: Array<RulePlugin> = [
  spacingGrid,
  contrastMinimum,
  focusVisible,
  resizeText,
  orientation,
];

export default plugins;
