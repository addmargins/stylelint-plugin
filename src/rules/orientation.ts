import valueParser, { type Node } from "postcss-value-parser";
import { defineRule } from "../rule.ts";

const orientationQuery = /\(\s*orientation\s*:\s*(?:portrait|landscape)\s*\)/i;
const rotationProperty = /^(?:rotate|transform)$/i;
const zRotationFunction = /^rotate(?:z|3d)?$/i;
const matrixFunction = /^matrix(?:3d)?$/i;
const zAxis = /^(?:z|0 0 (?!0$).+|)$/i;

const unitsPerTurn = new Map([
  ["deg", 360],
  ["grad", 400],
  ["rad", 2 * Math.PI],
  ["turn", 1],
]);
const roundingToleranceInTurns = 0.001;

const isQuarterTurn = (turns: number): boolean =>
  Math.abs((Math.abs(turns) % 0.5) - 0.25) < roundingToleranceInTurns;

const isQuarterTurnAroundZ = (nodes: ReadonlyArray<Node>): boolean => {
  const axis: Array<string> = [];
  let turns = 0;
  for (const { type, value } of nodes) {
    if (type !== "word") {
      continue;
    }
    const angle = valueParser.unit(value);
    const perTurn = angle && unitsPerTurn.get(angle.unit.toLowerCase());
    if (perTurn) {
      turns = Number(angle.number) / perTurn;
    } else {
      axis.push(value);
    }
  }
  return zAxis.test(axis.join(" ")) && isQuarterTurn(turns);
};

/** The first two arguments of a matrix are where it moves the x axis. */
const isQuarterTurnMatrix = (nodes: ReadonlyArray<Node>): boolean => {
  const [x, y] = nodes.flatMap(({ type, value }) =>
    type === "word" || type === "function" ? [Number(value)] : [],
  );
  return x !== undefined && y !== undefined && isQuarterTurn(Math.atan2(y, x) / (2 * Math.PI));
};

const hasQuarterTurn = (nodes: ReadonlyArray<Node>): boolean =>
  isQuarterTurnAroundZ(nodes) ||
  nodes.some(
    (node) =>
      node.type === "function" &&
      ((zRotationFunction.test(node.value) && isQuarterTurnAroundZ(node.nodes)) ||
        (matrixFunction.test(node.value) && isQuarterTurnMatrix(node.nodes))),
  );

export default defineRule({
  name: "orientation",
  basis: {
    label: "WCAG 2.2 SC 1.3.4 (AA), ACT b33eff",
    url: "https://www.w3.org/WAI/standards-guidelines/act/rules/b33eff/",
  },
  check: (root, report) => {
    root.walkAtRules(/^media$/i, (media) => {
      if (!orientationQuery.test(media.params)) {
        return;
      }
      media.walkDecls(rotationProperty, (declaration) => {
        const { prop, value } = declaration;
        if (hasQuarterTurn(valueParser(value).nodes)) {
          report(
            declaration,
            `"${prop}: ${value}" in "@media ${media.params}" locks the content to one orientation. Remove the rotation.`,
          );
        }
      });
    });
  },
});
