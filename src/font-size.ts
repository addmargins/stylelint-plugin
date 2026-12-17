import type { Declaration } from "postcss";
import type { Node } from "postcss-value-parser";

export const fontSizeProperty = /^font(?:-size)?$/i;
const rootSelector = /^(?:html|:root)[^\s>+~]*$/i;

type RootScope = "root" | "rootWithOthers" | "other";

export const rootScope = ({ parent }: Declaration): RootScope => {
  if (parent?.type !== "rule") {
    return "other";
  }
  const roots = parent.selectors.filter((selector) => rootSelector.test(selector)).length;
  if (roots === 0) {
    return "other";
  }
  return roots === parent.selectors.length ? "root" : "rootWithOthers";
};

export const setsRootFontSize = (declaration: Declaration): boolean =>
  rootScope(declaration) === "root";

export const beforeLineHeight = (nodes: ReadonlyArray<Node>): ReadonlyArray<Node> => {
  const slash = nodes.findIndex(({ type, value }) => type === "div" && value === "/");
  return slash === -1 ? nodes : nodes.slice(0, slash);
};
