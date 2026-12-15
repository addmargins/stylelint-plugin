import { readFileSync } from "node:fs";
import { expect, test } from "vite-plus/test";
import plugins from "../src/index.ts";

const readme = readFileSync(new URL("../README.md", import.meta.url), "utf8");

/** The source cell of each row in the rule table, by rule name. */
const sources = new Map(
  readme
    .split("\n")
    .map((line) => line.split("|").map((cell) => cell.trim()))
    .flatMap(([, rule, , , source]): Array<[string, string]> => {
      const name = /^`(addmargins\/[\w-]+)`$/.exec(rule ?? "")?.[1];
      return name && source ? [[name, source]] : [];
    }),
);

test("the README table lists every rule with its source and nothing else", () => {
  expect(Object.fromEntries(sources)).toEqual(
    Object.fromEntries(
      plugins.map(({ rule, ruleName }) => [
        ruleName,
        `[${rule.meta.basis.label}](${rule.meta.basis.url})`,
      ]),
    ),
  );
});
