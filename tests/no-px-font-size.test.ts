import { describe, expect, test } from "vite-plus/test";
import { fixRule, lintRule, messages, reportedText } from "./lint.ts";

const lint = lintRule("no-px-font-size");
const fix = fixRule("no-px-font-size");
const lintMinFontSize = lintRule("min-font-size");

describe("accepts", () => {
  test.each([
    "font-size: 1rem",
    "font-size: 0.875rem",
    "font-size: 1.2em",
    "font-size: 90%",
    "font-size: small",
    "font-size: larger",
    "font-size: 0",
    "font-size: 0px",
    "font-size: var(--x)",
    "font-size: inherit",
    "font: caption",
    "font: 1rem/20px a",
    "font: italic 600 0.875rem / 20px a",
  ])("%s", async (declaration) => {
    expect(messages(await lint(`a { ${declaration} }`))).toEqual([]);
  });
});

test.each(["--font-size", "--text-sm", "line-height", "letter-spacing", "font-size-adjust"])(
  "ignores %s",
  async (property) => {
    expect(messages(await lint(`a { ${property}: 14px }`))).toEqual([]);
  },
);

describe("reports", () => {
  test.each([
    ["font-size: 14px", ["14px"]],
    ["font-size: 14PX", ["14PX"]],
    ["font-size : /* c */ 14px !important", ["14px"]],
    ["font: italic 600 14px/20px a", ["14px"]],
    ["font: 14px / 20px a", ["14px"]],
    ["font-size: clamp(12px, 2vw, 20px)", ["12px", "20px"]],
    ["font-size: calc(1rem + 2px)", ["2px"]],
    ["font-size: var(--size, 14px)", ["14px"]],
    ["font-size: max(12px, 1em)", ["12px"]],
    ["font-size: 14px; font-size: 1rem", ["14px"]],
    ["font: 14px a; font-size: 12px", ["14px", "12px"]],
  ])("%s", async (declaration, expected) => {
    const code = `a { ${declaration} }`;
    expect(reportedText(code, await lint(code))).toEqual(expected);
  });
});

describe("message", () => {
  test.each([
    [
      "a { font-size: 14px }",
      {},
      '"14px" in "font-size" ignores the user\'s font size setting. Use 0.875rem.',
    ],
    [
      "a { font: 12PX a }",
      {},
      '"12PX" in "font" ignores the user\'s font size setting. Use 0.75rem.',
    ],
    [
      "html { font-size: 10px }",
      {},
      '"10px" in "font-size" ignores the user\'s font size setting. Use 0.625rem.',
    ],
    [
      "a { font-size: 15px }",
      { rootFontSize: 10 },
      '"15px" in "font-size" ignores the user\'s font size setting. Use 1.5rem.',
    ],
    [
      "html { font-size: 10px }",
      { rootFontSize: 10 },
      '"10px" in "font-size" ignores the user\'s font size setting. Use 0.625rem.',
    ],
  ])("%s with %j", async (code, options, message) => {
    expect(messages(await lint(code, { options }))).toEqual([
      `${message} (addmargins/no-px-font-size)`,
    ]);
  });
});

describe("fixes", () => {
  test.each([
    ["font-size: 14px", "font-size: 0.875rem"],
    ["font-size: 14PX", "font-size: 0.875rem"],
    ["font-size : /* c */ 14px !important", "font-size : /* c */ 0.875rem !important"],
    ["font: italic 600 14px/20px a", "font: italic 600 0.875rem/20px a"],
    ["font-size: clamp(12px, 2vw, 20px)", "font-size: clamp(0.75rem, 2vw, 1.25rem)"],
    [
      "font-size: clamp(12px, /* c */ 2vw, 20px) !important",
      "font-size: clamp(0.75rem, /* c */ 2vw, 1.25rem) !important",
    ],
    ["font-size: calc(1rem + 2px)", "font-size: calc(1rem + 0.125rem)"],
    ["font-size: var(--size, 14px)", "font-size: var(--size, 0.875rem)"],
    ["font-size: 14px; font-size: 1rem", "font-size: 0.875rem; font-size: 1rem"],
  ])("%s", async (declaration, expected) => {
    expect(await fix(`a { ${declaration} }`)).toBe(`a { ${expected} }`);
  });

  test.each([
    ["html { font-size: 10px }", { rootFontSize: 10 }, "html { font-size: 0.625rem }"],
    [":root { font: 10px/1.5 a }", { rootFontSize: 10 }, ":root { font: 0.625rem/1.5 a }"],
    ["a { font-size: 15px }", { rootFontSize: 10 }, "a { font-size: 1.5rem }"],
    ["a { font-size: 15px }", { rootFontSize: 18 }, "a { font-size: 0.8333rem }"],
  ])("%s with %j", async (code, options, expected) => {
    expect(await fix(code, { options })).toBe(expected);
  });

  test.each(["html, body { font-size: 10px }", ":root, .a { font: 14px/1.5 a }"])(
    "leaves %s, where the root shares the rule with other elements",
    async (code) => {
      expect(await fix(code)).toBe(code);
      expect(messages(await lint(code))).toEqual([
        expect.stringContaining("Set the root font size in its own rule, then use rem."),
      ]);
    },
  );

  test("leaves a disabled line", async () => {
    const code =
      "a {\n  /* stylelint-disable-next-line addmargins/no-px-font-size */\n  font-size: 14px;\n}";
    expect(await fix(code)).toBe(code);
  });
});

describe("variables", () => {
  const code = `:root {
  --lead: 20px;
  --text-sm: 13px;
  --text-lg: clamp(16px, /* c */ 2vw, 20px) !important;
  --space: 8px;
}`;

  test.each([
    ["--lead", ["20px"]],
    [
      ["--lead", "--text-sm"],
      ["20px", "13px"],
    ],
    [["/^--text-/"], ["13px", "16px", "20px"]],
    [["--text-sm", "/^--text-sm$/"], ["13px"]],
    [["--text"], []],
    [[], []],
  ])("checks %j", async (variables, expected) => {
    expect(reportedText(code, await lint(code, { options: { variables } }))).toEqual(expected);
  });

  test("checks no property that a regular expression matches", async () => {
    const options = { variables: ["/size/"] };
    expect(messages(await lint("a { background-size: 14px }", { options }))).toEqual([]);
  });

  test("names the variable in the message", async () => {
    const options = { variables: ["--text-sm"] };
    expect(messages(await lint(code, { options }))).toEqual([
      '"13px" in "--text-sm" ignores the user\'s font size setting. Use 0.8125rem. (addmargins/no-px-font-size)',
    ]);
  });

  test.each([
    [
      code,
      {},
      code
        .replace("13px", "0.8125rem")
        .replace("16px", "1rem")
        .replace("2vw, 20px", "2vw, 1.25rem"),
    ],
    ["@theme { --text-sm:13px }", {}, "@theme { --text-sm:0.8125rem }"],
    [":root, :host { --text-sm: 13px }", {}, ":root, :host { --text-sm: 0.8125rem }"],
    [":root { --text-sm: 13px }", { rootFontSize: 10 }, ":root { --text-sm: 1.3rem }"],
  ])("fixes %s with %j", async (source, options, expected) => {
    expect(await fix(source, { options: { ...options, variables: ["/^--text-/"] } })).toBe(
      expected,
    );
  });

  test.each(["text-sm", "--text-*", "/^--text-", "/(/", ""])("rejects %j", async (variable) => {
    const { invalidOptionWarnings } = await lint(code, { options: { variables: [variable] } });
    expect(invalidOptionWarnings).toHaveLength(1);
  });
});

describe("fixed code passes and keeps its min-font-size result", () => {
  test.each([
    ["a { font-size: 14px }", 16],
    ["a { font-size: 10px }", 16],
    ["a { font-size: 11px }", 18],
    ["a { font: 10.5px/14px a }", 10],
    ["a { font-size: clamp(12px, 2vw, 20px) }", 16],
    ["html { font-size: 10px } a { font-size: 11px }", 10],
    ["html { font-size: 10px } a { font-size: 9px }", 10],
  ])("%s with rootFontSize %d", async (code, rootFontSize) => {
    const options = { rootFontSize };
    const fixed = await fix(code, { options });
    expect(messages(await lint(fixed, { options }))).toEqual([]);
    expect(messages(await lintMinFontSize(fixed, { options }))).toHaveLength(
      messages(await lintMinFontSize(code, { options })).length,
    );
  });
});
