import type { RulePlugin } from "./rule.ts";
import spacingGrid from "./rules/spacing-grid.ts";

const plugins: Array<RulePlugin> = [spacingGrid];

export default plugins;
