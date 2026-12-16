import { describe, expect, test } from "vite-plus/test";
import { lintRule, messages, reportedText } from "./lint.ts";

const lint = lintRule("resize-text");

describe("reports viewport units alone", () => {
  test.each([
    "1vw",
    "5VW",
    "4vh",
    "4vi",
    "4vb",
    "4vmin",
    "4vmax",
    "4svw",
    "4lvh",
    "4dvmin",
    "calc(2vw + 1vh)",
    "calc(100vw / 144)",
    "calc((1vw + 1vh) * 2)",
    "clamp(1vw, 2vw, 3vw)",
  ])("%s", async (value) => {
    const code = `.callout { font-size: ${value} }`;
    expect(reportedText(code, await lint(code))).toEqual([`font-size: ${value}`]);
  });
});

describe("accepts another length", () => {
  test.each([
    "0",
    "16px",
    "1rem",
    "120%",
    "large",
    "calc(1rem + 2vw)",
    "calc(0.5em + 2vw)",
    "calc(2vw + 4px)",
    "calc(100% + 2vw)",
    "calc(2vw + 1ch)",
    "clamp(1rem, 5vw, 3rem)",
    "calc(var(--step) * 1vw)",
    "var(--size, 5vw)",
  ])("%s", async (value) => {
    expect(messages(await lint(`.callout { font-size: ${value} }`))).toEqual([]);
  });

  test.each(["$size", "calc(1vw + #{$x})", "calc(1vw + $x)", "rem(5vw)"])(
    "%s in SCSS",
    async (value) => {
      expect(messages(await lint(`.a { font-size: ${value} }`, { scss: true }))).toEqual([]);
    },
  );
});

test("accepts viewport units in other properties", async () => {
  expect(messages(await lint("a { width: 5vw; --font-size: 5vw }"))).toEqual([]);
});

describe("media queries", () => {
  test.each([
    "(min-width: 600px)",
    "screen and (width >= 600px)",
    "(max-height: 400px)",
    "(min-aspect-ratio: 1/1)",
    "(orientation: landscape)",
  ])("accepts text adjusted in %s", async (query) => {
    expect(messages(await lint(`@media ${query} { a { font-size: 5vw } }`))).toEqual([]);
    expect(messages(await lint(`a { @media ${query} { b { font-size: 5vw } } }`))).toEqual([]);
  });

  test.each(["@media print", "@media (prefers-contrast: more)", "@supports (width: 1vw)"])(
    "reports text in %s",
    async (atRule) => {
      expect(messages(await lint(`${atRule} { a { font-size: 5vw } }`))).toHaveLength(1);
    },
  );
});

test("message", async () => {
  expect(messages(await lint("a { font-size: 5vw }"))).toEqual([
    '"5vw" sizes text in viewport units only, so zoom cannot enlarge it. Add a rem or em term, such as calc(1rem + 2vw). Source: WCAG 2.2 SC 1.4.4 (AA), F94 (addmargins/resize-text)',
  ]);
});

test("reports min() and max() of viewport units alone", async () => {
  for (const value of ["min(5vw, 5vh)", "max(4vw, 4vh)"]) {
    expect(messages(await lint(`a { font-size: ${value} }`))).toHaveLength(1);
  }
});

test("exempts only the declaration inside the media query", async () => {
  const code = "@media (min-width: 600px) { a { font-size: 5vw } }\nb { font-size: 5vw }";
  const { warnings } = await lint(code);
  expect(warnings.map(({ line }) => line)).toEqual([2]);
});

test("exempts a declaration directly inside a media query nested in a rule", async () => {
  expect(messages(await lint("a { @media (min-width: 600px) { font-size: 5vw } }"))).toEqual([]);
});
