import { useEffect, useRef } from "react";
import { CompassProductMenu } from "@web/landing/marketing/CompassProductMenu";
import { type MarketingMastheadConfig } from "@web/landing/marketing/marketing-masthead.presets";
import { startMastheadClock } from "@web/landing/marketing/masthead-clock";

/** Live service status for pages React renders, like /meet. */
export type MastheadLiveStatus = {
  /** Better Stack's aggregate state, or null until the feed has loaded. */
  state: string | null;
  href: string;
};

const LIVE_STATUS_LABELS: Record<string, string> = {
  operational: "All clear",
  degraded: "Degraded",
  downtime: "Outage",
  maintenance: "Maintenance",
};

export function MarketingMasthead({
  config,
  loginHref,
  loginKeyShortcuts = "Alt+L",
  loginId,
  statusDot = false,
  liveStatus,
}: {
  config: MarketingMastheadConfig;
  loginHref: string;
  loginKeyShortcuts?: string;
  loginId?: string;
  /** Static pages wrap this dot in the live service status at build time. */
  statusDot?: boolean;
  liveStatus?: MastheadLiveStatus;
}) {
  const { currentProduct, leaf, pathPrefix } = config;
  const clockRef = useRef<HTMLSpanElement>(null);
  useEffect(
    () => (clockRef.current ? startMastheadClock(clockRef.current) : undefined),
    [],
  );

  return (
    <header className="masthead">
      <div className="masthead-inner">
        <nav className="masthead-brand masthead-path" aria-label="Breadcrumb">
          <CompassProductMenu current={currentProduct} />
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
        <div className="masthead-end">
          {statusDot ? (
            <span className="status-dot" aria-hidden="true" />
          ) : null}
          {liveStatus ? (
            <a
              className="status-dot-link"
              href={liveStatus.href}
              target="_blank"
              rel="noopener noreferrer"
              data-state={liveStatus.state ?? "unknown"}
            >
              <span className="status-dot" aria-hidden="true" />
              <span className="sr-only">
                Service status:{" "}
                {(liveStatus.state && LIVE_STATUS_LABELS[liveStatus.state]) ??
                  "Status unavailable"}{" "}
                (opens in a new tab)
              </span>
            </a>
          ) : null}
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
          <span className="masthead-clock" ref={clockRef} data-masthead-clock />
        </div>
      </div>
    </header>
  );
}
