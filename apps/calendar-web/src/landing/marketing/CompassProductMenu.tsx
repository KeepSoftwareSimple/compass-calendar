import { CompassBrandMark } from "@web/landing/marketing/compass-brand-mark";
import { type MarketingProduct } from "@web/landing/marketing/marketing-masthead.presets";
import {
  MARKETING_PRODUCT_MENU_ITEMS,
  type MarketingProductMenuItem,
} from "@web/landing/marketing/marketing-product-menu.copy";
import { useCompassProductMenu } from "@web/landing/marketing/use-compass-product-menu";

function MenuLink({
  item,
  current,
  onChoose,
}: {
  item: MarketingProductMenuItem;
  current: MarketingProduct;
  onChoose: () => void;
}) {
  const isCurrent = item.id === current;
  return (
    <div role="none">
      <a
        role="menuitem"
        className="compass-product-menu__item"
        data-compass-product-menu-item
        href={item.href}
        aria-current={isCurrent ? "page" : undefined}
        onClick={onChoose}
      >
        {item.label}
      </a>
    </div>
  );
}

export function CompassProductMenu({
  current,
  mobileBrandSuffix,
}: {
  current: MarketingProduct;
  mobileBrandSuffix?: string;
}) {
  const { menuId, open, close, toggle, rootRef, triggerRef } =
    useCompassProductMenu();

  return (
    <div
      className="compass-product-menu"
      ref={rootRef}
      data-compass-product-menu
    >
      <button
        type="button"
        className="brand-name compass-product-menu__trigger"
        ref={triggerRef}
        data-compass-product-menu-trigger
        aria-haspopup="menu"
        aria-expanded={open}
        aria-controls={menuId}
        onClick={toggle}
      >
        <CompassBrandMark />
        COMPASS
        {mobileBrandSuffix ? (
          <span className="mobile-brand" aria-hidden="true">
            {" "}
            {mobileBrandSuffix}
          </span>
        ) : null}
        <span className="compass-product-menu__caret" aria-hidden="true">
          ▾
        </span>
      </button>
      <div
        id={menuId}
        className="compass-product-menu__panel"
        data-compass-product-menu-panel
        role="menu"
        hidden={!open}
      >
        {MARKETING_PRODUCT_MENU_ITEMS.map((item) => (
          <MenuLink
            key={item.id}
            item={item}
            current={current}
            onChoose={close}
          />
        ))}
      </div>
    </div>
  );
}
