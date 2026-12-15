import valueParser, { type Node, type WordNode } from "postcss-value-parser";
import { defineRule } from "../rule.ts";

const gridPx = 4;
const defaultRootFontSize = 16;
// Absorbs float error in rem and the rounding of the suggested values.
const tolerancePx = 0.01;

const spacingProperty = /^(?:scroll-)?(?:margin|padding)(?:-|$)|^(?:grid-)?(?:row-|column-)?gap$/i;
const comparisonFunction = /^(?:min|max|clamp)$/i;
const arithmetic = /^[-+*%]$/;

const isArgumentSeparator = (node: Node): boolean => node.type === "div" && node.value === ",";

const isArithmetic = (node: Node): boolean =>
  (node.type === "div" && node.value === "/") ||
  (node.type === "word" && arithmetic.test(node.value));

const splitArguments = (nodes: ReadonlyArray<Node>): Array<Array<Node>> => {
  const groups: Array<Array<Node>> = [[]];
  for (const node of nodes) {
    if (isArgumentSeparator(node)) {
      groups.push([]);
    } else {
      groups.at(-1)?.push(node);
    }
  }
  return groups;
};

/** Words that are a whole spacing value, not an operand of an expression. */
const standaloneWords = (nodes: ReadonlyArray<Node>): Array<WordNode> =>
  splitArguments(nodes)
    .filter((group) => !group.some(isArithmetic))
    .flat()
    .flatMap((node) => {
      if (node.type === "function") {
        return comparisonFunction.test(node.value) ? standaloneWords(node.nodes) : [];
      }
      return node.type === "word" ? [node] : [];
    });

const round = (value: number): number => Number(value.toFixed(4));

export default defineRule<{ rootFontSize: number }>({
  name: "spacing-grid",
  basis: {
    label: "4pt grid",
    url: "https://developer.android.com/design/ui/mobile/guides/layout-and-content/grids-and-units",
  },
  options: {
    rootFontSize: [(value) => typeof value === "number" && value > 0],
  },
  check: (root, report, { rootFontSize = defaultRootFontSize }) => {
    const pxPerUnit = new Map([
      ["px", 1],
      ["rem", rootFontSize],
    ]);

    root.walkDecls(spacingProperty, (declaration) => {
      const { prop, raws, value } = declaration;
      const valueIndex = prop.length + (raws.between ?? "").length;

      for (const word of standaloneWords(valueParser(raws.value?.raw ?? value).nodes)) {
        const dimension = valueParser.unit(word.value);
        const unit = dimension ? dimension.unit.toLowerCase() : "";
        const factor = pxPerUnit.get(unit);
        if (!dimension || factor === undefined) {
          continue;
        }

        const px = Number(dimension.number) * factor;
        const isOnGrid = Math.abs(px - Math.round(px / gridPx) * gridPx) < tolerancePx;
        // -1px overlaps a 1px border or hides content visually; it is not a gap.
        const isOverlap = Math.abs(px + 1) < tolerancePx;
        if (isOnGrid || isOverlap) {
          continue;
        }

        const inPx = unit === "px" ? "" : ` (${round(px)}px)`;
        const lower = round((Math.floor(px / gridPx) * gridPx) / factor);
        const upper = round((Math.ceil(px / gridPx) * gridPx) / factor);
        report(
          declaration,
          `"${word.value}"${inPx} in "${prop}" is off the 4px grid. Use ${lower}${unit} or ${upper}${unit}.`,
          { endIndex: valueIndex + word.sourceEndIndex, index: valueIndex + word.sourceIndex },
        );
      }
    });
  },
});
