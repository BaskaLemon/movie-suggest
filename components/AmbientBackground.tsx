"use client";

import { useEffect } from "react";

// While the page scrolls, the background's slow drift pauses (resuming 200ms after the last
// scroll event): a moving full-screen layer means recompositing every frame, and the
// header's blur has to be redone too. A 40-second drift pausing for a moment isn't visible.
export function AmbientBackground() {
  useEffect(() => {
    const root = document.documentElement;
    let timer: ReturnType<typeof setTimeout> | undefined;
    const onScroll = () => {
      if (!timer) root.classList.add("is-scrolling");
      clearTimeout(timer);
      timer = setTimeout(() => {
        root.classList.remove("is-scrolling");
        timer = undefined;
      }, 200);
    };
    // Capture phase catches horizontal scrolling inside movie rows as well as the page.
    window.addEventListener("scroll", onScroll, { passive: true, capture: true });
    return () => {
      window.removeEventListener("scroll", onScroll, { capture: true });
      clearTimeout(timer);
      root.classList.remove("is-scrolling");
    };
  }, []);

  return (
    <div className="ambient" aria-hidden>
      <div className="glow g1" />
      <div className="glow g2" />
      <div className="grain" />
    </div>
  );
}
