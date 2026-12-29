import { useLayoutEffect, useRef, type PropsWithChildren } from "react";
import { useExperience } from "../experience/ExperienceContext";
import "./enquiryStep.css";

/** Keep a single live set of fields, even during rapid changes and history navigation. */
export function EnquiryStep({ index, children }: PropsWithChildren<{ index: number | null }>) {
  const { reducedMotion, lightMotion, pageVisible } = useExperience();
  const panel = useRef<HTMLDivElement>(null);
  const previous = useRef(index);

  useLayoutEffect(() => {
    const from = previous.current;
    previous.current = index;
    if (from === null || index === null || index === from || reducedMotion || !pageVisible || !panel.current?.animate) return;

    const distance = Math.min(Math.abs(index - from), 4);
    const offset = Math.sign(index - from) * (lightMotion ? 10 : 22) * distance;
    const slide = panel.current.animate([
      { transform: `translateX(${offset}px)`, opacity: 0.82 },
      { transform: "none", opacity: 1 }
    ], {
      duration: (lightMotion ? 135 : 195) + 35 * distance,
      easing: "cubic-bezier(.2,.75,.2,1)"
    });
    return () => slide.cancel();
  }, [index, lightMotion, pageVisible, reducedMotion]);

  if (index === null) return <>{children}</>;
  return <div className="enquiry-step-window"><div ref={panel}>{children}</div></div>;
}
