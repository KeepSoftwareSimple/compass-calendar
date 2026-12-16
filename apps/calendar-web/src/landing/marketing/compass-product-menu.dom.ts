import { MARKETING_PRODUCT_MENU_ITEMS } from "@web/landing/marketing/marketing-product-menu.copy";
import { startMastheadClock } from "@web/landing/marketing/masthead-clock";

/**
 * Wires pre-rendered product menus on static marketing pages (no React root).
 */
export function wireCompassProductMenus(root: ParentNode = document): void {
  for (const menu of root.querySelectorAll("[data-compass-product-menu]")) {
    if (!(menu instanceof HTMLElement)) continue;
    if (menu.dataset.compassProductMenuWired === "true") continue;
    menu.dataset.compassProductMenuWired = "true";

    const trigger = menu.querySelector<HTMLButtonElement>(
      "[data-compass-product-menu-trigger]",
    );
    const panel = menu.querySelector<HTMLElement>(
      "[data-compass-product-menu-panel]",
    );
    if (!trigger || !panel) continue;

    const close = () => {
      trigger.setAttribute("aria-expanded", "false");
      panel.hidden = true;
    };

    const open = () => {
      trigger.setAttribute("aria-expanded", "true");
      panel.hidden = false;
    };

    trigger.addEventListener("click", () => {
      if (trigger.getAttribute("aria-expanded") === "true") {
        close();
      } else {
        open();
      }
    });

    panel.addEventListener("click", (event) => {
      const target = event.target;
      if (target instanceof HTMLAnchorElement) {
        close();
      }
    });

    document.addEventListener("pointerdown", (event) => {
      if (!menu.contains(event.target as Node)) {
        close();
      }
    });

    document.addEventListener("keydown", (event) => {
      if (
        event.key === "Escape" &&
        trigger.getAttribute("aria-expanded") === "true"
      ) {
        event.preventDefault();
        close();
        trigger.focus();
      }
    });

    // Sanity check static markup matches shared menu items.
    const links = panel.querySelectorAll("[data-compass-product-menu-item]");
    if (links.length !== MARKETING_PRODUCT_MENU_ITEMS.length) {
      console.warn("Compass product menu markup is out of sync with copy");
    }
  }
}

if (typeof document !== "undefined") {
  wireCompassProductMenus();
  for (const clock of document.querySelectorAll<HTMLElement>(
    "[data-masthead-clock]",
  )) {
    startMastheadClock(clock);
  }
}
