import type { Node, WordNode } from "postcss-value-parser";
import {
  formatLength,
  inPx,
  parseLength,
  type RootFontSize,
  rootFontSizeOption,
  roundingTolerancePx,
} from "../length.ts";
import { defineRule } from "../rule.ts";
import { parseValue, splitOnCommas } from "../value.ts";

const gridPx = 4;

const spacingProperty =
  /^(?:margin|padding)(?:-|$)|^(?:grid-)?(?:row-|column-)?gap$|^border-spacing$/i;
const comparisonFunction = /^(?:min|max|clamp)$/i;
const arithmetic = /^[-+*/]$/;

const isArithmetic = (node: Node): boolean =>
  (node.type === "div" || node.type === "word") && arithmetic.test(node.value);

const standaloneWords = (nodes: ReadonlyArray<Node>): Array<WordNode> =>
  splitOnCommas(nodes)
    .filter((group) => !group.some(isArithmetic))
    .flat()
    .flatMap((node) => {
      if (node.type === "function") {
        return comparisonFunction.test(node.value) ? standaloneWords(node.nodes) : [];
      }
      return node.type === "word" ? [node] : [];
    });

export default defineRule<RootFontSize>({
  name: "spacing-grid",
  basis: {
    label: "4pt grid",
    url: "https://developer.android.com/design/ui/mobile/guides/layout-and-content/grids-and-units",
  },
  options: rootFontSizeOption,
  check: (root, report, options) => {
    root.walkDecls(spacingProperty, (declaration) => {
      const { prop } = declaration;
      const { nodes, valueIndex } = parseValue(declaration);

      for (const word of standaloneWords(nodes)) {
        const length = parseLength(word.value, options);
        if (!length) {
          continue;
        }

        const { px } = length;
        const isOnGrid = Math.abs(px - Math.round(px / gridPx) * gridPx) < roundingTolerancePx;
        if (isOnGrid) {
          continue;
        }

        const lower = formatLength(Math.floor(px / gridPx) * gridPx, length);
        const upper = formatLength(Math.ceil(px / gridPx) * gridPx, length);
        report(
          declaration,
          `"${word.value}"${inPx(length)} in "${prop}" is off the 4px grid. Use ${lower} or ${upper}.`,
          { endIndex: valueIndex + word.sourceEndIndex, index: valueIndex + word.sourceIndex },
        );
      }
    });
  },
});
