import { describe, expect, it } from "bun:test";

/**
 * The homepage's week grid is laid out entirely by `crt.css`: `.week-backdrop`
 * declares `--day-offset` and `--columns`, and every card's
 * `inset-inline-start` is `(var(--day) - 1 - var(--day-offset)) * 100% /
 * var(--columns)`. `journey.js` has to know the same geometry to decide which
 * days a draft may move to, and it cannot import it: the stylesheet is plain
 * CSS and the script is a non-module file, both copied to the build verbatim.
 *
 * These assertions are the seam. Drift either way and the two disagree about
 * which columns are on screen, so the demo places or moves its draft outside
 * the grid and the homepage looks broken, which no other test would catch.
 *
 * Only the breakpoint, the first visible day and the column count are pinned.
 * Change them in both files together and this passes.
 */
const CSS_PATH = `${import.meta.dir}/crt.css`;
const JS_PATH = `${import.meta.dir}/journey.js`;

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
const journey = await Bun.file(JS_PATH).text();

const rules = mediaRules(css);
// Exactly one media query may re-declare the geometry, because journey.js
// carries exactly one narrow range. A second breakpoint needs a third range
// there and a fourth assertion here, so failing now is the point.
const narrowing = rules.filter((rule) =>
  /\.week-backdrop\s*\{[^}]*--day-offset/u.test(rule.body),
);
const narrowRule = narrowing[0];
if (narrowing.length !== 1 || !narrowRule) {
  throw new Error(
    `crt.css narrows .week-backdrop in ${narrowing.length} media queries, expected 1`,
  );
}
// Blank every media body, so what is left is only the top-level rules. Lengths
// are preserved, which keeps the remaining rules' offsets valid.
const baseScope = rules.reduce(
  (scope, rule) =>
    scope.slice(0, rule.open + 1) +
    " ".repeat(rule.close - rule.open - 1) +
    scope.slice(rule.close),
  css,
);

describe("landing week grid", () => {
  it("shares the narrow breakpoint with the stylesheet", () => {
    expect(
      requireNumber(
        journey,
        /const NARROW_BREAKPOINT_PX = (\d+);/u,
        "NARROW_BREAKPOINT_PX in journey.js",
      ),
    ).toBe(
      requireNumber(
        narrowRule.prelude,
        /max-width:\s*(\d+)px/u,
        "the narrow grid breakpoint in crt.css",
      ),
    );
  });

  it("shares the wide column range with the stylesheet", () => {
    expect({
      firstDay: requireNumber(
        journey,
        /const WIDE_FIRST_DAY = (\d+);/u,
        "WIDE_FIRST_DAY in journey.js",
      ),
      columns: requireNumber(
        journey,
        /const WIDE_COLUMNS = (\d+);/u,
        "WIDE_COLUMNS in journey.js",
      ),
    }).toEqual(backdropGeometry(baseScope, "at the top level"));
  });

  it("shares the narrow column range with the stylesheet", () => {
    expect({
      firstDay: requireNumber(
        journey,
        /const NARROW_FIRST_DAY = (\d+);/u,
        "NARROW_FIRST_DAY in journey.js",
      ),
      columns: requireNumber(
        journey,
        /const NARROW_COLUMNS = (\d+);/u,
        "NARROW_COLUMNS in journey.js",
      ),
    }).toEqual(
      backdropGeometry(narrowRule.body, "inside the narrow media query"),
    );
  });
});
