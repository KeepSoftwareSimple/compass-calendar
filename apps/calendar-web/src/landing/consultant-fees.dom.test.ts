import { screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { wireFeeCalculator } from "@web/landing/consultant-fees";
import { afterEach, beforeEach, expect, test } from "bun:test";

const html = await Bun.file(`${import.meta.dir}/consultants.html`).text();
const form = html.slice(
  html.indexOf('<form class="fee-calc"'),
  html.indexOf("</form>") + "</form>".length,
);

beforeEach(() => {
  document.body.innerHTML = form;
  wireFeeCalculator();
});

afterEach(() => {
  document.body.innerHTML = "";
});

function feesFor(tool: string): string[] {
  const row = screen.getByRole("rowheader", { name: tool }).closest("tr");
  if (!row) throw new Error(`no row for ${tool}`);
  return within(row)
    .getAllByRole("cell")
    .slice(1)
    .map((cell) => cell.textContent ?? "");
}

test("updates every tool's fees when the price changes", async () => {
  const user = userEvent.setup();
  const price = screen.getByRole("spinbutton", { name: /price per session/i });
  await user.clear(price);
  await user.type(price, "300");

  expect(feesFor("Topmate")).toEqual(["$312.00", "$3,744.00"]);
  expect(feesFor("Compass")).toEqual(["$79.99", "$959.88"]);
  expect(feesFor("TidyCal Free")).toEqual(["$72.70", "$872.35"]);
  expect(feesFor("Calendly")).toEqual(["$84.00", "$1,008.00"]);
});

test("shows only plan prices with no paid sessions", async () => {
  const user = userEvent.setup();
  const sessions = screen.getByRole("spinbutton", {
    name: /paid sessions a month/i,
  });
  await user.clear(sessions);

  expect(feesFor("Compass")).toEqual(["$7.99", "$95.88"]);
  expect(feesFor("Topmate")).toEqual(["$0.00", "$0.00"]);
});
