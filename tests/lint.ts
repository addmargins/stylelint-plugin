import { Input } from "postcss";
import stylelint, { type Config, type LintResult } from "stylelint";
import plugins from "../src/index.ts";

interface Settings {
  readonly options?: {
    readonly rootFontSize?: number | string;
    readonly variables?: string | ReadonlyArray<string>;
  };
}

const ruleConfig = (name: string, { options = {} }: Settings): Config => ({
  plugins,
  rules: { [`addmargins/${name}`]: [true, options] },
});

export const lintRule =
  (name: string) =>
  async (code: string, settings: Settings = {}): Promise<LintResult> => {
    const { results } = await stylelint.lint({ code, config: ruleConfig(name, settings) });
    const [result] = results;
    if (!result) {
      throw new Error("stylelint returned no result");
    }
    return result;
  };

export const fixRule =
  (name: string) =>
  async (code: string, settings: Settings = {}): Promise<string> => {
    const { code: fixed } = await stylelint.lint({
      code,
      config: ruleConfig(name, settings),
      fix: true,
    });
    if (fixed === undefined) {
      throw new Error("stylelint returned no code");
    }
    return fixed;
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
