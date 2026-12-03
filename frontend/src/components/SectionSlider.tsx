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
  const gesture = useRef<{ x: number; y: number } | null>(null);
  const { reducedMotion } = useExperience();

  useLayoutEffect(() => {
    const shown = panels.current[active];
    const frame = viewport.current;
    if (!shown || !frame) return;
    const fit = () => frame.style.setProperty("--slider-height", shown.getBoundingClientRect().height + "px");
    fit();
    const observer = new ResizeObserver(fit);
    observer.observe(shown);
    return () => observer.disconnect();
  }, [active]);

  function onTabKey(event: KeyboardEvent<HTMLButtonElement>) {
    const target = {
      ArrowLeft: (active + slides.length - 1) % slides.length,
      ArrowRight: (active + 1) % slides.length,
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
        onKeyDown={onTabKey} onClick={() => onChange(slide.id)}>
        {slide.icon && <span className="section-slider-icon" aria-hidden="true">{slide.icon}</span>}
        <span>{slide.label}</span>
      </button>)}
    </div>
    <div className="section-slider-viewport" ref={viewport}
      onTouchStart={event => {
        const touch = event.touches[0];
        gesture.current = event.touches.length === 1 && touch ? { x: touch.clientX, y: touch.clientY } : null;
      }}
      onTouchCancel={() => { gesture.current = null; }}
      onTouchEnd={event => {
        const start = gesture.current;
        gesture.current = null;
        const touch = event.changedTouches[0];
        if (!start || !touch) return;
        const dx = touch.clientX - start.x;
        if (Math.abs(dx) < 55 || Math.abs(dx) < Math.abs(touch.clientY - start.y) * 1.5) return;
        const next = slides[active + (dx < 0 ? 1 : -1)];
        if (next) onChange(next.id);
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
