import type { Node, WordNode } from "postcss-value-parser";
import { beforeLineHeight, fontSizeProperty, rootScope } from "../font-size.ts";
import {
  defaultRootFontSize,
  formatLength,
  parseLength,
  type RootFontSize,
  rootFontSizeOption,
} from "../length.ts";
import { defineRule } from "../rule.ts";
import { parseValue, setValue } from "../value.ts";

const words = (nodes: ReadonlyArray<Node>): Array<WordNode> =>
  nodes.flatMap((node) => {
    if (node.type === "function") {
      return words(node.nodes);
    }
    return node.type === "word" ? [node] : [];
  });

export default defineRule<RootFontSize>({
  name: "no-px-font-size",
  basis: {
    label: "MDN",
    url: "https://developer.mozilla.org/en-US/docs/Web/CSS/Reference/Properties/font-size#pixels",
  },
  fixable: true,
  options: rootFontSizeOption,
  check: (root, report, options) => {
    root.walkDecls(fontSizeProperty, (declaration) => {
      const { prop } = declaration;
      const { nodes, valueIndex } = parseValue(declaration);
      const scope = rootScope(declaration);
      // rem in the root's own font-size refers to the initial font size.
      const pxPerRem =
        scope === "root" ? defaultRootFontSize : (options.rootFontSize ?? defaultRootFontSize);

      for (const word of words(beforeLineHeight(nodes))) {
        const length = parseLength(word.value, options);
        if (length?.unit !== "px" || length.px === 0) {
          continue;
        }

        const problem = `"${word.value}" in "${prop}" ignores the user's font size setting.`;
        const range = {
          endIndex: valueIndex + word.sourceEndIndex,
          index: valueIndex + word.sourceIndex,
        };

        if (scope === "rootWithOthers") {
          report(
            declaration,
            `${problem} Set the root font size in its own rule, then use rem.`,
            range,
          );
          continue;
        }

        const rem = formatLength(length.px, { pxPerUnit: pxPerRem, unit: "rem" });
        report(declaration, `${problem} Use ${rem}.`, {
          ...range,
          fix: () => {
            word.value = rem;
            setValue(declaration, nodes);
          },
        });
      }
    });
  },
});
