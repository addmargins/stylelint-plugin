import type { Declaration } from "postcss";
import selectorParser, { type Node, type Selector } from "postcss-selector-parser";
import valueParser from "postcss-value-parser";
import { defineRule } from "../rule.ts";
import {
  styleBlocks,
  winningDeclaration,
  withoutNegations,
  type StyleBlock,
} from "../selectors.ts";

const outlineProperty = /^outline(?:-style|-width)?$/i;
const removedOutline = /^(?:none|transparent|initial|unset|0(?:\.0+)?[a-z]*)$/i;

const indicatorProperties = new Set([
  "box-shadow",
  "color",
  "fill",
  "filter",
  "font-weight",
  "opacity",
  "scale",
  "text-shadow",
  "transform",
  "translate",
]);
const indicatorPrefixes = ["--", "background", "border", "stroke", "text-decoration"];
const removedIndicator = /^(?:none|transparent|initial|unset|inherit|0(?:\.0+)?[a-z]*)$/i;

const removesOutline = ({ value }: Declaration): boolean =>
  valueParser(value).nodes.some((node) => node.type === "word" && removedOutline.test(node.value));

const isIndicator = ({ prop, value }: Declaration): boolean => {
  const property = prop.toLowerCase();
  return (
    (indicatorProperties.has(property) ||
      indicatorPrefixes.some((prefix) => property.startsWith(prefix))) &&
    !removedIndicator.test(value.trim())
  );
};

const showsIndicator = (block: StyleBlock): boolean => {
  const outline = winningDeclaration(block, outlineProperty);
  return (
    block.hasMixin ||
    (outline !== undefined && !removesOutline(outline)) ||
    block.declarations.some(isIndicator)
  );
};

const pseudosIn = (selector: Selector): Array<string> => {
  const pseudos: Array<string> = [];
  selector.walkPseudos((pseudo) => {
    pseudos.push(String(pseudo).trim());
  });
  return pseudos;
};

/** `:focus:not(:focus-visible)` is focus that does not come from the keyboard. */
const hasKeyboardFocus = (selector: Selector): boolean =>
  // Most selectors have no focus, and the checks below clone the selector.
  /:focus/i.test(String(selector)) &&
  !pseudosIn(selector).some((pseudo) => /^:not\(.*:focus-visible/is.test(pseudo)) &&
  pseudosIn(withoutNegations(selector)).some((pseudo) =>
    /^:focus(?:-visible|-within)?$/i.test(pseudo),
  );

/** Each compound but the last ends with its combinator. */
const compoundsOf = (selector: Selector): Array<Array<Node>> =>
  withoutNegations(selector).split((node) => node.type === "combinator");

const marksFocusInside = (compound: ReadonlyArray<Node>): boolean =>
  compound.some(
    (node) =>
      node.type === "pseudo" && /^:(?:focus-within$|has\(.*:focus)/is.test(String(node).trim()),
  );

/** `tabindex="-1"` takes an element out of the keyboard order. */
const isOutOfTabOrder = (node: Node): boolean =>
  node.type === "attribute" &&
  node.attribute.toLowerCase() === "tabindex" &&
  node.value?.trim() === "-1";

const isKeyboardFocusedElement = (selector: Selector): boolean => {
  const subject = compoundsOf(selector).at(-1) ?? [];
  return (
    subject.some((node) => node.type === "pseudo" && /^:focus(?:-visible)?$/i.test(node.value)) &&
    !subject.some((node) => selectorParser.isPseudoElement(node) || isOutOfTabOrder(node))
  );
};

const namesIn = (nodes: ReadonlyArray<Node>): Array<string> =>
  nodes.flatMap((node) => {
    if (node.type === "attribute") {
      return [`[${node.attribute}${node.operator ?? ""}${node.value ?? ""}]`];
    }
    if (node.type === "class" || node.type === "id" || node.type === "tag") {
      return [String(node).trim()];
    }
    return "nodes" in node ? namesIn(node.nodes) : [];
  });

const includesAll = (names: ReadonlyArray<string>, required: ReadonlyArray<string>): boolean =>
  required.every((name) => names.includes(name));

const showsFocusOf = (shown: Selector, hidden: Selector): boolean => {
  const shownCompounds = compoundsOf(shown);
  const hiddenCompounds = compoundsOf(hidden);
  const shownNames = namesIn(shownCompounds.flat());
  const subjectNames = namesIn(hiddenCompounds.at(-1) ?? []);
  if (subjectNames.length === 0) {
    return includesAll(namesIn(hiddenCompounds.flat()), shownNames);
  }

  const ancestors = hiddenCompounds
    .slice(0, -1)
    .filter((compound) => !/[+~]/.test(String(compound.at(-1))));
  return (
    includesAll(shownNames, subjectNames) ||
    shownCompounds
      .filter(marksFocusInside)
      .some((container) =>
        ancestors.some((ancestor) => includesAll(namesIn(ancestor), namesIn(container))),
      )
  );
};

export default defineRule({
  name: "focus-visible",
  basis: {
    label: "WCAG 2.2 SC 2.4.7 (AA), F78",
    url: "https://www.w3.org/WAI/WCAG22/Techniques/failures/F78",
  },
  check: (root, report) => {
    const blocks = styleBlocks(root);
    const shown = blocks
      .filter(showsIndicator)
      .flatMap(({ selectors }) => selectors.filter(hasKeyboardFocus));

    for (const block of blocks) {
      const outline = winningDeclaration(block, outlineProperty);
      if (!outline || showsIndicator(block)) {
        continue;
      }
      const hidden = block.selectors.find(
        (selector) =>
          hasKeyboardFocus(selector) &&
          isKeyboardFocusedElement(selector) &&
          !shown.some((other) => showsFocusOf(other, selector)),
      );
      if (hidden) {
        report(
          outline,
          `"${String(hidden).trim()}" removes the focus outline and shows focus in no other way. Keep the outline, or add a visible style such as box-shadow.`,
        );
      }
    }
  },
});
