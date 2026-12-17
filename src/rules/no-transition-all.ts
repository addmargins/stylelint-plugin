import type { Declaration } from "postcss";
import valueParser, { type Node } from "postcss-value-parser";
import { defineRule } from "../rule.ts";
import { parseValue, splitOnCommas } from "../value.ts";

const transitionProperty = /^transition(?:-property)?$/i;
const easings = ["ease", "ease-in", "ease-in-out", "ease-out", "linear", "step-end", "step-start"];
const easingFunctions = ["cubic-bezier", "steps"];
const mathFunctions = ["calc", "clamp", "max", "min"];
const behaviors = ["allow-discrete", "normal"];
const notProperties = new Set([...easings, ...easingFunctions, ...mathFunctions, ...behaviors]);

const isTime = ({ type, value }: Node): boolean => {
  const dimension = type === "word" && valueParser.unit(value);
  return dimension && /^m?s$/i.test(dimension.unit);
};

const isNonZeroTime = (node: Node): boolean =>
  node.type === "function"
    ? node.nodes.some(isNonZeroTime)
    : isTime(node) && Number.parseFloat(node.value) !== 0;

const namesNoProperty = (node: Node): boolean =>
  isTime(node) || notProperties.has(node.value.toLowerCase());

const turnsOff = (layer: ReadonlyArray<Node>): boolean =>
  layer.some(isTime) && !layer.some(isNonZeroTime);

const isLastInBlock = (declaration: Declaration): boolean =>
  declaration.parent?.nodes.findLast(
    (node) => node.type === "decl" && transitionProperty.test(node.prop),
  ) === declaration;

export default defineRule({
  name: "no-transition-all",
  basis: {
    label: "Web Interface Guidelines",
    url: "https://vercel.com/design/guidelines#never-transition-all",
  },
  check: (root, report) => {
    root.walkDecls(transitionProperty, (declaration) => {
      if (!isLastInBlock(declaration)) {
        return;
      }

      const { prop } = declaration;
      const { nodes, source, valueIndex } = parseValue(declaration);

      const reportText = (first: Node, last: Node, problem: string): void => {
        const text = source.slice(first.sourceIndex, last.sourceEndIndex);
        report(
          declaration,
          `"${text}" in "${prop}" ${problem} List the properties, such as opacity and transform.`,
          { endIndex: valueIndex + last.sourceEndIndex, index: valueIndex + first.sourceIndex },
        );
      };

      for (const group of splitOnCommas(nodes)) {
        const layer = group.filter(({ type }) => type !== "space" && type !== "comment");
        if (turnsOff(layer)) {
          continue;
        }

        const all = layer.find(({ value }) => value.toLowerCase() === "all");
        const [first] = layer;
        const last = layer.at(-1);

        if (all) {
          reportText(all, all, "animates every property that changes.");
        } else if (first && last && layer.every(namesNoProperty) && layer.some(isNonZeroTime)) {
          reportText(first, last, "names no property, so every property that changes animates.");
        }
      }
    });
  },
});
