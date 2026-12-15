import { describe, expect, it } from "bun:test";

/**
 * The homepage week grid is laid out entirely by `crt.css`: `.week-backdrop`
 * declares `--day-offset` and `--columns`, and every card's horizontal position
 * derives from them. These assertions pin that geometry at wide and narrow
 * breakpoints so a stylesheet edit does not silently clip the backdrop.
 */
const CSS_PATH = `${import.meta.dir}/crt.css`;

type Geometry = { firstDay: number; columns: number };

function requireNumber(source: string, pattern: RegExp, what: string): number {
  const found = source.match(pattern)?.[1];
  if (found === undefined) {
    throw new Error(`${what} is no longer declared where this test reads it`);
  }
  return Number(found);
}

/** Every `@media` rule, with its prelude and its brace-matched body. */
function mediaRules(css: string) {
  return [...css.matchAll(/@media([^{]*)\{/gu)].map((rule) => {
    const open = rule.index + rule[0].length - 1;
    let depth = 0;
    let close = css.length;
    for (let index = open; index < css.length; index += 1) {
      if (css[index] === "{") {
        depth += 1;
      } else if (css[index] === "}") {
        depth -= 1;
        if (depth === 0) {
          close = index;
          break;
        }
      }
    }
    return {
      prelude: rule[1] ?? "",
      body: css.slice(open + 1, close),
      open,
      close,
    };
  });
}

/** `--day-offset` and `--columns` from the `.week-backdrop` rule in `scope`. */
function backdropGeometry(scope: string, where: string): Geometry {
  const start = scope.search(/\.week-backdrop\s*\{/u);
  if (start < 0) {
    throw new Error(`crt.css no longer declares .week-backdrop ${where}`);
  }
  const block = scope.slice(start, scope.indexOf("}", start));

  return {
    firstDay: requireNumber(
      block,
      /--day-offset:\s*(\d+)/u,
      `--day-offset ${where}`,
    ),
    columns: requireNumber(block, /--columns:\s*(\d+)/u, `--columns ${where}`),
  };
}

const css = await Bun.file(CSS_PATH).text();

const rules = mediaRules(css);
const narrowing = rules.filter((rule) =>
  /\.week-backdrop\s*\{[^}]*--day-offset/u.test(rule.body),
);
const narrowRule = narrowing[0];
if (narrowing.length !== 1 || !narrowRule) {
  throw new Error(
    `crt.css narrows .week-backdrop in ${narrowing.length} media queries, expected 1`,
  );
}
const baseScope = rules.reduce(
  (scope, rule) =>
    scope.slice(0, rule.open + 1) +
    " ".repeat(rule.close - rule.open - 1) +
    scope.slice(rule.close),
  css,
);

describe("landing week grid", () => {
  it("narrows the backdrop at 540px with three day columns", () => {
    expect(
      requireNumber(
        narrowRule.prelude,
        /max-width:\s*(\d+)px/u,
        "the narrow grid breakpoint in crt.css",
      ),
    ).toBe(540);
    expect(
      backdropGeometry(narrowRule.body, "inside the narrow media query"),
    ).toEqual({ firstDay: 3, columns: 3 });
  });

  it("shows seven day columns on wider viewports", () => {
    expect(backdropGeometry(baseScope, "at the top level")).toEqual({
      firstDay: 0,
      columns: 7,
    });
  });
});
