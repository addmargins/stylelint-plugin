import type { Config } from "stylelint";
import plugins from "./index.ts";

const config: Config = {
  plugins,
  reportInvalidScopeDisables: true,
  reportNeedlessDisables: true,
  rules: Object.fromEntries(plugins.map(({ ruleName }) => [ruleName, true])),
};

export default config;
