import type { Declaration, Root } from "postcss";
import stylelint from "stylelint";

export interface Basis {
  readonly label: "4pt grid" | "Human Interface Guidelines" | "MDN" | "Web Interface Guidelines";
  readonly url: string;
}

interface Problem {
  readonly index: number;
  readonly endIndex: number;
  readonly fix?: () => void;
}

type Report = (node: Declaration, message: string, problem?: Problem) => void;

interface Context extends stylelint.RuleContext {
  readonly fix?: boolean;
}

interface RuleDefinition<Options extends object> {
  readonly name: string;
  readonly basis: Basis;
  readonly fixable?: true;
  readonly options?: Record<keyof Options & string, Array<stylelint.RuleOptionsPossible>>;
  readonly check: (root: Root, report: Report, options: Partial<Options>) => void;
}

export interface RulePlugin {
  readonly ruleName: string;
  readonly rule: stylelint.Rule & {
    readonly meta: { readonly url: string; readonly basis: Basis; readonly fixable?: true };
  };
}

export const defineRule = <Options extends object>({
  basis,
  check,
  fixable,
  name,
  options,
}: RuleDefinition<Options>): RulePlugin => {
  const ruleName = `addmargins/${name}`;
  const messages = stylelint.utils.ruleMessages(ruleName, {
    rejected: (problem: string) => `${problem} Source: ${basis.label}`,
  });

  const rule = Object.assign(
    (primary: unknown, secondary: Partial<Options> = {}, context: Context = {}) =>
      (root: Root, result: stylelint.PostcssResult) => {
        const valid = stylelint.utils.validateOptions(
          result,
          ruleName,
          { actual: primary, possible: [true] },
          ...(options ? [{ actual: secondary, possible: options }] : []),
        );
        if (!valid) {
          return;
        }

        // Stylelint 16.7 added `fix` to `report` together with `fixersData`. Older versions set
        // `context.fix` instead, and some later ones warn when it is read.
        const fixInsteadOfReport = !Object.hasOwn(result.stylelint, "fixersData") && context.fix;

        check(
          root,
          (node, message, problem) => {
            if (fixInsteadOfReport && problem?.fix) {
              problem.fix();
              return;
            }

            stylelint.utils.report({
              message: messages.rejected(message),
              node,
              result,
              ruleName,
              ...problem,
            });
          },
          secondary,
        );
      },
    { messages, meta: { basis, fixable, url: basis.url }, ruleName },
  );

  // `createPlugin` returns a union type that hides `ruleName` and `rule`.
  return { ...stylelint.createPlugin(ruleName, rule), rule, ruleName };
};
