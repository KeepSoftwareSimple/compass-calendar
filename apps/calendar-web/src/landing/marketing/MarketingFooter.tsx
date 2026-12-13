import { PixelPirate } from "@web/components/WelcomeModal/PixelPirate";

export function MarketingFooter({ signupHref }: { signupHref: string }) {
  return (
    <footer className="site-footer">
      <div className="site-footer-inner">
        <nav aria-label="More about Compass">
          <span className="site-pirate">
            <PixelPirate decorative />
          </span>
          <a
            className="desktop-auth-link"
            data-signup
            data-calendar-link
            href={signupHref}
          >
            Create an account
          </a>
          <a href="/pricing" target="_blank" rel="noopener noreferrer">
            Pricing
          </a>
          <a href="/for/bujo">For BuJo</a>
          <a href="/blog">Blog</a>
          <a href="https://docs.compasscalendar.com/docs">Docs</a>
          <a
            href="https://github.com/KeepSoftwareSimple/compass-calendar"
            target="_blank"
            rel="noopener noreferrer"
          >
            src
          </a>
        </nav>
        <nav aria-label="Legal">
          <a href="https://www.compasscalendar.com/privacy">Privacy</a>
          <a href="https://www.compasscalendar.com/terms">Terms</a>
        </nav>
      </div>
    </footer>
  );
}
