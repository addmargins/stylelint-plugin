import type { RulePlugin } from "./rule.ts";
import orientation from "./rules/orientation.ts";
import resizeText from "./rules/resize-text.ts";
import spacingGrid from "./rules/spacing-grid.ts";

const plugins: Array<RulePlugin> = [spacingGrid, resizeText, orientation];

export default plugins;
