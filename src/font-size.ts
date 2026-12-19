import type { Declaration } from "postcss";
import type { Node } from "postcss-value-parser";
import { type RootFontSize, rootFontSizeOption } from "./length.ts";

export const fontSizeProperty = /^font(?:-size)?$/i;
const rootSelector = /^(?:html|:root)[^\s>+~]*$/i;

type RootScope = "root" | "rootWithOthers" | "other";

export const rootScope = ({ parent, prop }: Declaration): RootScope => {
  if (!fontSizeProperty.test(prop) || parent?.type !== "rule") {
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

export interface FontSizeOptions extends RootFontSize {
  readonly variables: string | ReadonlyArray<string>;
}

const parseVariable = (text: string): string | RegExp | undefined => {
  const source = /^\/(.+)\/$/.exec(text)?.[1];
  if (source === undefined) {
    return /^--[^\s*]+$/.test(text) ? text : undefined;
  }
  try {
    return new RegExp(source);
  } catch {
    return undefined;
  }
};

export const fontSizeOptions = {
  ...rootFontSizeOption,
  variables: [(value: unknown) => typeof value === "string" && parseVariable(value) !== undefined],
};

export const fontSizeTest = ({
  variables = [],
}: Partial<FontSizeOptions>): ((property: string) => boolean) => {
  const listed = [variables].flat().map(parseVariable);
  return (property) =>
    fontSizeProperty.test(property) ||
    (property.startsWith("--") &&
      listed.some((variable) =>
        typeof variable === "object" ? variable.test(property) : variable === property,
      ));
};
