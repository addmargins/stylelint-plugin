import type { Declaration } from "postcss";
import valueParser, { type Node } from "postcss-value-parser";

interface ParsedValue {
  readonly nodes: ReadonlyArray<Node>;
  readonly source: string;
  readonly valueIndex: number;
}

export const parseValue = ({ prop, raws, value }: Declaration): ParsedValue => {
  const source = raws.value?.raw ?? value;
  return {
    nodes: valueParser(source).nodes,
    source,
    valueIndex: prop.length + (raws.between ?? "").length,
  };
};

export const setValue = (declaration: Declaration, nodes: ReadonlyArray<Node>): void => {
  const raw = valueParser.stringify([...nodes]);
  if (declaration.raws.value) {
    const value = valueParser.stringify([...nodes], ({ type }) =>
      type === "comment" ? "" : undefined,
    );
    declaration.raws.value = { raw, value };
    declaration.value = value;
  } else {
    declaration.value = raw;
  }
};

export const splitOnCommas = (nodes: ReadonlyArray<Node>): Array<Array<Node>> => {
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

export const isLastInBlock = (declaration: Declaration, property: RegExp): boolean =>
  declaration.parent?.nodes.findLast((node) => node.type === "decl" && property.test(node.prop)) ===
  declaration;
