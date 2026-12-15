import type { Declaration, Root } from "postcss";
import stylelint from "stylelint";

export interface Basis {
  // Level AAA is not representable on purpose.
  readonly label: "4pt grid" | `WCAG 2.2 SC ${string} (${"A" | "AA"})${"" | `, ${string}`}`;
  readonly url: string;
}

interface Range {
  readonly index: number;
  readonly endIndex: number;
}

type Report = (node: Declaration, message: string, range?: Range) => void;

interface RuleDefinition<Options extends object> {
  readonly name: string;
  readonly basis: Basis;
  readonly options?: Record<keyof Options & string, Array<stylelint.RuleOptionsPossible>>;
  readonly check: (root: Root, report: Report, options: Partial<Options>) => void;
}

export interface RulePlugin {
  readonly ruleName: string;
  readonly rule: stylelint.Rule & {
    readonly meta: { readonly url: string; readonly basis: Basis };
  };
}

export const defineRule = <Options extends object>({
  basis,
  check,
  name,
  options,
}: RuleDefinition<Options>): RulePlugin => {
  const ruleName = `addmargins/${name}`;
  const messages = stylelint.utils.ruleMessages(ruleName, {
    rejected: (problem: string) => `${problem} Source: ${basis.label}`,
  });

  const rule = Object.assign(
    (primary: unknown, secondary: Partial<Options> = {}) =>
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

        check(
          root,
          (node, message, range) => {
            stylelint.utils.report({
              message: messages.rejected(message),
              node,
              result,
              ruleName,
              ...range,
            });
          },
          secondary,
        );
      },
    { messages, meta: { basis, url: basis.url }, ruleName },
  );

  // `createPlugin` returns a union type that hides `ruleName` and `rule`.
  return { ...stylelint.createPlugin(ruleName, rule), rule, ruleName };
};
