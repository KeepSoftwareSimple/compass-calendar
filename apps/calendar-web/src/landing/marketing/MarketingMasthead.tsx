import { CompassProductMenu } from "@web/landing/marketing/CompassProductMenu";
import { type MarketingMastheadConfig } from "@web/landing/marketing/marketing-masthead.presets";

export function MarketingMasthead({
  config,
  loginHref,
  loginKeyShortcuts = "Alt+L",
  loginId,
}: {
  config: MarketingMastheadConfig;
  loginHref: string;
  loginKeyShortcuts?: string;
  loginId?: string;
}) {
  const { currentProduct, leaf, pathPrefix, mobileBrandSuffix } = config;

  return (
    <header className="masthead">
      <div className="masthead-inner">
        <nav className="masthead-brand masthead-path" aria-label="Breadcrumb">
          <CompassProductMenu
            current={currentProduct}
            mobileBrandSuffix={mobileBrandSuffix}
          />
          {pathPrefix?.map((segment) => (
            <span
              key={segment.href}
              className="masthead-path__segment desktop-brand"
            >
              <span className="dim" aria-hidden="true">
                /
              </span>
              <a className="dim" href={segment.href}>
                {segment.label}
              </a>
            </span>
          ))}
          <span className="masthead-path__leaf desktop-brand">
            <span className="dim" aria-hidden="true">
              /
            </span>
            <span className="dim" aria-current="page">
              {leaf}
            </span>
          </span>
        </nav>
        <a
          className="desktop-auth-link"
          data-calendar-link
          href={loginHref}
          id={loginId}
          aria-keyshortcuts={loginKeyShortcuts}
        >
          Log in
          <kbd className="demo-keycap desktop-key" data-command-keycap hidden>
            <span data-alt-label data-modifier-token="alt">
              Alt
            </span>{" "}
            <span className="chord-end">L</span>
          </kbd>
        </a>
      </div>
    </header>
  );
}
