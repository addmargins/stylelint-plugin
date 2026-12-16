import { Input } from "postcss";
import postcssScss from "postcss-scss";
import stylelint, { type Config, type LintResult } from "stylelint";
import plugins from "../src/index.ts";

interface Settings {
  readonly options?: { readonly rootFontSize?: number | string; readonly tokens?: unknown };
  readonly scss?: boolean;
}

export const lintRule =
  (name: string) =>
  async (code: string, { options = {}, scss = false }: Settings = {}): Promise<LintResult> => {
    const config: Config = { plugins, rules: { [`addmargins/${name}`]: [true, options] } };
    if (scss) {
      config.customSyntax = postcssScss;
    }
    const { results } = await stylelint.lint({ code, config });
    const [result] = results;
    if (!result) {
      throw new Error("stylelint returned no result");
    }
    return result;
  };

export const reportedText = (code: string, { warnings }: LintResult): Array<string> => {
  const input = new Input(code);
  const offset = (line = 1, column = 1): number => input.fromLineAndColumn(line, column);
  return warnings.map(({ column, endColumn, endLine, line }) =>
    code.slice(offset(line, column), offset(endLine, endColumn)).replace(/;$/, ""),
  );
};

export const messages = ({ warnings }: LintResult): Array<string> =>
  warnings.map(({ text }) => text);
