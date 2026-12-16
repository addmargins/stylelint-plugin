import { parse, wcagContrast, type Color } from "culori";
import type { Selector } from "postcss-selector-parser";
import valueParser from "postcss-value-parser";
import { defineRule } from "../rule.ts";
import {
  styleBlocks,
  winningDeclaration,
  withoutNegations,
  type StyleBlock,
} from "../selectors.ts";

const normalTextMinimum = 4.5;
const largeTextMinimum = 3;
const largeTextPx = 24;
const largeBoldTextPx = 18.66;
const boldWeight = 700;
const sameColorTolerance = 1e-6;

const pxPerUnit = new Map([
  ["px", 1],
  ["pt", 4 / 3],
  ["rem", 16],
]);

const otherPaint: ReadonlyArray<{ readonly property: RegExp; readonly value: RegExp }> = [
  { property: /^background-image$/i, value: /^(?!none$)/i },
  { property: /^(?:-webkit-)?background-clip$/i, value: /\btext\b/i },
  { property: /^-webkit-text-fill-color$/i, value: /./ },
];

const isInactive = (selector: Selector): boolean =>
  /disabled/i.test(String(withoutNegations(selector)));

const parseColor = (value: string): Color | undefined => {
  try {
    return parse(value.trim());
  } catch {
    // culori throws on some values that are not colors, such as `var(--icon) 50% / 2rem`.
    return undefined;
  }
};

const opaqueColor = (value: string): Color | undefined => {
  const color = parseColor(value);
  return (color?.alpha ?? 1) === 1 ? color : undefined;
};

const hasOtherPaint = (block: StyleBlock): boolean => {
  // Its image stays when a separate `background-color` wins.
  const shorthand = winningDeclaration(block, /^background$/i)?.value ?? "none";
  return (
    (shorthand !== "none" && !parseColor(shorthand)) ||
    block.declarations.some(({ prop, value }) =>
      otherPaint.some((paint) => paint.property.test(prop) && paint.value.test(value)),
    )
  );
};

interface Requirement {
  readonly minimum: number;
  readonly text: string;
}

const normalText: Requirement = { minimum: normalTextMinimum, text: "Text of this size" };
const largeText: Requirement = { minimum: largeTextMinimum, text: "Large text" };
const unknownSize: Requirement = { minimum: largeTextMinimum, text: "Text of unknown size" };
const unknownWeight: Requirement = {
  minimum: largeTextMinimum,
  text: "Text of this size, if bold,",
};

const requirementOfWeight = (block: StyleBlock): Requirement => {
  const weight = winningDeclaration(block, /^font(?:-weight)?$/i)?.value.toLowerCase();
  if (weight === undefined) {
    return unknownWeight;
  }
  if (weight === "normal" || Number(weight) < boldWeight) {
    return normalText;
  }
  return weight === "bold" || weight === "bolder" || Number(weight) >= boldWeight
    ? largeText
    : unknownWeight;
};

const requirementOf = (block: StyleBlock): Requirement => {
  const size = valueParser.unit(winningDeclaration(block, /^font(?:-size)?$/i)?.value ?? "");
  const factor = size && pxPerUnit.get(size.unit.toLowerCase());
  if (!factor) {
    return unknownSize;
  }
  const px = Number(size.number) * factor;
  if (px < largeBoldTextPx) {
    return normalText;
  }
  return px >= largeTextPx ? largeText : requirementOfWeight(block);
};

export default defineRule({
  name: "contrast-minimum",
  basis: {
    label: "WCAG 2.2 SC 1.4.3 (AA)",
    url: "https://www.w3.org/WAI/WCAG22/Understanding/contrast-minimum",
  },
  check: (root, report) => {
    for (const block of styleBlocks(root)) {
      const foreground = winningDeclaration(block, /^color$/i);
      const background = winningDeclaration(block, /^background(?:-color)?$/i);
      if (!foreground || !background || hasOtherPaint(block) || block.selectors.every(isInactive)) {
        continue;
      }

      const textColor = opaqueColor(foreground.value);
      const backgroundColor = opaqueColor(background.value);
      if (!textColor || !backgroundColor) {
        continue;
      }

      const ratio = wcagContrast(textColor, backgroundColor);
      // Text in the color of its background is a shape. SC 1.4.3 exempts text that nobody can see.
      if (ratio - 1 < sameColorTolerance) {
        continue;
      }

      const { minimum, text } = requirementOf(block);
      if (ratio < minimum) {
        const flooredRatio = (Math.floor(ratio * 100) / 100).toFixed(2);
        report(
          foreground,
          `"${foreground.value}" on "${background.value}" has a contrast of ${flooredRatio}:1. ${text} needs at least ${minimum}:1.`,
        );
      }
    }
  },
});
