import type { RulePlugin } from "./rule.ts";
import minFontSize from "./rules/min-font-size.ts";
import noPxFontSize from "./rules/no-px-font-size.ts";
import noTransitionAll from "./rules/no-transition-all.ts";
import spacingGrid from "./rules/spacing-grid.ts";

const plugins: Array<RulePlugin> = [spacingGrid, minFontSize, noPxFontSize, noTransitionAll];

export default plugins;
