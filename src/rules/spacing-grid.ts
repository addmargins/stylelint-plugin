import valueParser, { type Node, type WordNode } from "postcss-value-parser";
import { defineRule } from "../rule.ts";

const gridPx = 4;
const defaultRootFontSize = 16;
const roundingTolerancePx = 0.01;

const spacingProperty =
  /^(?:margin|padding)(?:-|$)|^(?:grid-)?(?:row-|column-)?gap$|^border-spacing$/i;
const variable = /^(?:--|\$)/;
const comparisonFunction = /^(?:min|max|clamp)$/i;
const arithmetic = /^[-+*/%]$/;

const isArithmetic = (node: Node): boolean =>
  (node.type === "div" || node.type === "word") && arithmetic.test(node.value);

const splitArguments = (nodes: ReadonlyArray<Node>): Array<Array<Node>> => {
  const groups: Array<Array<Node>> = [[]];
  for (const node of nodes) {
    if (node.type === "div" && node.value === ",") {
      groups.push([]);
    } else {
      groups.at(-1)?.push(node);
    }
  }
  return groups;
};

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

const parsePattern = (value: unknown): RegExp | undefined => {
  const [, source] = (typeof value === "string" && /^\/(.+)\/$/.exec(value)) || [];
  try {
    return source === undefined ? undefined : new RegExp(source);
  } catch {
    return undefined;
  }
};

const round = (value: number): number => Number(value.toFixed(4));

export default defineRule<{ rootFontSize: number; tokens: string | ReadonlyArray<string> }>({
  name: "spacing-grid",
  basis: {
    label: "4pt grid",
    url: "https://developer.android.com/design/ui/mobile/guides/layout-and-content/grids-and-units",
  },
  options: {
    rootFontSize: [(value) => typeof value === "number" && value > 0],
    tokens: [(value) => parsePattern(value) !== undefined],
  },
  check: (root, report, { rootFontSize = defaultRootFontSize, tokens = [] }) => {
    const pxPerUnit = new Map([
      ["px", 1],
      ["rem", rootFontSize],
    ]);

    const tokenPatterns = [tokens].flat().flatMap((token) => parsePattern(token) ?? []);
    const isToken = (prop: string): boolean =>
      variable.test(prop) && tokenPatterns.some((pattern) => pattern.test(prop));

    root.walkDecls((declaration) => {
      const { prop, raws, value } = declaration;
      if (!spacingProperty.test(prop) && !isToken(prop)) {
        return;
      }

      const valueIndex = prop.length + (raws.between ?? "").length;

      for (const word of standaloneWords(valueParser(raws.value?.raw ?? value).nodes)) {
        const dimension = valueParser.unit(word.value);
        const unit = dimension && dimension.unit.toLowerCase();
        const factor = unit && pxPerUnit.get(unit);
        if (!factor) {
          continue;
        }

        const px = Number(dimension.number) * factor;
        const isOnGrid = Math.abs(px - Math.round(px / gridPx) * gridPx) < roundingTolerancePx;
        if (isOnGrid) {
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
