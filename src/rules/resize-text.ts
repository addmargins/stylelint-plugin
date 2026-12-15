import type { Declaration } from "postcss";
import valueParser, { type Node } from "postcss-value-parser";
import { defineRule } from "../rule.ts";

const fontSize = /^font-size$/i;
const viewportUnit = /^[sld]?v(?:[whib]|min|max)$/i;
// The empty name is a bare parenthesis.
const mathFunction = /^(?:calc|min|max|clamp|)$/i;
const operator = /^[-+*/]$/;
const screenFeature = /\b(?:width|height|aspect-ratio|orientation)\b/i;

/** The unit of each number, or `undefined` for a part whose unit the file does not show. */
const units = (nodes: ReadonlyArray<Node>): Array<string | undefined> =>
  nodes.flatMap((node) => {
    if (node.type === "function") {
      return mathFunction.test(node.value) ? units(node.nodes) : [undefined];
    }
    if (node.type !== "word" || operator.test(node.value)) {
      return [];
    }
    const dimension = valueParser.unit(node.value);
    return [dimension ? dimension.unit : undefined];
  });

const hasOnlyViewportLengths = (value: string): boolean => {
  const lengthUnits = units(valueParser(value).nodes).filter((unit) => unit !== "");
  return (
    lengthUnits.length > 0 &&
    lengthUnits.every((unit) => unit !== undefined && viewportUnit.test(unit))
  );
};

export default defineRule({
  name: "resize-text",
  basis: {
    label: "WCAG 2.2 SC 1.4.4 (AA), F94",
    url: "https://www.w3.org/WAI/WCAG22/Techniques/failures/F94",
  },
  check: (root, report) => {
    // F94 notes that text adjusted at different screen sizes may pass.
    const adjusted = new Set<Declaration>();
    root.walkAtRules(/^media$/i, (media) => {
      if (screenFeature.test(media.params)) {
        media.walkDecls(fontSize, (declaration) => {
          adjusted.add(declaration);
        });
      }
    });

    root.walkDecls(fontSize, (declaration) => {
      const { value } = declaration;
      if (hasOnlyViewportLengths(value) && !adjusted.has(declaration)) {
        report(
          declaration,
          `"${value}" sizes text in viewport units only, so zoom cannot enlarge it. Add a rem or em term, such as calc(1rem + 2vw).`,
        );
      }
    });
  },
});
