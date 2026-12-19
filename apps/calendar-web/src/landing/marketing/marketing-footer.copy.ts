export type MarketingFooterLink = { label: string; href: string };

export const MARKETING_FOOTER_TAGLINE = "Scheduling apps for masters of time.";

export const MARKETING_FOOTER_COMPANY = "SIMPLE SOFTWARE LLC";

export const MARKETING_FOOTER_GROUPS: {
  title: string;
  links: MarketingFooterLink[];
}[] = [
  {
    title: "Product",
    links: [
      { label: "Compass Calendar", href: "/calendar" },
      { label: "Compass Meet", href: "/meet" },
      { label: "Pricing", href: "/pricing" },
      { label: "Changelog", href: "/changelog" },
    ],
  },
  {
    title: "Compare",
    links: [
      { label: "Calendly alternative", href: "/calendly-alternative" },
      { label: "SavvyCal alternative", href: "/savvycal-alternative" },
      { label: "TidyCal alternative", href: "/tidycal-alternative" },
    ],
  },
  {
    title: "Resources",
    links: [
      { label: "Guides", href: "/guides" },
      { label: "Docs", href: "https://docs.compasscalendar.com/docs" },
      { label: "Blog", href: "/blog" },
      { label: "Newsletter", href: "https://www.keepsoftwaresimple.com" },
    ],
  },
  {
    title: "Company",
    links: [
      { label: "About", href: "/about" },
      {
        label: "Source code",
        href: "https://github.com/KeepSoftwareSimple/compass-calendar",
      },
    ],
  },
];

export const MARKETING_FOOTER_LEGAL: MarketingFooterLink[] = [
  { label: "Privacy", href: "https://www.compasscalendar.com/privacy" },
  { label: "Terms", href: "https://www.compasscalendar.com/terms" },
];
