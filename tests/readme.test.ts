import { readFileSync } from "node:fs";
import { expect, test } from "vite-plus/test";
import plugins from "../src/index.ts";
import { lintRule, messages } from "./lint.ts";

const readme = readFileSync(new URL("../README.md", import.meta.url), "utf8");

const sources = readme
  .split("\n")
  .map((line) => line.split("|").map((cell) => cell.trim()))
  .flatMap(([, rule, , , source]): Array<[string, string]> => {
    const name = /^`(addmargins\/[\w-]+)`$/.exec(rule ?? "")?.[1];
    return name && source ? [[name, source]] : [];
  });

test("the README table lists every rule with its source and nothing else", () => {
  expect(Object.fromEntries(sources)).toEqual(
    Object.fromEntries(
      plugins.map(({ rule, ruleName }) => [
        ruleName,
        `[${rule.meta.basis.label}](${rule.meta.basis.url})`,
      ]),
    ),
  );
});

const limits = /^## What the rules do not check$(.*?)^## /ms.exec(readme)?.[1] ?? "";

test.each([
  [
    "contrast-minimum",
    "It does not read the `font` shorthand",
    "a { color: #777; background: #fff; font: 12px serif }",
  ],
  [
    "focus-visible",
    "Ignores `@media` conditions.",
    ".a:focus { outline: none; @media print { outline: 1px solid } }",
  ],
])("%s accepts what the README says it does not check: %s", async (rule, claim, code) => {
  expect(limits).toContain(claim);
  expect(messages(await lintRule(rule)(code))).toEqual([]);
});

/** Media Queries Level 5, without the deprecated `device-*` features. */
const mediaFeatures = [
  "any-hover",
  "any-pointer",
  "aspect-ratio",
  "color",
  "color-gamut",
  "color-index",
  "display-mode",
  "dynamic-range",
  "environment-blending",
  "forced-colors",
  "grid",
  "height",
  "horizontal-viewport-segments",
  "hover",
  "inverted-colors",
  "monochrome",
  "nav-controls",
  "orientation",
  "overflow-block",
  "overflow-inline",
  "pointer",
  "prefers-color-scheme",
  "prefers-contrast",
  "prefers-reduced-data",
  "prefers-reduced-motion",
  "prefers-reduced-transparency",
  "resolution",
  "scan",
  "scripting",
  "update",
  "vertical-viewport-segments",
  "video-color-gamut",
  "video-dynamic-range",
  "width",
];

test("the README names each media feature in which resize-text skips font-size", async () => {
  const lint = lintRule("resize-text");
  const skipped = await Promise.all(
    mediaFeatures.map(
      async (feature) =>
        messages(await lint(`@media (${feature}) { a { font-size: 5vw } }`)).length === 0,
    ),
  );
  const line = limits.split("\n").find((text) => text.startsWith("- **`resize-text`**")) ?? "";
  expect(mediaFeatures.filter((feature) => line.includes(`\`${feature}\``))).toEqual(
    mediaFeatures.filter((_, index) => skipped[index]),
  );
});
