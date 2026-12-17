import type { Declaration } from "postcss";
import type { Node } from "postcss-value-parser";

export const fontSizeProperty = /^font(?:-size)?$/i;
const rootSelector = /^(?:html|:root)[^\s>+~]*$/i;

export const setsRootFontSize = ({ parent }: Declaration): boolean =>
  parent?.type === "rule" && parent.selectors.every((selector) => rootSelector.test(selector));

export const beforeLineHeight = (nodes: ReadonlyArray<Node>): ReadonlyArray<Node> => {
  const slash = nodes.findIndex(({ type, value }) => type === "div" && value === "/");
  return slash === -1 ? nodes : nodes.slice(0, slash);
};
