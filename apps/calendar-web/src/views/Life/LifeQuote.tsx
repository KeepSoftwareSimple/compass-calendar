import { useState } from "react";
import { getRandomLifeQuote } from "@core/life/life-quotes";

export function LifeQuote() {
  const [quote] = useState(() => getRandomLifeQuote());

  return (
    <section className="shrink-0 text-text-muted">
      <blockquote className="italic">{quote}</blockquote>
    </section>
  );
}
