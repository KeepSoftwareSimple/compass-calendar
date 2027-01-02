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
  const row = screen
    .getByRole("rowheader", { name: new RegExp(`^${tool}`) })
    .closest("tr");
  if (!row) throw new Error(`no row for ${tool}`);
  return within(row)
    .getAllByRole("cell")
    .map((cell) => cell.textContent ?? "");
}

test("updates every tool's fees when the price changes", async () => {
  const user = userEvent.setup();
  const price = screen.getByRole("spinbutton", { name: /price per session/i });
  await user.clear(price);
  await user.type(price, "300");

  expect(feesFor("Topmate")).toEqual(["$312.00", "$2,784.12saved"]);
  expect(feesFor("Compass")).toEqual(["$79.99", "$959.88total cost"]);
  expect(feesFor("TidyCal Free")).toEqual(["$72.70", "$87.53more"]);
  expect(feesFor("Calendly")).toEqual(["$84.00", "$48.12saved"]);
});

test("shows only plan prices with no paid sessions", async () => {
  const user = userEvent.setup();
  const sessions = screen.getByRole("spinbutton", {
    name: /paid sessions a month/i,
  });
  await user.clear(sessions);

  expect(feesFor("Compass")).toEqual(["$7.99", "$95.88total cost"]);
  expect(feesFor("Topmate")).toEqual(["$0.00", "$95.88more"]);
  expect(screen.getByText("more in estimated fees per year")).toBeDefined();
});

test("persistent stepper buttons adjust amounts and cannot step below zero", async () => {
  const user = userEvent.setup();
  await user.click(
    screen.getByRole("button", { name: "Increase price per session" }),
  );
  expect(
    (
      screen.getByRole("spinbutton", {
        name: /price per session/i,
      }) as HTMLInputElement
    ).value,
  ).toBe("151");
  expect(feesFor("Compass")[0]).toBe("$45.42");
  await user.click(
    screen.getByRole("button", { name: "Decrease price per session" }),
  );
  expect(feesFor("Compass")[0]).toBe("$45.19");
  const sessions = screen.getByRole("spinbutton", {
    name: /paid sessions a month/i,
  }) as HTMLInputElement;
  await user.clear(sessions);
  await user.type(sessions, "0");
  await user.click(
    screen.getByRole("button", { name: "Decrease paid sessions" }),
  );
  expect(sessions.value).toBe("0");
  await user.click(
    screen.getByRole("button", { name: "Increase paid sessions" }),
  );
  expect(sessions.value).toBe("1");
  expect(feesFor("Compass")[0]).toBe("$12.64");
});
