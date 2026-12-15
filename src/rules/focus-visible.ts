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

type Compound = ReadonlyArray<Node>;

interface FocusStyle {
  readonly selector: Selector;
  readonly isOutline: boolean;
}

const notOrHas = /^:(?:not|has)$/i;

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

const showsMoreThanOutline = (block: StyleBlock): boolean =>
  block.hasMixin || block.declarations.some(isIndicator);

const showsIndicator = (block: StyleBlock): boolean => {
  const outline = winningDeclaration(block, outlineProperty);
  return (outline !== undefined && !removesOutline(outline)) || showsMoreThanOutline(block);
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
const compoundsOf = (selector: Selector): Array<Compound> =>
  selector.split((node) => node.type === "combinator");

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

const argumentsOf = (compound: Compound, pseudoClass: RegExp): Array<Selector> =>
  compound.flatMap((node) =>
    node.type === "pseudo" && pseudoClass.test(node.value) ? node.nodes : [],
  );

const hasOwnFocus = (compound: Compound): boolean =>
  compound.some(
    (node) =>
      node.type === "pseudo" &&
      !notOrHas.test(node.value) &&
      /:focus(?:-visible|-within)?(?![\w-])/i.test(String(node)),
  );

/** The elements in which `:focus-within` and `:has()` look for focus. An empty compound is any. */
const focusedInside = (compound: Compound): Array<Compound> => [
  ...compound
    .filter((node) => node.type === "pseudo" && /^:focus-within$/i.test(node.value))
    .map(() => []),
  ...argumentsOf(compound, /^:has$/i)
    .flatMap(compoundsOf)
    .filter(hasOwnFocus),
];

const namesIn = (nodes: Compound): Array<string> =>
  nodes.flatMap((node) => {
    if (node.type === "attribute") {
      return [`[${node.attribute}${node.operator ?? ""}${node.value ?? ""}]`];
    }
    if (
      node.type === "class" ||
      node.type === "id" ||
      node.type === "tag" ||
      node.type === "nesting"
    ) {
      return [String(node).trim()];
    }
    return "nodes" in node && node.value?.toLowerCase() !== ":not" ? namesIn(node.nodes) : [];
  });

/** An element fits a compound when it has one name of each list. `:is(.a, .b)` is one list. */
const requirementsOf = (compound: Compound): Array<Array<string>> =>
  compound.flatMap((node) => {
    if (node.type === "pseudo" && notOrHas.test(node.value)) {
      return [];
    }
    const options = (node.type === "pseudo" ? node.nodes : [node]).map((option) =>
      namesIn([option]),
    );
    return options.length > 0 && options.every((names) => names.length > 0) ? [options.flat()] : [];
  });

const includesAll = (names: ReadonlyArray<string>, required: ReadonlyArray<string>): boolean =>
  required.every((name) => names.includes(name));

/** Whether every element that fits `hidden` also fits `shown`. */
const covers = (shown: Compound, hidden: Compound): boolean => {
  const known = requirementsOf(hidden);
  const excluded = namesIn(argumentsOf(shown, /^:not$/i));
  return (
    requirementsOf(shown).every((names) => known.some((options) => includesAll(names, options))) &&
    !known.flat().some((name) => excluded.includes(name))
  );
};

/** Whether `shown` names the element of `hidden`, perhaps in one state, such as `.a.is-open`. */
const namesElement = (shown: Compound, hidden: Compound): boolean => {
  const required = requirementsOf(hidden);
  const named = requirementsOf(shown);
  return (
    required.length > 0 &&
    required.every((options) => named.some((names) => includesAll(names, options)))
  );
};

const isSibling = (compound: Compound): boolean => /[+~]/.test(String(compound.at(-1)));

const showsFocusOf = ({ isOutline, selector }: FocusStyle, hidden: Selector): boolean => {
  const before = compoundsOf(hidden);
  const subject = before.pop() ?? [];
  const context = compoundsOf(selector);
  const shown = context.pop() ?? [];

  // A removal with more names is more specific, so it beats an outline on the same element.
  const losesOutline =
    isOutline &&
    !shown.some((node) => selectorParser.isPseudoElement(node)) &&
    requirementsOf(selector.nodes).length < requirementsOf(hidden.nodes).length;

  const showsEveryHidden =
    hasOwnFocus(shown) &&
    !losesOutline &&
    covers(shown, subject) &&
    context.every((compound) =>
      before.some((other) => isSibling(other) === isSibling(compound) && covers(compound, other)),
    );

  return (
    showsEveryHidden ||
    [...context, shown].some(
      (compound) =>
        (hasOwnFocus(compound) && namesElement(compound, subject)) ||
        focusedInside(compound).some(
          (focused) =>
            namesElement(focused, subject) ||
            (covers(focused, subject) &&
              before.some((other) => !isSibling(other) && covers(compound, other))),
        ),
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
      .flatMap((block) =>
        block.selectors
          .filter(hasKeyboardFocus)
          .map((selector) => ({ isOutline: !showsMoreThanOutline(block), selector })),
      );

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
