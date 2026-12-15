import type { ChildNode, Declaration, Root } from "postcss";
import selectorParser, { type Selector } from "postcss-selector-parser";

export interface StyleBlock {
  /** With nesting resolved. */
  readonly selectors: ReadonlyArray<Selector>;
  readonly declarations: ReadonlyArray<Declaration>;
}

const parse = (selector: string): Array<Selector> => {
  try {
    return selectorParser().astSync(selector).nodes;
  } catch {
    // Preprocessor syntax is not always a selector.
    return [];
  }
};

const nest = (child: Selector, parent: Selector): string => {
  const nested = child.clone();
  const parentText = String(parent).trim();
  let hasReference = false;
  nested.walkNesting((reference) => {
    hasReference = true;
    reference.replaceWith(selectorParser.string({ value: parentText }));
  });
  const text = String(nested).trim();
  return hasReference ? text : `${parentText} ${text}`;
};

const resolve = (selector: string, parents?: ReadonlyArray<Selector>): Array<Selector> => {
  const children = parse(selector);
  return parents
    ? children.flatMap((child) => parents.flatMap((parent) => parse(nest(child, parent))))
    : children;
};

/** Declarations in an at-rule inside a rule form a block of their own with the rule's selectors. */
const collectBlocks = (
  nodes: ReadonlyArray<ChildNode>,
  selectors?: ReadonlyArray<Selector>,
): Array<StyleBlock> => {
  const declarations = nodes.filter((node) => node.type === "decl");
  const nested = nodes.flatMap((node) => {
    if (node.type === "rule") {
      return collectBlocks(node.nodes, resolve(node.selector, selectors));
    }
    return node.type === "atrule" && node.nodes && !/keyframes$/i.test(node.name)
      ? collectBlocks(node.nodes, selectors)
      : [];
  });
  return selectors && selectors.length > 0 && declarations.length > 0
    ? [{ declarations, selectors }, ...nested]
    : nested;
};

export const styleBlocks = (root: Root): Array<StyleBlock> => collectBlocks(root.nodes);

export const winningDeclaration = (
  { declarations }: StyleBlock,
  property: RegExp,
): Declaration | undefined => {
  const matches = declarations.filter(({ prop }) => property.test(prop));
  return matches.findLast(({ important }) => important) ?? matches.at(-1);
};

/** What `:not()` names is what the selector does not match. */
export const withoutNegations = (selector: Selector): Selector => {
  const copy = selector.clone();
  copy.walkPseudos((pseudo) => {
    if (pseudo.value.toLowerCase() === ":not") {
      pseudo.remove();
    }
  });
  return copy;
};
