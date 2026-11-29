import { useState } from "react";
import { getRandomLifeQuote } from "@core/life/life-quotes";

/** Quotes are stored as `“Text.” (Author)`. */
function splitQuote(quote: string) {
  const match = /^(.*)\s\(([^)]+)\)$/.exec(quote);
  return match ? { text: match[1]!, author: match[2] } : { text: quote };
}

export function LifeQuote() {
  const [quote] = useState(() => splitQuote(getRandomLifeQuote()));

  return (
    <figure className="flex flex-col gap-1 rounded-lg bg-surface-overlay p-3">
      <blockquote className="text-text">{quote.text}</blockquote>
      {quote.author && (
        <figcaption className="text-text-muted text-xs">
          {quote.author}
        </figcaption>
      )}
    </figure>
  );
}
