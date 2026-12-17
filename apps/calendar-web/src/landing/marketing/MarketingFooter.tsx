import {
  MARKETING_FOOTER_COMPANY,
  MARKETING_FOOTER_GROUPS,
  MARKETING_FOOTER_LEGAL,
  MARKETING_FOOTER_TAGLINE,
} from "@web/landing/marketing/marketing-footer.copy";

/** Shared footer for every marketing page: grouped links, then the legal bar. */
export function MarketingFooter() {
  return (
    <footer className="site-footer">
      <div className="site-footer-inner">
        <nav aria-label="More about Compass">
          <a className="site-footer-home" href="/">
            Compass
          </a>
          <p className="site-footer-tagline">{MARKETING_FOOTER_TAGLINE}</p>
          <div className="site-footer-groups">
            {MARKETING_FOOTER_GROUPS.map((group) => (
              <div key={group.title} className="site-footer-group">
                <h2>{group.title}</h2>
                <ul>
                  {group.links.map((link) => (
                    <li key={link.label}>
                      <a href={link.href}>{link.label}</a>
                    </li>
                  ))}
                </ul>
              </div>
            ))}
          </div>
        </nav>
        <div className="site-footer-bottom">
          <p>
            © {new Date().getFullYear()} {MARKETING_FOOTER_COMPANY}
          </p>
          <nav aria-label="Legal">
            {MARKETING_FOOTER_LEGAL.map((link) => (
              <a key={link.label} href={link.href}>
                {link.label}
              </a>
            ))}
          </nav>
        </div>
      </div>
    </footer>
  );
}
