import {
  MEET_TESTIMONIALS_HEADING,
  type MeetTestimonial,
} from "@booking-web/landing/meet-landing.copy";

/** Host quotes on /meet. Renders nothing until there is at least one. */
export function MeetTestimonials({
  testimonials,
}: {
  testimonials: readonly MeetTestimonial[];
}) {
  if (testimonials.length === 0) return null;
  return (
    <section
      aria-labelledby="meet-testimonials-heading"
      className="meet-section"
    >
      <div className="meet-reveal">
        <h2 id="meet-testimonials-heading" className="meet-h2">
          {MEET_TESTIMONIALS_HEADING}
        </h2>
      </div>
      <ul className="meet-features">
        {testimonials.map((testimonial) => (
          <li
            key={`${testimonial.name}-${testimonial.quote}`}
            className="meet-panel meet-reveal"
          >
            <figure>
              <blockquote>
                <p>{testimonial.quote}</p>
              </blockquote>
              <figcaption className="meet-small">
                {testimonial.name}, {testimonial.role}
              </figcaption>
            </figure>
          </li>
        ))}
      </ul>
    </section>
  );
}
