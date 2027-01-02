/** The consultant page's local-only sample. No network, data collection or checkout. */
export function wireConsultantPreview(root: ParentNode = document) {
  const preview = root.querySelector("[data-consultant-preview]");
  if (!preview) return;

  let paid = true;
  let day = 5;
  let time = "10:00 AM";
  const text = (name: string, value: string) => {
    for (const node of root.querySelectorAll(`[data-preview-${name}]`)) {
      node.textContent = value;
    }
  };
  const render = () => {
    const date = new Date(Date.UTC(2027, 0, day));
    const shortDate = date.toLocaleDateString("en-US", {
      weekday: "short",
      month: "short",
      day: "numeric",
      timeZone: "UTC",
    });
    text(
      "date",
      date.toLocaleDateString("en-US", {
        weekday: "long",
        month: "long",
        day: "numeric",
        timeZone: "UTC",
      }),
    );
    text("when", `${shortDate}, ${time}`);
    text("meeting", paid ? "Architecture review" : "Intro call");
    text("duration", paid ? "1 hour" : "20 minutes");
    text("price", paid ? "Price: $150.00" : "Free");
    text("action", paid ? "Pay $150.00 with Stripe" : "Confirm booking");
    for (const el of root.querySelectorAll<HTMLElement>(
      "[data-preview-payment]",
    )) {
      el.hidden = !paid;
    }
    for (const button of preview.querySelectorAll<HTMLButtonElement>(
      "button",
    )) {
      const { previewType, previewDay, previewTime } = button.dataset;
      button.setAttribute(
        "aria-pressed",
        String(
          previewType !== undefined
            ? previewType === (paid ? "paid" : "free")
            : previewDay !== undefined
              ? Number(previewDay) === day
              : previewTime === time,
        ),
      );
    }
  };
  for (const button of preview.querySelectorAll<HTMLButtonElement>("button")) {
    button.addEventListener("click", () => {
      const { previewType, previewDay, previewTime } = button.dataset;
      if (previewType !== undefined) paid = previewType === "paid";
      if (previewDay !== undefined) day = Number(previewDay);
      if (previewTime !== undefined) time = previewTime;
      render();
    });
  }
  render();
}
