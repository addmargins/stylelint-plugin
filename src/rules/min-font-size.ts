import type { Declaration } from "postcss";
import type { Node } from "postcss-value-parser";
import {
  formatLength,
  inPx,
  parseLength,
  type RootFontSize,
  rootFontSizeOption,
  roundingTolerancePx,
} from "../length.ts";
import { defineRule } from "../rule.ts";
import { isLastInBlock, parseValue } from "../value.ts";

const minPx = 11;
const hiddenTextPx = 1;

const fontSizeProperty = /^font(?:-size)?$/i;
const rootSelector = /^(?:html|:root)[^\s>+~]*$/i;

const setsRootFontSize = ({ parent }: Declaration): boolean =>
  parent?.type === "rule" && parent.selectors.every((selector) => rootSelector.test(selector));

const beforeLineHeight = (nodes: ReadonlyArray<Node>): ReadonlyArray<Node> => {
  const slash = nodes.findIndex(({ type, value }) => type === "div" && value === "/");
  return slash === -1 ? nodes : nodes.slice(0, slash);
};

export default defineRule<RootFontSize>({
  name: "min-font-size",
  basis: {
    label: "Human Interface Guidelines",
    url: "https://developer.apple.com/design/human-interface-guidelines/typography#Ensuring-legibility",
  },
  options: rootFontSizeOption,
  check: (root, report, options) => {
    root.walkDecls(fontSizeProperty, (declaration) => {
      if (setsRootFontSize(declaration) || !isLastInBlock(declaration, fontSizeProperty)) {
        return;
      }

      const { prop } = declaration;
      const { nodes, valueIndex } = parseValue(declaration);

      for (const { sourceEndIndex, sourceIndex, type, value } of beforeLineHeight(nodes)) {
        const length = type === "word" && parseLength(value, options);
        if (!length || length.px <= hiddenTextPx || length.px > minPx - roundingTolerancePx) {
          continue;
        }

        report(
          declaration,
          `"${value}"${inPx(length)} in "${prop}" is smaller than 11px. Use ${formatLength(minPx, length)} or larger.`,
          { endIndex: valueIndex + sourceEndIndex, index: valueIndex + sourceIndex },
        );
      }
    });
  },
});
