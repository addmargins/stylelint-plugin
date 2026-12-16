import { describe, expect, test } from "vite-plus/test";
import { lintRule, messages, reportedText } from "./lint.ts";

const lint = lintRule("orientation");

describe("reports a quarter turn around z", () => {
  test.each([
    "rotate: 90deg",
    "rotate: -90deg",
    "rotate: 270deg",
    "rotate: 0.25turn",
    "rotate: 100grad",
    "rotate: 1.5708rad",
    "rotate: 1.57rad",
    "rotate: z 90deg",
    "rotate: 90deg z",
    "rotate: 0 0 1 90deg",
    "transform: rotate(90deg)",
    "transform: rotate(-0.75turn)",
    "transform: rotateZ(90deg)",
    "transform: rotate3d(0, 0, 1, 90deg)",
    "transform: translateX(10px) rotate(90deg)",
    "transform: matrix(0, 1, -1, 0, 0, 0)",
    "transform: matrix(0, -2, 2, 0, 10, 20)",
    "transform: matrix3d(0, -1, 0, 0, 1, 0, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1)",
  ])("%s", async (declaration) => {
    const code = `@media (orientation: portrait) { .page { ${declaration} } }`;
    expect(reportedText(code, await lint(code))).toEqual([declaration]);
  });
});

describe("accepts other transforms", () => {
  test.each([
    "rotate: none",
    "rotate: 0turn",
    "rotate: 45deg",
    "rotate: 180deg",
    "rotate: x 90deg",
    "rotate: 1 0 0 90deg",
    "rotate: 0 0 0 90deg",
    "rotate: var(--angle)",
    "transform: rotate(45deg)",
    "transform: rotate(180deg)",
    "transform: rotateZ(1turn)",
    "transform: rotateX(90deg)",
    "transform: rotate3d(0, 1, 0, 90deg)",
    "transform: skew(90deg)",
    "transform: matrix(1, -1.22465e-15, 1.22465e-15, 1, 0, 0)",
    "transform: matrix(-1, 0, 0, 1, 0, 0)",
    "transform: matrix(0.7071, 0.7071, -0.7071, 0.7071, 0, 0)",
    "transform: matrix3d(1, 0, 0, 0, 0, 0, 1, 0, 0, -1, 0, 0, 0, 0, 0, 1)",
    "transform: matrix3d(0, 0, -1, 0, 0, 1, 0, 0, 1, 0, 0, 0, 0, 0, 0, 1)",
    "transform: matrix(var(--a), 0, 1, 0, 0, 0)",
    "rotate: 89deg",
    "transform: rotate(91deg)",
    "transform: matrix()",
    "transform: rotate(var(--angle))",
    "--rotate: 90deg",
  ])("%s", async (declaration) => {
    expect(
      messages(await lint(`@media (orientation: portrait) { .page { ${declaration} } }`)),
    ).toEqual([]);
  });

  test("a preprocessor angle in SCSS", async () => {
    const code =
      "@media (orientation: portrait) { .a { rotate: $a; transform: rotate(#{$a}deg) } }";
    expect(messages(await lint(code, { scss: true }))).toEqual([]);
  });
});

describe("media queries", () => {
  test.each([
    "@media (orientation: landscape) { a { rotate: 90deg } }",
    "@media screen and (max-width: 600px) and (orientation:portrait) { a { rotate: 90deg } }",
    "@media (orientation: portrait) { @supports (rotate: 1deg) { a { rotate: 90deg } } }",
    "a { @media (orientation: portrait) { rotate: 90deg } }",
  ])("reports %s", async (code) => {
    expect(messages(await lint(code))).toHaveLength(1);
  });

  test.each([
    "a { rotate: 90deg }",
    "@media (min-width: 600px) { a { rotate: 90deg } }",
    "@media (orientation: portrait) { a { color: red } } a { rotate: 90deg }",
  ])("accepts %s", async (code) => {
    expect(messages(await lint(code))).toEqual([]);
  });
});

test("message", async () => {
  expect(messages(await lint("@media (orientation: portrait) { html { rotate: 90deg } }"))).toEqual(
    [
      '"rotate: 90deg" in "@media (orientation: portrait)" locks the content to one orientation. Remove the rotation. Source: WCAG 2.2 SC 1.3.4 (AA), ACT b33eff (addmargins/orientation)',
    ],
  );
});
