import postcssScss from "postcss-scss";
import stylelint, { type Config, type LintResult } from "stylelint";
import plugins from "../src/index.ts";

interface Settings {
  readonly options?: { readonly rootFontSize?: number | string };
  readonly scss?: boolean;
}

export const lintRule = async (
  name: string,
  code: string,
  { options = {}, scss = false }: Settings = {},
): Promise<LintResult> => {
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

/** The source text that each report points at, without the semicolon that ends a declaration. */
export const reportedText = (code: string, { warnings }: LintResult): Array<string> => {
  const lineStarts = [0];
  for (const line of code.split("\n")) {
    lineStarts.push((lineStarts.at(-1) ?? 0) + line.length + 1);
  }
  const offset = (line = 1, column = 1): number => (lineStarts[line - 1] ?? 0) + column - 1;
  return warnings.map(({ column, endColumn, endLine, line }) =>
    code.slice(offset(line, column), offset(endLine, endColumn)).replace(/;$/, ""),
  );
};

export const messages = ({ warnings }: LintResult): Array<string> =>
  warnings.map(({ text }) => text);
