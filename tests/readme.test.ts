import { readFileSync } from "node:fs";
import { expect, test } from "vite-plus/test";
import plugins from "../src/index.ts";

const readme = readFileSync(new URL("../README.md", import.meta.url), "utf8");

const rules = [...readme.matchAll(/^\| `(addmargins\/[\w-]+)`/gm)].map(([, name]) => name);

test("the README table lists every rule and nothing else", () => {
  expect(rules.toSorted()).toEqual(plugins.map(({ ruleName }) => ruleName).toSorted());
});
