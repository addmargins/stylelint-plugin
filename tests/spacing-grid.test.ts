import { describe, expect, test } from "vite-plus/test";
import { lintRule, messages, reportedText } from "./lint.ts";

const lint = lintRule("spacing-grid");

describe("accepts", () => {
  test.each([
    "padding: 4px",
    "padding: 0",
    "padding: 0px 8px 12px 400px",
    "margin: -8px auto",
    "margin: 0.25rem 1rem",
    "padding: 8PX",
    "gap: min(8px, 2vw)",
    "gap: clamp(0.5rem, 3vw, 2rem)",
    "padding: 4.009px",
    "padding: 3.995px",
  ])("%s", async (declaration) => {
    expect(messages(await lint(`a { ${declaration} }`))).toEqual([]);
  });
});

describe("reports", () => {
  test.each([
    ["padding: 6px", ["6px"]],
    ["padding: 1px", ["1px"]],
    ["padding: 2px", ["2px"]],
    ["padding: 10px", ["10px"]],
    ["margin: -1px", ["-1px"]],
    ["margin: -2px", ["-2px"]],
    ["margin: -0.0625rem", ["-0.0625rem"]],
    ["margin: 4px 6px 8px 10px", ["6px", "10px"]],
    ["margin : 0.375rem", ["0.375rem"]],
    ["padding: 6PX", ["6PX"]],
    ["padding: 4.5px", ["4.5px"]],
    ["padding: 4.02px", ["4.02px"]],
    ["gap: min(6px, 2vw)", ["6px"]],
    ["gap: max(1vw, min(10px, 5vw))", ["10px"]],
    ["gap: clamp(0.3rem, 3vw, 2rem)", ["0.3rem"]],
    ["padding: max(6px, 100% - 10px)", ["6px"]],
    ["padding: /* 8px */ 6px", ["6px"]],
    ["padding: 4px /* 8px */ 6px !important", ["6px"]],
    ["padding: 4px\n    6px", ["6px"]],
  ])("%s", async (declaration, expected) => {
    const code = `a { ${declaration} }`;
    expect(reportedText(code, await lint(code))).toEqual(expected);
  });
});

test.each([
  "margin-top",
  "margin-block",
  "margin-inline-start",
  "padding-left",
  "padding-inline-end",
  "gap",
  "row-gap",
  "column-gap",
  "grid-gap",
  "grid-row-gap",
  "grid-column-gap",
  "border-spacing",
])("checks %s", async (property) => {
  expect(messages(await lint(`a { ${property}: 6px }`))).toHaveLength(1);
});

test.each([
  "width",
  "border-width",
  "top",
  "--padding",
  "line-height",
  "--gap",
  "scroll-margin",
  "scroll-padding-top",
])("ignores %s", async (property) => {
  expect(messages(await lint(`a { ${property}: 6px }`))).toEqual([]);
});

describe("ignores a value that the file does not decide", () => {
  test.each([
    "padding: calc(6px + 1vw)",
    "padding: max(8px, 100% - 10px)",
    "padding: var(--space, 6px)",
    "padding: env(safe-area-inset-top, 6px)",
    "padding: 1.5em 3% 5vw 2ch",
  ])("%s", async (declaration) => {
    expect(messages(await lint(`a { ${declaration} }`))).toEqual([]);
  });

  test.each([
    "padding: $x",
    "padding: -$x",
    "padding: #{$x}px",
    "padding: #{$x + 6px}",
    "padding: $x + 6px",
    "padding: $x - 6px",
    "padding: 6px * 2",
    "padding: 6px*2",
    "padding: 6px / 2",
    "padding: (6px * 2)",
    "padding: math.div(6px, 2)",
    "padding: @x",
    "padding: ~'6px'",
  ])("%s in SCSS", async (declaration) => {
    expect(messages(await lint(`a { ${declaration} }`, { scss: true }))).toEqual([]);
  });
});

test("reports a literal next to preprocessor syntax", async () => {
  const code = "// comment\n$x: 6px;\npadding: 6px;\n.a { %b & { margin: $x 6px; } }";
  const result = await lint(code, { scss: true });
  expect(reportedText(code, result)).toEqual(["6px", "6px"]);
  expect(result.warnings.map(({ line }) => line)).toEqual([3, 4]);
});

describe("message", () => {
  test.each([
    ["padding: 6px", '"6px" in "padding" is off the 4px grid. Use 4px or 8px.'],
    ["padding: 1px", '"1px" in "padding" is off the 4px grid. Use 0px or 4px.'],
    ["margin-top: -6px", '"-6px" in "margin-top" is off the 4px grid. Use -8px or -4px.'],
    ["gap: 0.375rem", '"0.375rem" (6px) in "gap" is off the 4px grid. Use 0.25rem or 0.5rem.'],
  ])("%s", async (declaration, message) => {
    expect(messages(await lint(`a { ${declaration} }`))).toEqual([
      `${message} Source: 4pt grid (addmargins/spacing-grid)`,
    ]);
  });
});

describe("rootFontSize", () => {
  const options = { rootFontSize: 10 };

  test.each(["0.4rem", "0.8rem", "1.2rem", "2.8rem"])("accepts %s", async (value) => {
    expect(messages(await lint(`a { margin: ${value} }`, { options }))).toEqual([]);
  });

  test("names the neighbours in the project's rem", async () => {
    expect(messages(await lint("a { margin: 1rem }", { options }))).toEqual([
      '"1rem" (10px) in "margin" is off the 4px grid. Use 0.8rem or 1.2rem. Source: 4pt grid (addmargins/spacing-grid)',
    ]);
  });

  test("accepts the rounded values that a message suggests", async () => {
    const settings = { options: { rootFontSize: 18 } };
    const [message] = messages(await lint("a { margin: 0.3rem }", settings));
    expect(message).toContain("Use 0.2222rem or 0.4444rem.");
    expect(messages(await lint("a { margin: 0.2222rem 0.4444rem }", settings))).toEqual([]);
  });

  test.each([0, -16, "16px"])("rejects %j", async (rootFontSize) => {
    const { invalidOptionWarnings } = await lint("a { margin: 6px }", {
      options: { rootFontSize },
    });
    expect(invalidOptionWarnings).toHaveLength(1);
  });
});

describe("tokens", () => {
  const options = { tokens: ["/^--space-/", String.raw`/^\$gap-/`] };

  test("checks the variables that a pattern matches", async () => {
    const code =
      "$gap-s: 6px !default;\n:root { --space-8: 8px; --space-6:6px; --space-card: 0.375rem 1rem; --radius: 6px }";
    expect(reportedText(code, await lint(code, { options, scss: true }))).toEqual([
      "6px",
      "6px",
      "0.375rem",
    ]);
  });

  test("names the variable in the message", async () => {
    expect(messages(await lint(":root { --space-8: 6px }", { options }))).toEqual([
      '"6px" in "--space-8" is off the 4px grid. Use 4px or 8px. Source: 4pt grid (addmargins/spacing-grid)',
    ]);
  });

  test("applies a pattern to variables only", async () => {
    const code = "a { --spacing: 6px; letter-spacing: 6px; margin: 10px }";
    const result = await lint(code, { options: { tokens: "/spacing/" } });
    expect(reportedText(code, result)).toEqual(["6px", "10px"]);
  });

  test.each(["--space-", "--space-*", "^--space-", "/(/", "//", "/a/i", 8])(
    "rejects %j, which would match nothing",
    async (token) => {
      const { invalidOptionWarnings } = await lint("a { margin: 6px }", {
        options: { tokens: [token] },
      });
      expect(invalidOptionWarnings).toHaveLength(1);
    },
  );
});

test("does not look inside calc()", async () => {
  expect(messages(await lint("a { padding: calc(6px) }"))).toEqual([]);
});
