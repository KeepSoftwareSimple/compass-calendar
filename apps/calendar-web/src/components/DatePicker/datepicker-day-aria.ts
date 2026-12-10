/** axe 4.14 label-content-name-mismatch: day cells show only the date number. */
export function prefixDatepickerDayAriaLabels(calendar: ParentNode) {
  calendar
    .querySelectorAll<HTMLElement>(".react-datepicker__day")
    .forEach((day) => {
      const visible = day.textContent?.trim();
      if (!visible) return;

      const current = day.getAttribute("aria-label");
      if (!current || current.startsWith(`${visible},`)) return;

      day.setAttribute("aria-label", `${visible}, ${current}`);
    });
}
