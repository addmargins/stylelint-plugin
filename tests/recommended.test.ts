import stylelint from "stylelint";
import { expect, test } from "vite-plus/test";
import plugins from "../src/index.ts";
import recommended from "../src/recommended.ts";

const lint = async (code: string) => {
  const { errored, results } = await stylelint.lint({ code, config: recommended });
  return { errored, warnings: results.flatMap(({ warnings }) => warnings) };
};

test("enables every rule and reports each problem as an error", async () => {
  const { errored, warnings } = await lint(
    [
      "a { padding: 6px; font-size: 5vw; color: #999; background: #fff }",
      ".a:focus { outline: none }",
      "@media (orientation: portrait) { a { rotate: 90deg } }",
    ].join("\n"),
  );
  expect(errored).toBe(true);
  expect(warnings.map(({ rule }) => rule).toSorted()).toEqual(
    plugins.map(({ ruleName }) => ruleName).toSorted(),
  );
  expect(warnings.every(({ severity }) => severity === "error")).toBe(true);
});

test("accepts an inline disable", async () => {
  const { errored, warnings } = await lint(
    "a {\n  /* stylelint-disable-next-line addmargins/spacing-grid */\n  padding: 6px;\n}",
  );
  expect(warnings).toEqual([]);
  expect(errored).toBe(false);
});

test("reports a disable comment that silences nothing", async () => {
  const { errored, warnings } = await lint(
    "a {\n  /* stylelint-disable-next-line addmargins/spacing-grid */\n  padding: 8px;\n}",
  );
  expect(errored).toBe(true);
  expect(warnings).toMatchObject([{ rule: "--report-needless-disables", severity: "error" }]);
});

test("reports a disable comment for a rule that is not enabled", async () => {
  const { warnings } = await lint("/* stylelint-disable addmargins/unknown */\na { padding: 8px }");
  expect(warnings.map(({ rule }) => rule)).toContain("--report-invalid-scope-disables");
});

test("accepts no primary option other than true", async () => {
  const { results } = await stylelint.lint({
    code: "a { padding: 6px }",
    config: { ...recommended, rules: { "addmargins/spacing-grid": "always" } },
  });
  expect(results).toMatchObject([{ invalidOptionWarnings: [{}], warnings: [] }]);
});
