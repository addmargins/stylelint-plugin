import { describe, expect, test } from "vite-plus/test";
import { lintRule, messages, reportedText } from "./lint.ts";

const lint = lintRule("no-transition-all");

describe("accepts", () => {
  test.each([
    "transition: opacity .2s",
    "transition: opacity .2s ease-in, transform 80ms cubic-bezier(0, 0, 1, 1) 1s",
    "transition: .2s ease opacity",
    "transition: --my-color 1s",
    "transition: display 1s allow-discrete",
    "transition: opacity var(--duration)",
    "transition: /* all */ opacity .2s",
    "transition: none",
    "transition: inherit",
    "transition: 0s",
    "transition: all 0s",
    "transition: all 0s ease 0s",
    "transition: 0ms ease",
    "transition: ease",
    "transition-property: opacity, transform",
    "transition-property: none",
    "transition-property: overlay",
  ])("%s", async (declaration) => {
    expect(messages(await lint(`a { ${declaration} }`))).toEqual([]);
  });
});

describe("reports all", () => {
  test.each([
    ["transition: all", ["all"]],
    ["transition: all .2s", ["all"]],
    ["transition: all 0s 1s", ["all"]],
    ["transition: .2s ease all", ["all"]],
    ["transition: all var(--duration)", ["all"]],
    ["transition: opacity .2s, all 1s", ["all"]],
    ["transition: all .2s, 80ms ease", ["all", "80ms ease"]],
    ["TRANSITION: ALL .2S", ["ALL"]],
    ["transition : /* all */ all/* all */ .2s", ["all"]],
    ["transition: all .2s !important", ["all"]],
    ["transition-property: all", ["all"]],
    ["transition-property: opacity, ALL", ["ALL"]],
  ])("%s", async (declaration, expected) => {
    const code = `a { ${declaration} }`;
    expect(reportedText(code, await lint(code))).toEqual(expected);
  });
});

describe("reports a layer that names no property", () => {
  test.each([
    ["transition: .2s", [".2s"]],
    ["transition: 80ms ease", ["80ms ease"]],
    ["transition: ease-out 80ms", ["ease-out 80ms"]],
    ["transition: 0s linear 1s", ["0s linear 1s"]],
    ["transition: .2s cubic-bezier(0, 0, 1, 1)", [".2s cubic-bezier(0, 0, 1, 1)"]],
    ["transition: .2s steps(4, end), opacity 1s", [".2s steps(4, end)"]],
    ["transition: .2s linear(0, .5 20%, 1)", [".2s linear(0, .5 20%, 1)"]],
    ["transition: .2s calc(var(--index) * 50ms)", [".2s calc(var(--index) * 50ms)"]],
    ["transition: calc(.2s * 2) ease", ["calc(.2s * 2) ease"]],
    ["transition: 1s allow-discrete", ["1s allow-discrete"]],
    ["transition: opacity 1s,\n    80ms\n    ease", ["80ms\n    ease"]],
    ["TRANSITION: .2S EASE-IN", [".2S EASE-IN"]],
    ["transition: /* fast */ 80ms /* out */ ease /* end */", ["80ms /* out */ ease"]],
    ["transition: 80ms ease !important", ["80ms ease"]],
  ])("%s", async (declaration, expected) => {
    const code = `a { ${declaration} }`;
    expect(reportedText(code, await lint(code))).toEqual(expected);
  });
});

test("reports in a nested rule", async () => {
  const code = "a { &:hover { transition: all .2s } @media print { transition: 1s } }";
  expect(reportedText(code, await lint(code))).toEqual(["all", "1s"]);
});

describe("ignores a value that the file does not decide", () => {
  test.each([
    "transition: var(--transition)",
    "transition: var(--duration) ease",
    "transition: var(--property) .2s ease",
    "transition: calc(var(--duration) * 2) ease",
    "transition: var(--transition, all .2s)",
    "transition: --transition(.2s) 1s",
    "transition-property: var(--properties)",
  ])("%s", async (declaration) => {
    expect(messages(await lint(`a { ${declaration} }`))).toEqual([]);
  });
});

test.each(["--transition", "-webkit-transition", "transition-duration", "animation"])(
  "ignores %s",
  async (property) => {
    expect(messages(await lint(`a { ${property}: all .2s }`))).toEqual([]);
  },
);

describe("judges the last declaration in a block", () => {
  test.each([
    "transition: .2s ease; transition-property: opacity, transform",
    "transition: all .2s; transition-property: opacity",
    "transition: all .2s; transition: opacity .2s",
    "transition: .2s; color: red; &:hover { color: blue } transition-property: color",
  ])("accepts %s", async (declarations) => {
    expect(messages(await lint(`a { ${declarations} }`))).toEqual([]);
  });

  test.each([
    ["transition-property: opacity; transition: .2s ease", [".2s ease"]],
    ["transition: opacity .2s; transition-property: all", ["all"]],
    ["transition: .2s ease; transition-duration: 1s", [".2s ease"]],
    ["transition: .2s ease; &:hover { transition-property: opacity }", [".2s ease"]],
  ])("reports %s", async (declarations, expected) => {
    const code = `a { ${declarations} }`;
    expect(reportedText(code, await lint(code))).toEqual(expected);
  });
});

describe("message", () => {
  test.each([
    [
      "transition: all .2s",
      '"all" in "transition" animates every property that changes. List the properties, such as opacity and transform.',
    ],
    [
      "transition-property: all",
      '"all" in "transition-property" animates every property that changes. List the properties, such as opacity and transform.',
    ],
    [
      "transition: 80ms ease",
      '"80ms ease" in "transition" names no property, so every property that changes animates. List the properties, such as opacity and transform.',
    ],
  ])("%s", async (declaration, message) => {
    expect(messages(await lint(`a { ${declaration} }`))).toEqual([
      `${message} Source: Web Interface Guidelines (addmargins/no-transition-all)`,
    ]);
  });
});
