import { describe, expect, test } from "vite-plus/test";
import { lintRule, messages, reportedText } from "./lint.ts";

const lint = lintRule("contrast-minimum");

describe("reports colors below 3:1 at any size", () => {
  test.each([
    "color: #999; background: #fff",
    "color: #999; background-color: white",
    "background: rgb(255 255 255); color: hsl(0 0% 60%)",
    "color: oklch(70% 0 0); background: #fff",
    "color: #999; background: #fff; font-size: 40px",
    "color: #999; background: #fff; background-image: none",
    "color: #999; background: #fff; background-clip: padding-box",
    "color: #999 !important; color: #000; background: #fff",
    "color: #000; color: #999; background: #fff",
    "color: #999; background: #000; background-color: #fff",
    "color: #999; background: none; background-color: #fff",
    "color: #999; background: url(a.png); background: #fff",
  ])("%s", async (declarations) => {
    const code = `a { ${declarations} }`;
    const reported = reportedText(code, await lint(code));
    expect(reported).toHaveLength(1);
    expect(reported[0]).toMatch(/^color: (?:#999|hsl|oklch)/);
  });
});

describe("reports colors below 4.5:1 for normal-size text", () => {
  test.each([
    "font-size: 16px",
    "font-size: 1rem",
    "font-size: 12pt",
    "font-size: 18px; font-weight: bold",
    "font-size: 20px; font-weight: normal",
    "font-size: 20px; font-weight: 600",
    "font-size: 1.25rem; font-weight: 400",
    "font-size: 18.65px; font-weight: bold",
    "font-size: 23.99px; font-weight: 400",
    "font-size: 1.49rem; font-weight: 400",
  ])("%s", async (text) => {
    const code = `a { color: #777; background: #fff; ${text} }`;
    expect(messages(await lint(code))).toEqual([expect.stringContaining("at least 4.5:1")]);
  });
});

describe("accepts 3:1 when the text is large or its size is unknown", () => {
  test.each([
    "",
    "font-size: 24px; font-weight: 400",
    "font-size: 18pt",
    "font-size: 14pt; font-weight: bold",
    "font-size: 19px; font-weight: 700",
    "font-size: 20px",
    "font-size: 20px; font-weight: lighter",
    "font-size: 0.8em",
    "font-size: var(--small)",
    "font-size: 18.66px; font-weight: bold",
    "font-size: 1.5rem; font-weight: 400",
  ])("%s", async (text) => {
    expect(messages(await lint(`a { color: #777; background: #fff; ${text} }`))).toEqual([]);
  });
});

describe("accepts", () => {
  test.each([
    "color: #767676; background: #fff; font-size: 12px",
    "color: #999",
    "background: #999",
    "color: #999; color: #000; background: #fff",
    "color: #000 !important; color: #999; background: #fff",
    "color: #999; background: #fff; background: #000",
  ])("%s", async (declarations) => {
    expect(messages(await lint(`a { ${declarations} }`))).toEqual([]);
  });
});

describe("ignores colors that the block does not decide", () => {
  test.each([
    "color: rgb(153 153 153 / 90%); background: #fff",
    "color: #999; background: rgba(255, 255, 255, 0.9)",
    "color: #999; background: transparent",
    "color: #999; background: none",
    "color: var(--muted); background: #fff",
    "color: currentcolor; background: #fff",
    "color: #999; background: #fff url(a.png)",
    "color: #999; background: linear-gradient(#fff, #fff)",
    "color: #999; background: var(--icon) 50% / 2rem 2rem",
    "color: #999; background: #fff; background-image: url(a.png)",
    "color: #999; background: url(a.png) no-repeat; background-color: #fff",
    "color: #999; background-color: #fff !important; background: linear-gradient(#000, #000)",
    "color: #999; background: #fff; background-clip: text",
    "color: #999; background: #fff; -webkit-background-clip: text",
    "color: #999; background: #fff; -webkit-text-fill-color: #000",
    "color: #999; color: color-mix(in srgb, #999, #000); background: #fff",
  ])("%s", async (declarations) => {
    expect(messages(await lint(`a { ${declarations} }`))).toEqual([]);
  });

  test.each([
    "color: $muted; background: #fff",
    "color: #999; background: #{$surface}",
    "color: #999; background: surface(10px)",
  ])("%s in SCSS", async (declarations) => {
    expect(messages(await lint(`a { ${declarations} }`, { scss: true }))).toEqual([]);
  });
});

const faint = "{ color: #999; background: #fff }";

describe("inactive components", () => {
  test.each([
    `button:disabled ${faint}`,
    `.btn.is-disabled ${faint}`,
    `[aria-disabled="true"] ${faint}`,
    `.Btn--Disabled ${faint}`,
    `a:disabled, b.disabled ${faint}`,
    `.btn { &:disabled ${faint} }`,
    `.btn:disabled { .label ${faint} }`,
    `.btn:disabled { @media print ${faint} }`,
  ])("accepts %s", async (code) => {
    expect(messages(await lint(code))).toEqual([]);
  });

  test.each([
    `button:not(:disabled) ${faint}`,
    `button:not(:is(.a, .disabled)) ${faint}`,
    `button:disabled, button ${faint}`,
    `.btn:disabled { color: red } .btn ${faint}`,
    `.btn { &:hover ${faint} }`,
    `.btn:hover { @media print ${faint} }`,
  ])("reports %s", async (code) => {
    expect(messages(await lint(code))).toHaveLength(1);
  });
});

test("accepts 3:1 when the size is unknown, but never rounds a lower ratio up to it", async () => {
  expect(messages(await lint("a { color: #6d6d6d; background: #242424 }"))).toEqual([]);
  const [message] = messages(await lint("a { color: #666666; background: #1b1b1b }"));
  expect(message).toContain("2.99:1");
  expect(message).toContain("at least 3:1");
});

test("does not read the font shorthand", async () => {
  expect(messages(await lint("a { color: #777; background: #fff; font: 12px serif }"))).toEqual([]);
});

test("accepts a shape in one color across color spaces, but not a faint difference", async () => {
  expect(messages(await lint("a { color: #0b0c0c; background: rgb(11 12 12) }"))).toEqual([]);
  expect(messages(await lint("a { color: #0b0c0c; background: #0b0c0d }"))).toHaveLength(1);
  expect(messages(await lint("a { color: oklch(100% 0 0); background: #fff }"))).toEqual([]);
});

test("does not combine colors of different blocks", async () => {
  expect(messages(await lint("a { color: #999 } a { background: #fff }"))).toEqual([]);
  expect(messages(await lint("a { color: #999; &:hover { background: #fff } }"))).toEqual([]);
});

test("ignores keyframes", async () => {
  expect(messages(await lint(`@keyframes pulse { from ${faint} }`))).toEqual([]);
  expect(messages(await lint(`a { @keyframes pulse { from ${faint} } }`))).toEqual([]);
});

describe("message", () => {
  test.each([
    [
      "color: #777; background: #fff; font-size: 14px",
      '"#777" on "#fff" has a contrast of 4.47:1. Text of this size needs at least 4.5:1.',
    ],
    [
      "color: #999; background: #fff",
      '"#999" on "#fff" has a contrast of 2.84:1. Text of unknown size needs at least 3:1.',
    ],
    [
      "color: #999; background: #fff; font-size: 40px",
      '"#999" on "#fff" has a contrast of 2.84:1. Large text needs at least 3:1.',
    ],
    [
      "color: #999; background: #fff; font-size: 20px",
      '"#999" on "#fff" has a contrast of 2.84:1. Text of this size, if bold, needs at least 3:1.',
    ],
  ])("%s", async (declarations, message) => {
    expect(messages(await lint(`a { ${declarations} }`))).toEqual([
      `${message} Source: WCAG 2.2 SC 1.4.3 (AA) (addmargins/contrast-minimum)`,
    ]);
  });
});
