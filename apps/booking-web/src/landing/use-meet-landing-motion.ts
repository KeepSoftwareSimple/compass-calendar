import { type RefObject, useEffect } from "react";

const REVEAL_SELECTOR = ".meet-reveal, .meet-stagger";

/**
 * Scroll reveals and parallax for the /meet landing. Does nothing when the
 * visitor prefers reduced motion, so the page stays still and fully shown.
 */
export function useMeetLandingMotion(rootRef: RefObject<HTMLElement | null>) {
  useEffect(() => {
    const root = rootRef.current;
    if (!root || typeof window.matchMedia !== "function") return;
    if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) return;
    if (typeof IntersectionObserver === "undefined") return;

    // What is already on screen stays put; only what scrolls in animates.
    const pending = [
      ...root.querySelectorAll<HTMLElement>(REVEAL_SELECTOR),
    ].filter((element) => {
      const onScreen = element.getBoundingClientRect().top < window.innerHeight;
      if (onScreen) element.classList.add("is-shown");
      return !onScreen;
    });
    root.classList.add("meet-motion");

    const observer = new IntersectionObserver(
      (entries) => {
        for (const entry of entries) {
          if (!entry.isIntersecting) continue;
          entry.target.classList.add("is-shown");
          observer.unobserve(entry.target);
        }
      },
      { rootMargin: "0px 0px -12% 0px" },
    );
    for (const element of pending) observer.observe(element);

    let frame = 0;
    const paintScroll = () => {
      frame = 0;
      root.style.setProperty(
        "--meet-scroll",
        String(Math.min(window.scrollY, 1600)),
      );
    };
    const onScroll = () => {
      if (!frame) frame = requestAnimationFrame(paintScroll);
    };
    const onPointer = (event: PointerEvent) => {
      const x = (event.clientX / window.innerWidth) * 2 - 1;
      const y = (event.clientY / window.innerHeight) * 2 - 1;
      root.style.setProperty("--meet-px", x.toFixed(3));
      root.style.setProperty("--meet-py", y.toFixed(3));
    };
    const finePointer = window.matchMedia("(pointer: fine)").matches;

    paintScroll();
    window.addEventListener("scroll", onScroll, { passive: true });
    if (finePointer) {
      window.addEventListener("pointermove", onPointer, { passive: true });
    }

    return () => {
      observer.disconnect();
      cancelAnimationFrame(frame);
      window.removeEventListener("scroll", onScroll);
      window.removeEventListener("pointermove", onPointer);
      root.classList.remove("meet-motion");
    };
  }, [rootRef]);
}
