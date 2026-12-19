import {
  beforeLineHeight,
  type FontSizeOptions,
  fontSizeOptions,
  fontSizeProperty,
  fontSizeTest,
  setsRootFontSize,
} from "../font-size.ts";
import { formatLength, inPx, parseLength, roundingTolerancePx } from "../length.ts";
import { defineRule } from "../rule.ts";
import { isLastInBlock, parseValue } from "../value.ts";

const minPx = 11;
const hiddenTextPx = 1;

export default defineRule<FontSizeOptions>({
  name: "min-font-size",
  options: fontSizeOptions,
  check: (root, report, options) => {
    const isFontSize = fontSizeTest(options);

    root.walkDecls((declaration) => {
      const { prop } = declaration;
      if (
        !isFontSize(prop) ||
        setsRootFontSize(declaration) ||
        (fontSizeProperty.test(prop) && !isLastInBlock(declaration, fontSizeProperty))
      ) {
        return;
      }

      const { nodes, valueIndex } = parseValue(declaration);

      for (const { sourceEndIndex, sourceIndex, type, value } of beforeLineHeight(nodes)) {
        const length = type === "word" && parseLength(value, options);
        if (!length || length.px <= hiddenTextPx || length.px > minPx - roundingTolerancePx) {
          continue;
        }

        report(
          declaration,
          `"${value}"${inPx(length)} in "${prop}" is smaller than 11px. Use ${formatLength(minPx, length)} or larger.`,
          { endIndex: valueIndex + sourceEndIndex, index: valueIndex + sourceIndex },
        );
      }
    });
  },
});
