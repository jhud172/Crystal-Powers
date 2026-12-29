import { useId, useLayoutEffect, useRef, type CSSProperties, type KeyboardEvent, type ReactNode } from "react";
import { useExperience } from "../features/experience/ExperienceContext";
import "../styles/base/section-slider.css";

type Slide = {
  id: string;
  label: string;
  icon?: ReactNode;
  content: ReactNode;
};

export function SectionSlider({ label, slides, activeId, onChange }: {
  label: string;
  slides: readonly [Slide, ...Slide[]];
  activeId: string;
  onChange: (id: string) => void;
}) {
  const id = useId();
  const active = Math.max(0, slides.findIndex(slide => slide.id === activeId));
  const tabs = useRef<Array<HTMLButtonElement | null>>([]);
  const panels = useRef<Array<HTMLElement | null>>([]);
  const viewport = useRef<HTMLDivElement>(null);
  const previous = useRef(active);
  const gesture = useRef<{ x: number; y: number; offset: number; width: number } | null>(null);
  const { reducedMotion } = useExperience();

  function showDrag(offset: number) {
    const frame = viewport.current;
    if (!frame) return;
    frame.toggleAttribute("data-dragging", Boolean(offset));
    if (offset) frame.style.setProperty("--slider-drag", offset + "px");
    else frame.style.removeProperty("--slider-drag");
  }

  function releaseDrag() {
    gesture.current = null;
    showDrag(0);
  }

  useLayoutEffect(() => {
    const shown = panels.current[active];
    const frame = viewport.current;
    if (!shown || !frame) return;
    releaseDrag();
    // Move and resize together. Longer jumps show the intervening sections, capped for rapid input.
    const distance = Math.abs(active - previous.current);
    previous.current = active;
    frame.style.setProperty("--slider-duration", Math.min(620, 260 + Math.max(1, distance) * 120) + "ms");
    const fit = () => frame.style.setProperty("--slider-height", shown.getBoundingClientRect().height + "px");
    fit();
    const observer = new ResizeObserver(fit);
    observer.observe(shown);
    return () => observer.disconnect();
  }, [active, reducedMotion]);

  function onTabKey(event: KeyboardEvent<HTMLButtonElement>, index: number) {
    const target = {
      ArrowLeft: (index + slides.length - 1) % slides.length,
      ArrowRight: (index + 1) % slides.length,
      Home: 0,
      End: slides.length - 1
    }[event.key];
    if (target === undefined) return;
    event.preventDefault();
    tabs.current[target]?.focus({ preventScroll: true });
    onChange(slides[target].id);
  }

  return <section className="section-slider" aria-label={label} data-reduced={reducedMotion}>
    <div className="section-slider-nav" role="tablist" aria-label={label}>
      {slides.map((slide, index) => <button key={slide.id} type="button" role="tab"
        ref={button => { tabs.current[index] = button; }}
        id={id + "-tab-" + slide.id} aria-controls={id + "-panel-" + slide.id}
        aria-selected={index === active} tabIndex={index === active ? 0 : -1}
        onKeyDown={event => onTabKey(event, index)} onClick={() => onChange(slide.id)}>
        {slide.icon && <span className="section-slider-icon" aria-hidden="true">{slide.icon}</span>}
        <span>{slide.label}</span>
      </button>)}
    </div>
    <div className="section-slider-viewport" ref={viewport}
      onTouchStart={event => {
        releaseDrag();
        const touch = event.touches[0];
        if (event.touches.length === 1 && touch) gesture.current = { x: touch.clientX, y: touch.clientY, offset: 0, width: 0 };
      }}
      onTouchMove={event => {
        const start = gesture.current;
        const touch = event.touches[0];
        if (!start || !touch || reducedMotion) return;
        const dx = touch.clientX - start.x;
        const dy = touch.clientY - start.y;
        if (Math.abs(dy) > 10 && Math.abs(dy) > Math.abs(dx)) return releaseDrag();
        const horizontal = Math.abs(dx) >= Math.max(8, Math.abs(dy) * 1.5);
        const frame = event.currentTarget;
        const panel = panels.current[active];
        if (!horizontal || !panel || !slides[active + (dx < 0 ? 1 : -1)]) return showDrag(0);
        // Pick up an interrupted transition where the finger finds it, without snapping to its end.
        if (!frame.hasAttribute("data-dragging")) {
          start.offset = panel.getBoundingClientRect().left - frame.getBoundingClientRect().left - frame.clientLeft;
          start.width = frame.clientWidth;
        }
        const min = (active + 1 - slides.length) * start.width;
        showDrag(Math.max(min, Math.min(active * start.width, start.offset + dx)));
      }}
      onTouchCancel={releaseDrag}
      onTouchEnd={event => {
        const start = gesture.current;
        releaseDrag();
        const touch = event.changedTouches[0];
        if (!start || !touch) return;
        const dx = touch.clientX - start.x;
        if (Math.abs(dx) < 55 || Math.abs(dx) < Math.abs(touch.clientY - start.y) * 1.5) return;
        const target = active + (dx < 0 ? 1 : -1);
        const next = slides[target];
        if (!next) return;
        if (panels.current[active]?.contains(document.activeElement) || tabs.current[active] === document.activeElement) {
          tabs.current[target]?.focus({ preventScroll: true });
        }
        onChange(next.id);
      }}>
      <div className="section-slider-track" style={{ "--slider-position": active * -100 + "%" } as CSSProperties}>
        {slides.map((slide, index) => <section key={slide.id} className="section-slider-panel"
          ref={panel => { panels.current[index] = panel; }}
          id={id + "-panel-" + slide.id} role="tabpanel" aria-labelledby={id + "-tab-" + slide.id}
          tabIndex={index === active ? 0 : -1} inert={index !== active} aria-hidden={index !== active}>
          {slide.content}
        </section>)}
      </div>
    </div>
  </section>;
}
