import valueParser from "postcss-value-parser";

export const defaultRootFontSize = 16;

export const roundingTolerancePx = 0.01;

export interface RootFontSize {
  readonly rootFontSize: number;
}

export const rootFontSizeOption = {
  rootFontSize: [(value: unknown) => typeof value === "number" && value > 0],
};

interface Length {
  readonly px: number;
  readonly pxPerUnit: number;
  readonly unit: string;
}

export const parseLength = (
  text: string,
  { rootFontSize = defaultRootFontSize }: Partial<RootFontSize>,
): Length | undefined => {
  const dimension = valueParser.unit(text);
  if (!dimension) {
    return undefined;
  }

  const unit = dimension.unit.toLowerCase();
  const pxPerUnit = new Map([
    ["px", 1],
    ["rem", rootFontSize],
  ]).get(unit);
  return pxPerUnit ? { px: Number(dimension.number) * pxPerUnit, pxPerUnit, unit } : undefined;
};

const round = (value: number): number => Number(value.toFixed(4));

export const formatLength = (
  px: number,
  { pxPerUnit, unit }: Pick<Length, "pxPerUnit" | "unit">,
): string => `${round(px / pxPerUnit)}${unit}`;

export const inPx = ({ px, unit }: Length): string => (unit === "px" ? "" : ` (${round(px)}px)`);
