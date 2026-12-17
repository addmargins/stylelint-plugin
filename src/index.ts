import type { RulePlugin } from "./rule.ts";
import noTransitionAll from "./rules/no-transition-all.ts";
import spacingGrid from "./rules/spacing-grid.ts";

const plugins: Array<RulePlugin> = [spacingGrid, noTransitionAll];

export default plugins;
