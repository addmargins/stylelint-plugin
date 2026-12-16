import type { Declaration, Root } from "postcss";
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
  /** The outline, when the style shows focus in no other way. */
  readonly outline: Declaration | undefined;
}

const notOrHas = /^:(?:not|has)$/i;

const outlineProperty = /^outline(?:-style|-width)?$/i;
const removedOutline = /^(?:none|transparent|initial|unset|0(?:\.0+)?[a-z]*)$/i;

const outlineLonghands: ReadonlyArray<readonly [property: RegExp, hidingValue: RegExp]> = [
  [/^outline(?:-style)?$/i, /^(?:none|initial|unset)$/i],
  [/^outline(?:-width)?$/i, /^(?:initial|unset|0(?:\.0+)?[a-z]*)$/i],
  [/^outline(?:-color)?$/i, /^transparent$/i],
];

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

const outlineRemoval = (block: StyleBlock): Declaration | undefined =>
  outlineLonghands
    .map(([property, hidingValue]) => ({
      declaration: winningDeclaration(block, property),
      hidingValue,
    }))
    .find(
      ({ declaration, hidingValue }) =>
        declaration !== undefined &&
        valueParser(declaration.value).nodes.some(
          (node) => node.type === "word" && hidingValue.test(node.value),
        ),
    )?.declaration;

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

const showsIndicator = (block: StyleBlock): boolean =>
  (winningDeclaration(block, outlineProperty) !== undefined && !outlineRemoval(block)) ||
  showsMoreThanOutline(block);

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

/** A `<dialog>` and an element with `tabindex="-1"` take focus only from script. */
const isOutOfTabOrder = (node: Node): boolean =>
  (node.type === "attribute" &&
    node.attribute.toLowerCase() === "tabindex" &&
    node.value?.trim() === "-1") ||
  (node.type === "tag" && node.value.toLowerCase() === "dialog");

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

/** An element fits it when it has every name of one option, as in `:is(.a, .b.c)`. */
type Requirement = ReadonlyArray<ReadonlyArray<string>>;

const requirementsOf = (compound: Compound): Array<Requirement> =>
  compound.flatMap((node) => {
    if (node.type === "pseudo" && notOrHas.test(node.value)) {
      return [];
    }
    const options = (node.type === "pseudo" ? node.nodes : [node]).map((option) =>
      namesIn([option]),
    );
    return options.length > 0 && options.every((names) => names.length > 0) ? [options] : [];
  });

const implies = (hidden: Requirement, shown: Requirement): boolean =>
  hidden.every((option) => shown.some((names) => names.every((name) => option.includes(name))));

/** Whether every element that fits `hidden` also fits `shown`. */
const covers = (shown: Compound, hidden: Compound): boolean => {
  const hiddenRequirements = requirementsOf(hidden);
  const excluded = namesIn(argumentsOf(hidden, /^:not$/i));
  return (
    requirementsOf(shown).every((requirement) =>
      hiddenRequirements.some((other) => implies(other, requirement)),
    ) && namesIn(argumentsOf(shown, /^:not$/i)).every((name) => excluded.includes(name))
  );
};

const isSibling = (compound: Compound): boolean => /[+~]/.test(String(compound.at(-1)));

/** `::before` and `::after` draw with the element. Others, like `::placeholder`, show at times. */
const showsOnElement = (node: Node): boolean =>
  !selectorParser.isPseudoElement(node) || /^::?(?:before|after)$/i.test(node.value);

/** Counting names stands in for specificity, and cascade layers are not read. */
const beats = (
  removal: Declaration,
  hidden: Selector,
  outline: Declaration,
  shown: Selector,
): boolean => {
  if (Boolean(removal.important) !== Boolean(outline.important)) {
    return Boolean(removal.important);
  }
  const specificityDelta = requirementsOf(hidden.nodes).length - requirementsOf(shown.nodes).length;
  return (
    specificityDelta > 0 ||
    (specificityDelta === 0 &&
      (removal.source?.start?.offset ?? 0) > (outline.source?.start?.offset ?? 0))
  );
};

/**
 * Whether the style shows focus wherever `hidden` removes it. The compounds after the one that
 * holds focus lead to the element that shows it, so only those before it must match wherever
 * `hidden` does.
 */
const showsFocusOf = (
  { outline, selector }: FocusStyle,
  hidden: Selector,
  removal: Declaration,
): boolean => {
  const hiddenContext = compoundsOf(hidden);
  const hiddenSubject = hiddenContext.pop() ?? [];
  const compounds = compoundsOf(selector);
  const shown = compounds.at(-1) ?? [];

  const losesOutline =
    outline !== undefined &&
    !shown.some((node) => selectorParser.isPseudoElement(node)) &&
    beats(removal, hidden, outline, selector);

  const holdsFocus = (compound: Compound): boolean =>
    (hasOwnFocus(compound) &&
      covers(compound, hiddenSubject) &&
      !(compound === shown && losesOutline)) ||
    (focusedInside(compound).some((focused) => covers(focused, hiddenSubject)) &&
      hiddenContext.some((other) => !isSibling(other) && covers(compound, other)));

  return (
    shown.every(showsOnElement) &&
    compounds.some(
      (compound, index) =>
        holdsFocus(compound) &&
        compounds
          .slice(0, index)
          .every((outer) =>
            hiddenContext.some(
              (other) => isSibling(other) === isSibling(outer) && covers(outer, other),
            ),
          ),
    )
  );
};

const outlineVariables = (root: Root): Set<string> => {
  const names = new Set<string>();
  root.walkDecls(outlineProperty, ({ value }) => {
    valueParser(value).walk((node) => {
      const [name] =
        node.type === "function" && node.value.toLowerCase() === "var" ? node.nodes : [];
      if (name?.type === "word") {
        names.add(name.value);
      }
    });
  });
  return names;
};

export default defineRule({
  name: "focus-visible",
  basis: {
    label: "WCAG 2.2 SC 2.4.7 (AA), F78",
    url: "https://www.w3.org/WAI/WCAG22/Techniques/failures/F78",
  },
  check: (root, report) => {
    const blocks = styleBlocks(root);
    const focusStyles = blocks.filter(showsIndicator).flatMap((block) => {
      const outline = showsMoreThanOutline(block)
        ? undefined
        : winningDeclaration(block, outlineProperty);
      return block.selectors.filter(hasKeyboardFocus).map((selector) => ({ outline, selector }));
    });

    const variables = outlineVariables(root);
    for (const block of blocks) {
      const removal =
        outlineRemoval(block) ??
        block.declarations.findLast(
          ({ prop, value }) => variables.has(prop) && removedOutline.test(value.trim()),
        );
      if (!removal || showsIndicator(block)) {
        continue;
      }
      const hidden = block.selectors.find(
        (selector) =>
          hasKeyboardFocus(selector) &&
          isKeyboardFocusedElement(selector) &&
          !focusStyles.some((style) => showsFocusOf(style, selector, removal)),
      );
      if (hidden) {
        report(
          removal,
          `"${String(hidden).trim()}" removes the focus outline and shows focus in no other way. Keep the outline, or add a visible style such as box-shadow.`,
        );
      }
    }
  },
});
