import { describe, expect, test } from "vite-plus/test";
import { lintRule, messages, reportedText } from "./lint.ts";

const lint = lintRule("focus-visible");

const accepts = async (code: string) => {
  expect(messages(await lint(code))).toEqual([]);
};

const reports = async (code: string, declarations: Array<string>) => {
  expect(reportedText(code, await lint(code))).toEqual(declarations);
};

const message = (selector: string): string =>
  `"${selector}" removes the focus outline and shows focus in no other way. Keep the outline, or add a visible style such as box-shadow. Source: WCAG 2.2 SC 2.4.7 (AA), F78 (addmargins/focus-visible)`;

describe("reports a focus style that removes the outline", () => {
  test.each([
    "outline: none",
    "outline: 0",
    "outline: 0px",
    "outline: none !important",
    "outline: 0 solid red",
    "outline: 2px solid transparent",
    "outline: initial",
    "outline: unset",
    "outline-style: none",
    "outline-width: 0",
    "outline-color: transparent",
  ])("%s", async (declaration) => {
    await reports(`.a:focus { ${declaration} }`, [declaration]);
    await reports(`.a { &:focus-visible { ${declaration} } }`, [declaration]);
  });

  test.each([
    "outline: 2px solid red",
    "outline: 2px solid rgb(0 0 0)",
    "outline: auto",
    "outline: var(--ring)",
    "outline: revert",
    "outline-color: red",
    "outline-offset: 0",
    "outline-style: dotted",
  ])("but not %s", async (declaration) => {
    await accepts(`.a:focus { ${declaration} }`);
  });

  test("when the removal is the last or the important outline", async () => {
    await reports(".a:focus { outline: 1px solid; outline: none }", ["outline: none"]);
    await accepts(".a:focus { outline: none; outline: 1px solid }");
    await reports(".a:focus { outline: none !important; outline: 1px solid }", [
      "outline: none !important",
    ]);
  });

  test.each([
    ["outline-width: 0; outline-style: solid", "outline-width: 0"],
    ["outline: 2px solid; outline-color: transparent", "outline-color: transparent"],
    ["outline: 0; outline-style: solid", "outline: 0"],
    ["outline: none; outline-color: red", "outline: none"],
  ])("when one longhand of %s hides it", async (declarations, removal) => {
    await reports(`.a:focus { ${declarations} }`, [removal]);
  });

  test.each([
    "outline: none; outline-style: solid",
    "outline-color: transparent; outline: 2px solid",
  ])("but not when a later declaration restores it, as in %s", async (declarations) => {
    await accepts(`.a:focus { ${declarations} }`);
  });

  test.each([
    ["outline: var(--ring) solid blue", "--ring: 0"],
    ["outline-style: var(--ring)", "--ring: none"],
    ["outline: 2px solid var(--ring)", "--ring: transparent"],
  ])("when %s reads %s", async (outline, removal) => {
    await reports(`.l { ${outline} } .l:focus-visible { ${removal} }`, [removal]);
  });

  test("but not a custom property that no outline reads", async () => {
    await accepts(".l { box-shadow: 0 0 0 var(--ring) blue } .l:focus-visible { --ring: 0 }");
  });
});

describe("selectors", () => {
  test.each([
    ":focus",
    ".form-control-plaintext:focus",
    ".a:hover:focus",
    ".a .b:focus",
    ".a, .b:focus",
    ".a:focus:not(.b)",
    '[tabindex="0"]:focus',
    '[tabindex="-1"] .a:focus',
  ])("reports %s", async (selector) => {
    await reports(`${selector} { outline: none }`, ["outline: none"]);
  });

  test.each([
    ".a",
    ".a:hover",
    ".a:focus-within",
    ".a:focus .b",
    ".a:focus::before",
    ".a:not(:focus)",
    ".a:focus:not(:focus-visible)",
    String.raw`.focus\:a`,
    '[tabindex="-1"]:focus',
    "main[tabindex='-1']:focus-visible",
    "dialog:focus",
    "dialog:where(:focus-visible):focus",
  ])("accepts %s", async (selector) => {
    await accepts(`${selector} { outline: none }`);
  });
});

describe("another style in the same block", () => {
  test.each([
    "box-shadow: 0 0 0 2px blue",
    "border-color: var(--accent)",
    "border-bottom: 2px solid",
    "background: #eee",
    "background-color: Highlight",
    "color: red",
    "text-decoration: underline",
    "text-shadow: 0 0 1px",
    "fill: red",
    "stroke-width: 2px",
    "filter: brightness(0.9)",
    "opacity: 0.8",
    "transform: scale(1.1)",
    "scale: 1.1",
    "translate: 0 1px",
    "font-weight: bold",
    "--ring: 2px",
  ])("accepts %s", async (declaration) => {
    await accepts(`.a:focus { outline: none; ${declaration} }`);
  });

  test.each([
    "box-shadow: none",
    "border: 0",
    "border-width: 0px",
    "background: transparent",
    "color: inherit",
    "color: unset",
    "text-decoration: initial",
    "--ring: none",
    "cursor: pointer",
    "outline-offset: 2px",
  ])("does not count %s", async (declaration) => {
    await reports(`.a:focus { outline: none; ${declaration} }`, ["outline: none"]);
  });
});

describe("another rule in the file", () => {
  test.each([
    ".checkbox, .switch { &:focus-visible { outline: none; } &:focus-visible::before { outline: 2px solid var(--color-focus); } }",
    ".search-input:focus-within { border-color: var(--accent); } .search-input input:focus-visible { outline: none; }",
    ":focus { outline: none; } :focus-visible { outline: 2px dotted #333; }",
    ".a:focus { outline: none } .a:focus-visible { outline: 1px solid }",
    ".a:focus-visible { outline: 1px solid !important } .a:focus { outline: none }",
    ".a:focus { outline: none } .a:focus { box-shadow: 0 0 2px }",
    "input:focus { outline: none } input:focus + .box { border-color: red }",
    'input[type="radio"]:focus { outline: none } input[type=radio]:focus-visible { color: red }',
    ":is(h1, h2):focus { outline: none } :is(h1, h2):focus-visible { color: red }",
    ".a :focus { outline: none } .a :focus-visible { outline: 1px solid }",
    ".a:focus { outline: none; @media (forced-colors: active) { outline: 1px solid } }",
    ".form .field.large input:focus { outline: none } .field:focus-within { color: red }",
    ".field input:focus-visible { outline: none } .field:has(:focus-visible) { outline: 1px solid }",
    "a.btn:focus { outline: none } .btn:focus { box-shadow: 0 0 2px }",
    ".a:focus { outline: none } :focus-visible { color: red }",
    ".a:focus { outline: none } *:focus-visible::after { outline: 1px solid }",
    ".a:focus { outline: none } :is(.a, .b):focus-visible { outline: 1px solid }",
    "input:focus { outline: none } :is(input, select):focus + .box { color: red }",
    ".a:focus { outline: none } .a:is(:focus-visible, .open) { color: red }",
    ".a .b.c:focus { outline: none } .a .b:focus { color: red }",
    ".a:focus { outline: none } .a:focus-within { color: red }",
    ".a + :focus { outline: none } .a + :focus-visible { outline: 1px solid }",
    ".field input:focus { outline: none } .field:has(input:focus) { outline: 1px solid }",
    ".field input:focus { outline: none } .field:focus-within , .b { color: red }",
    ".field input:focus { outline: none } .field:focus-within\n, .b { color: red }",
    '.p:focus-visible[aria-activedescendant] { outline: none } .p:focus-visible [data-active-item="true"] { outline: 2px solid blue }',
    ".btn { &:has(input[type=radio], input[type=checkbox]) { :is(input[type=radio], input[type=checkbox]) { &:focus-visible { outline: none } } } &:has(input:focus-visible) { outline: 2px solid } }",
  ])("accepts %s", async (code) => {
    await accepts(code);
  });

  test.each([
    [
      "another element",
      ".form-control-plaintext:focus { outline: 0 } .form-control:focus { color: red }",
    ],
    ["an outline that loses", ".a.b:focus { outline: 0 } .a:focus-visible { outline: 1px solid }"],
    ["a global outline", ".a:focus { outline: 0 } :focus-visible { outline: 1px solid }"],
    ["a global outline before", ":focus-visible { outline: 1px solid } .a:focus { outline: 0 }"],
    [
      "an outline before a removal as specific",
      ".a:focus-visible { outline: 1px solid } .a:focus { outline: 0 }",
    ],
    [
      "a global outline before a global removal",
      ":focus-visible { outline: 2px dotted #333 } :focus { outline: 0 }",
    ],
    ["a focused child", ".a:focus { outline: 0 } .a .b:focus { color: red }"],
    ["a focused sibling", ".a:focus { outline: 0 } .b:focus ~ .a { color: red }"],
    ["an excluded element", ".a.b:focus { outline: 0 } .a:focus:not(.b) { color: red }"],
    ["a global rule that excludes it", ".a:focus { outline: 0 } :focus:not(.a) { color: red }"],
    ["any element in another place", ".a:focus { outline: 0 } .b :focus { color: red }"],
    ["a parent selector of a mixin", ".a:focus { outline: 0 } &:focus { color: red }"],
    ["one of two elements", ":is(h1, h2):focus { outline: 0 } h1:focus { color: red }"],
    ["part of the list", ".a:focus, .b:focus { outline: 0 } .a:focus-visible { color: red }"],
    ["a style without focus", ".a:focus { outline: 0 } .a:hover { color: red }"],
    ["a negated focus", ".a:focus { outline: 0 } .a:not(:focus) { color: red }"],
    ["a negated name", ".a:focus { outline: 0 } .b:focus:not(.a) { color: red }"],
    ["pointer focus", ".a:focus { outline: 0 } .a:focus:not(:focus-visible) { color: red }"],
    ["another removal", ".a:focus { outline: 0 } .a:focus-visible { box-shadow: none }"],
    ["one element for a bare focus", ":focus { outline: 0 } .a:focus { color: red }"],
    ["one option of :is()", ".b:focus { outline: 0 } :is(.a, .b.c):focus-visible { color: red }"],
    [
      "one state",
      ".a:focus-visible { outline: 0 } .a.is-open:focus-visible { box-shadow: 0 0 2px }",
    ],
    [
      "an outline in one state",
      ".a:focus { outline: 0 } .a.focused:focus-visible { outline: 1px solid }",
    ],
    ["a narrower element", "a:focus { outline: 0 } a:focus:not(.plain) { color: red }"],
    ["another ancestor", ".h a:focus { outline: 0 } .s a:focus { background-color: red }"],
    [
      "an ancestor it may lack",
      ".a:focus { outline: 0 } .b .a:focus-visible { box-shadow: 0 0 2px }",
    ],
    [
      "a container it may lack",
      ".toolbar:has(.toolbar-input:focus-visible) { outline: 2px solid } .toolbar-input:focus-visible { outline: 0 }",
    ],
    ["a pseudo-element", ".x:focus { outline: 0 } .x:focus::placeholder { color: red }"],
    [
      "a pseudo-element in another place",
      ".x:focus { outline: 0 } .f > .x:focus::placeholder { color: red }",
    ],
    [
      "a container of other elements",
      ".a input:focus { outline: 0 } .b:focus-within { top: 0; color: red }",
    ],
    [
      "another container that has focus in it",
      ".a input:focus { outline: 0 } .b:has(:focus-visible) { color: red }",
    ],
    [
      "a sibling with focus within",
      ".a + input:focus { outline: 0 } .a:focus-within { color: red }",
    ],
    [
      "a general sibling with focus within",
      ".a ~ input:focus { outline: 0 } .a:focus-within { color: red }",
    ],
    ["keyframes", ".a:focus { outline: 0 } @keyframes x { from { color: red } }"],
  ])("does not count %s", async (_reason, code) => {
    await reports(code, ["outline: 0"]);
  });

  test("does not count an outline that an important removal beats", async () => {
    await reports(".a:focus { outline: 0 !important } .a:focus-visible { outline: 1px solid }", [
      "outline: 0 !important",
    ]);
  });
});

describe("a mixin, whose styles the file does not show", () => {
  test.each([
    ".a:focus { outline: none; @include ring; }",
    ".a:focus { @include ring($color: red); outline: none }",
    ".a:focus { outline: none; @apply ring-2 ring-blue-500; }",
    ".a:focus { outline: none; @extend %ring; }",
    ".a:focus { outline: none } .a:focus-visible { @include ring; }",
    ".a { &:focus { outline: none } &:focus-visible { @apply ring-2; } }",
    ".a:focus { outline: none; @media (min-width: 1px) { @include ring; } }",
  ])("accepts %s", async (code) => {
    expect(messages(await lint(code, { scss: true }))).toEqual([]);
  });

  test.each([
    ".a:focus { outline: none } .b:focus { @include ring; }",
    ".a:focus { outline: none } .a:hover { @include ring; }",
    ".a { @include ring; &:focus { outline: none } }",
    "@include ring; .a:focus { outline: none }",
    ".a:focus { outline: none; @include dark { margin: 0 } }",
  ])("reports %s", async (code) => {
    expect(messages(await lint(code, { scss: true }))).toEqual([message(".a:focus")]);
  });
});

test("reports each rule that removes the outline", async () => {
  await reports(".a:focus { outline: none } .b:focus { outline: 0 }", [
    "outline: none",
    "outline: 0",
  ]);
});

test.each([
  ["%placeholder:focus { outline: none }", ["%placeholder:focus"]],
  [
    ".a { #{$self}:focus { outline: none } &__b:focus { outline: none } }",
    [".a #{$self}:focus", ".a__b:focus"],
  ],
  [".a { &-b:focus { outline: none } } .a-b:focus-visible { color: red }", []],
  ["// c\n.a, // c\n.b:focus { outline: none; // c\n margin: { top: 4px } }", [".b:focus"]],
  [".a-#{$x}:focus, .#{$y} { outline: none }", [".a-#{$x}:focus"]],
  ["#{$a, $b}:focus { outline: none }", ["$b}:focus"]],
  ["outline: none; @include x { &:focus { outline: none } }", ["&:focus"]],
  [".a:focus { outline: $none }", []],
  [
    '.p { &:focus-visible { &[aria-activedescendant] { outline: none } [data-active-item="true"] { outline: 2px solid } } }',
    [],
  ],
])("reads %j in SCSS", async (code, selectors) => {
  expect(messages(await lint(code, { scss: true }))).toEqual(selectors.map(message));
});

describe("message", () => {
  test.each([
    [".card:focus { outline: none }", ".card:focus"],
    [".card { &:focus { outline: none } }", ".card:focus"],
    [".card { .b,\n  .c:focus { outline: none } }", ".card .c:focus"],
    [".a, .b { .card &:focus { outline: none } }", ".card .a:focus"],
  ])("%s", async (code, selector) => {
    expect(messages(await lint(code))).toEqual([message(selector)]);
  });
});

test("reads a zero outline in any unit as removed", async () => {
  for (const zero of ["0px", "0.0", "0em"]) {
    expect(messages(await lint(`.a:focus { outline: ${zero} }`))).toHaveLength(1);
  }
});
