import { describe, expect, test } from "vite-plus/test";
import { lintRule, messages, reportedText } from "./lint.ts";

const lint = lintRule("min-font-size");

describe("accepts", () => {
  test.each([
    "font-size: 11px",
    "font-size: 16px",
    "font-size: 0.6875rem",
    "font-size: 0.75rem /*10px*/;",
    "font-size: 1rem",
    "font-size: 10.995px",
    "font: 11px/1 sans-serif",
    "font: bold 14px/10px sans-serif",
    "font: inherit",
    "font: caption",
  ])("%s", async (declaration) => {
    expect(messages(await lint(`a { ${declaration} }`))).toEqual([]);
  });
});

describe("accepts a size that hides text", () => {
  test.each(["font-size: 0", "font-size: 0px", "font-size: 1px", "font: 0/0 a"])(
    "%s",
    async (declaration) => {
      expect(messages(await lint(`a { ${declaration} }`))).toEqual([]);
    },
  );
});

describe("reports", () => {
  test.each([
    ["font-size: 10px", ["10px"]],
    ["font-size: 10.98px", ["10.98px"]],
    ["font-size: 2px", ["2px"]],
    ["font-size: .6rem", [".6rem"]],
    ["FONT-SIZE: 10PX", ["10PX"]],
    ["font-size : /* small */ 10px !important", ["10px"]],
    ["font: 10px sans-serif", ["10px"]],
    ["font: italic 600 10px/14px sans-serif", ["10px"]],
    ["font: 10px / 14px sans-serif", ["10px"]],
    ["font: var(--style) 0.6rem var(--family)", ["0.6rem"]],
  ])("%s", async (declaration, expected) => {
    const code = `a { ${declaration} }`;
    expect(reportedText(code, await lint(code))).toEqual(expected);
  });
});

describe("ignores a size that the value does not decide", () => {
  test.each([
    "font-size: 0.6em",
    "font-size: 60%",
    "font-size: small",
    "font-size: var(--size)",
    "font-size: var(--size, 10px)",
    "font-size: calc(10px * var(--scale))",
    "font-size: max(var(--size), 10px)",
    "font-size: clamp(10px, 2vw, 16px)",
    "font: calc(10px * var(--scale))/10px sans-serif",
    "font: var(--size)/10px sans-serif",
  ])("%s", async (declaration) => {
    expect(messages(await lint(`a { ${declaration} }`))).toEqual([]);
  });
});

test.each(["--font-size", "line-height", "letter-spacing", "font-size-adjust"])(
  "ignores %s",
  async (property) => {
    expect(messages(await lint(`a { ${property}: 10px }`))).toEqual([]);
  },
);

describe("accepts a root font size, which sets the rem unit", () => {
  test.each([
    "html { font-size: 10px }",
    ":root { font-size: 10px }",
    "HTML, :root { font-size: 10px }",
    "html.zoomed { font-size: 10px }",
    ':root[data-scale="small"] { font-size: 10px }',
    "@media print { html { font-size: 10px } }",
  ])("%s", async (code) => {
    expect(messages(await lint(code))).toEqual([]);
  });
});

test.each([
  "html, body { font-size: 10px }",
  "html a { font-size: 10px }",
  "html.zoomed > a { font-size: 10px }",
])("reports text next to the root in %s", async (code) => {
  expect(reportedText(code, await lint(code))).toEqual(["10px"]);
});

describe("judges the last declaration in a block", () => {
  test.each([
    "font-size: 10px; font-size: 12px",
    "font: 10px sans-serif; font-size: 12px",
    "font-size: 10px; font: 12px sans-serif",
  ])("accepts %s", async (declarations) => {
    expect(messages(await lint(`a { ${declarations} }`))).toEqual([]);
  });

  test.each([
    ["font-size: 12px; font-size: 10px", ["10px"]],
    ["font: 12px sans-serif; font-size: 10px", ["10px"]],
    ["font-size: 10px; &:hover { font-size: 12px }", ["10px"]],
  ])("reports %s", async (declarations, expected) => {
    const code = `a { ${declarations} }`;
    expect(reportedText(code, await lint(code))).toEqual(expected);
  });
});

describe("variables", () => {
  const options = { variables: ["--lead", "/^--text-/"] };

  test.each([
    [":root { --lead: 10px }", ["10px"]],
    ["@theme { --text-sm: 0.6rem }", ["0.6rem"]],
    ["html { --text-sm: 10px }", ["10px"]],
    [":root { --lead: 600 10px/14px a }", ["10px"]],
    [":root { --text-xs: 10px; --text-sm: 12px }", ["10px"]],
    ["a { --text-sm: 10px; font-size: 12px }", ["10px"]],
    ["a { font-size: 10px; --text-sm: 12px }", ["10px"]],
  ])("reports %s", async (code, expected) => {
    expect(reportedText(code, await lint(code, { options }))).toEqual(expected);
  });

  test.each([
    ":root { --text-sm: 11px }",
    ":root { --text-sm: 0 }",
    ":root { --text-sm: clamp(10px, 2vw, 16px) }",
    ":root { --space: 10px }",
    "a { background-size: 10px }",
  ])("accepts %s", async (code) => {
    expect(messages(await lint(code, { options }))).toEqual([]);
  });

  test("names the variable in the message", async () => {
    expect(messages(await lint(":root { --text-sm: 0.6rem }", { options }))).toEqual([
      '"0.6rem" (9.6px) in "--text-sm" is smaller than 11px. Use 0.6875rem or larger. (addmargins/min-font-size)',
    ]);
  });

  test.each(["lead", "--text-*", "/(/"])("rejects %j", async (variable) => {
    const { invalidOptionWarnings } = await lint("a {}", { options: { variables: [variable] } });
    expect(invalidOptionWarnings).toHaveLength(1);
  });
});

describe("rootFontSize", () => {
  test("converts rem", async () => {
    const code = "a { font-size: 1rem } b { font-size: 1.1rem }";
    expect(reportedText(code, await lint(code, { options: { rootFontSize: 10 } }))).toEqual([
      "1rem",
    ]);
  });

  test("accepts the size that the message suggests", async () => {
    const options = { rootFontSize: 18 };
    const [message] = messages(await lint("a { font-size: .5rem }", { options }));
    const suggested = /Use (\S+) or larger/.exec(message ?? "")?.[1];
    expect(suggested).toBe("0.6111rem");
    expect(messages(await lint(`a { font-size: ${suggested} }`, { options }))).toEqual([]);
  });

  test.each([0, -1, "16"])("rejects %j", async (rootFontSize) => {
    const { invalidOptionWarnings } = await lint("a { font-size: 10px }", {
      options: { rootFontSize },
    });
    expect(invalidOptionWarnings).toHaveLength(1);
  });
});

describe("message", () => {
  test.each([
    ["font-size: 10px", '"10px" in "font-size" is smaller than 11px. Use 11px or larger.'],
    [
      "font: 0.6rem sans-serif",
      '"0.6rem" (9.6px) in "font" is smaller than 11px. Use 0.6875rem or larger.',
    ],
  ])("%s", async (declaration, message) => {
    expect(messages(await lint(`a { ${declaration} }`))).toEqual([
      `${message} (addmargins/min-font-size)`,
    ]);
  });
});
