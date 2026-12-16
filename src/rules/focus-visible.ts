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

/** Each outline longhand, with the values that hide the outline. The shorthand sets all three. */
const outlineParts: ReadonlyArray<readonly [property: RegExp, hidden: RegExp]> = [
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

/** The declaration that wins a longhand of the outline and hides it, such as `outline-width: 0`. */
const hiddenOutline = (block: StyleBlock): Declaration | undefined =>
  outlineParts
    .map(([property, hidden]) => ({ declaration: winningDeclaration(block, property), hidden }))
    .find(
      ({ declaration, hidden }) =>
        declaration !== undefined &&
        valueParser(declaration.value).nodes.some(
          (node) => node.type === "word" && hidden.test(node.value),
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
  (winningDeclaration(block, outlineProperty) !== undefined && !hiddenOutline(block)) ||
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

/** A list such as `:is(.a, .b.c)`. An element fits it when it has all names of one option. */
type Options = ReadonlyArray<ReadonlyArray<string>>;

/** An element fits a compound when it fits each list. */
const requirementsOf = (compound: Compound): Array<Options> =>
  compound.flatMap((node) => {
    if (node.type === "pseudo" && notOrHas.test(node.value)) {
      return [];
    }
    const options = (node.type === "pseudo" ? node.nodes : [node]).map((option) =>
      namesIn([option]),
    );
    return options.length > 0 && options.every((names) => names.length > 0) ? [options] : [];
  });

/** Whether every element that fits one of `hidden` fits one of `shown`. */
const implies = (hidden: Options, shown: Options): boolean =>
  hidden.every((option) => shown.some((names) => names.every((name) => option.includes(name))));

/** Whether every element that fits `hidden` also fits `shown`. */
const covers = (shown: Compound, hidden: Compound): boolean => {
  const known = requirementsOf(hidden);
  const excluded = namesIn(argumentsOf(hidden, /^:not$/i));
  return (
    requirementsOf(shown).every((options) => known.some((other) => implies(other, options))) &&
    namesIn(argumentsOf(shown, /^:not$/i)).every((name) => excluded.includes(name))
  );
};

const isSibling = (compound: Compound): boolean => /[+~]/.test(String(compound.at(-1)));

/** `::before` and `::after` are boxes of the element. Others, such as `::placeholder`, show at times. */
const showsOnElement = (node: Node): boolean =>
  !selectorParser.isPseudoElement(node) || /^::?(?:before|after)$/i.test(node.value);

/**
 * Whether `removal` on `hidden` beats `outline` on `shown` for one element. Importance decides first,
 * then the number of names stands in for specificity, then the later declaration wins. Cascade
 * layers are not read.
 */
const beats = (
  removal: Declaration,
  hidden: Selector,
  outline: Declaration,
  shown: Selector,
): boolean => {
  if (Boolean(removal.important) !== Boolean(outline.important)) {
    return Boolean(removal.important);
  }
  const names = requirementsOf(hidden.nodes).length - requirementsOf(shown.nodes).length;
  return (
    names > 0 ||
    (names === 0 && (removal.source?.start?.offset ?? 0) > (outline.source?.start?.offset ?? 0))
  );
};

/**
 * Whether the style shows focus wherever `hidden` removes it. One compound of the style holds that
 * focus: it is the focused element or an ancestor that has it inside. The compounds before it must
 * hold wherever `hidden` does, and the compounds after it reach an element that shows the focus.
 */
const showsFocusOf = (
  { outline, selector }: FocusStyle,
  hidden: Selector,
  removal: Declaration,
): boolean => {
  const before = compoundsOf(hidden);
  const subject = before.pop() ?? [];
  const compounds = compoundsOf(selector);
  const shown = compounds.at(-1) ?? [];

  const losesOutline =
    outline !== undefined &&
    !shown.some((node) => selectorParser.isPseudoElement(node)) &&
    beats(removal, hidden, outline, selector);

  const holdsFocus = (compound: Compound): boolean =>
    (hasOwnFocus(compound) && covers(compound, subject) && !(compound === shown && losesOutline)) ||
    (focusedInside(compound).some((focused) => covers(focused, subject)) &&
      before.some((other) => !isSibling(other) && covers(compound, other)));

  return (
    shown.every(showsOnElement) &&
    compounds.some(
      (compound, index) =>
        holdsFocus(compound) &&
        compounds
          .slice(0, index)
          .every((outer) =>
            before.some((other) => isSibling(other) === isSibling(outer) && covers(outer, other)),
          ),
    )
  );
};

/** The custom properties that an outline in the file reads, such as `--ring` in `outline: var(--ring) solid`. */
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
    const shown = blocks.filter(showsIndicator).flatMap((block) => {
      const outline = showsMoreThanOutline(block)
        ? undefined
        : winningDeclaration(block, outlineProperty);
      return block.selectors.filter(hasKeyboardFocus).map((selector) => ({ outline, selector }));
    });

    const variables = outlineVariables(root);
    for (const block of blocks) {
      const outline =
        hiddenOutline(block) ??
        block.declarations.findLast(
          ({ prop, value }) => variables.has(prop) && removedOutline.test(value.trim()),
        );
      if (!outline || showsIndicator(block)) {
        continue;
      }
      const hidden = block.selectors.find(
        (selector) =>
          hasKeyboardFocus(selector) &&
          isKeyboardFocusedElement(selector) &&
          !shown.some((other) => showsFocusOf(other, selector, outline)),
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
