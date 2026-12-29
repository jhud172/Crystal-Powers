import { ProjectArtwork } from "../portfolio/ProjectArtwork";
import { LiquidLightArtwork } from "./LiquidLightArtwork";
import { useEffect, useId, useRef, useState, type CSSProperties } from "react";
import { NavLink } from "react-router-dom";
import { useSiteTheme } from "../../app/Layout";
import { imageUrl, type PublicProject } from "../portfolio/projectApi";
import { useExperience } from "./ExperienceContext";

export type LiquidSettings = { colour: "coral" | "cyan" | "violet"; intensity: number; scale: number; duration: number; reduceEffects: boolean };
export const defaultLiquidSettings: LiquidSettings = { colour: "cyan", intensity: 96, scale: 100, duration: 750, reduceEffects: false };
type PreviewProject = { title: string; image: string; href: string };
type Props = { project?: PublicProject; settings?: LiquidSettings; previewProject?: PreviewProject };

/** CSS owns the ambient loop; the separate veil owns the reversible work reveal. */
function LightVeil({ open, settings, reduceEffects }: { open: boolean; settings: LiquidSettings; reduceEffects: boolean }) {
  const host = useRef<HTMLDivElement>(null);
  const veil = useRef<HTMLDivElement>(null);
  const timeline = useRef<Animation | null>(null);
  const [visible, setVisible] = useState(true);
  const [failed, setFailed] = useState(false);
  const policy = useExperience();
  const quiet = reduceEffects || settings.reduceEffects || policy.reducedMotion || !policy.pageVisible || !visible;
  useEffect(() => {
    if (!host.current || typeof IntersectionObserver !== "function") return;
    const observer = new IntersectionObserver(([entry]) => setVisible(entry.isIntersecting));
    observer.observe(host.current);
    return () => observer.disconnect();
  }, []);
  useEffect(() => {
    const node = veil.current;
    if (!node) return;
    const current = getComputedStyle(node);
    const from = { transform: current.transform, opacity: current.opacity };
    timeline.current?.cancel();
    const to = { transform: open ? "translate3d(18%, -12%, 0) scale(1.12)" : "translate3d(0, 0, 0) scale(1)", opacity: open ? "0.16" : "1" };
    node.style.transform = to.transform;
    node.style.opacity = to.opacity;
    if (!quiet && typeof node.animate === "function") {
      const animation = node.animate([from, to], { duration: settings.duration, easing: "cubic-bezier(.22, 1, .36, 1)" });
      timeline.current = animation;
      animation.onfinish = () => { if (timeline.current === animation) timeline.current = null; };
    }
    return () => {
      // Preserve the actual in-flight frame before cancellation so reversal
      // starts here rather than snapping to the old inline endpoint.
      if (timeline.current) {
        const frame = getComputedStyle(node);
        node.style.transform = frame.transform;
        node.style.opacity = frame.opacity;
        timeline.current.cancel();
        timeline.current = null;
      }
    };
  }, [open, settings.duration, quiet, failed]);
  const hue = settings.colour === "cyan" ? 195 : settings.colour === "violet" ? 255 : 0;
  const variables = { "--liquid-hue": `${hue}deg`, "--liquid-intensity": settings.intensity / 100, "--liquid-scale": settings.scale / 100 } as CSSProperties;
  return <div ref={host} className="liquid-light-art" style={variables} aria-hidden="true" data-failed={failed} data-ambient-paused={quiet}>
    {!failed && <div ref={veil} className="liquid-light-veil"><div className="liquid-light-flow"><LiquidLightArtwork alt="" priority onUnavailable={()=>setFailed(true)}/></div></div>}
  </div>;
}

export function LiquidLightHero({ project, settings = defaultLiquidSettings, previewProject }: Props) {
  const { theme } = useSiteTheme();
  const { reduceEffects, reducedMotion } = useExperience();
  const [open, setOpen] = useState(false);
  const revealId = useId();
  const light = ["clean", "fresh", "summer-vibes"].includes(theme);
  const [replay, setReplay] = useState(0);
  const opener = useRef<HTMLButtonElement>(null);
  const shown = previewProject ?? (project ? { title: project.content.title, image: project.content.coverMediaId ? imageUrl(project.content.coverMediaId) : "", href: `/portfolio/${project.slug}` } : null);
  const mobile = project?.content.screens?.mobile;
  const desktop = project?.content.screens?.desktop;
  const picture = desktop ? imageUrl(desktop.mediaId) : shown?.image;
  const canSwitch = mobile && desktop && mobile.mediaId !== desktop.mediaId;
  const phone = open && canSwitch;
  const calm = reduceEffects || reducedMotion || settings.reduceEffects;
  return <section className="liquid-hero" data-light={light} data-open={open} data-calm={calm} aria-labelledby="hero-title" onKeyDown={event => { if (event.key === "Escape" && open) { event.stopPropagation(); opener.current?.focus(); setOpen(false); } }}>
    <LightVeil key={replay} open={open} settings={settings} reduceEffects={reduceEffects} />
    <div className="liquid-hero-content">
      <div className="liquid-hero-copy">
        <h1 id="hero-title">Websites, apps <span>and bespoke systems.</span></h1>
        <p>Work directly with James at Crystal Powers, from the first sketch to the day your project goes live.</p>
        <div className="liquid-actions">
          <NavLink to="/contact" className="liquid-primary">Start a project <svg aria-hidden="true" viewBox="0 0 20 20" width="18" height="18" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round"><path d="M3 10h14m-6-6 6 6-6 6"/></svg></NavLink>
          <NavLink to="/portfolio" className="liquid-explore">View the work <svg aria-hidden="true" viewBox="0 0 20 20" width="17" height="17" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round"><path d="M3 10h14m-6-6 6 6-6 6"/></svg></NavLink>
        </div>
      </div>
      <div className="liquid-reveal" data-open={open}>
        <div className="liquid-window" data-phone={phone}>
          <div className="liquid-bar">
            <span className="window-mark" aria-hidden="true"><i/><i/><i/></span>
            <span>{!picture ? "Crystal Powers" : phone || project?.content.displayDevice === "phone" && !desktop ? "Mobile" : "Desktop"}</span>
            {picture && <button ref={opener} type="button" aria-expanded={open} aria-controls={revealId}
              onClick={event => { event.currentTarget.focus({ preventScroll: true }); setOpen(value => !value); }}>
              <span>{open ? "Close project preview" : canSwitch ? "View mobile" : "Preview selected work"}</span>
              <svg width="18" height="18" viewBox="0 0 24 24" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" fill="none" aria-hidden="true">
                {canSwitch ? <>
                  <rect className="preview-device" x="6" y="2" width="12" height="20" rx="2.5"/>
                  <path className="preview-stand" d="M10.5 18h3"/>
                </> : <path d={open ? "M5 5l14 14M5 19 19 5" : "M4 10V4h6m4 16h6v-6M4 4l16 16"}/>}
              </svg>
            </button>}
          </div>
          <div className="liquid-reveal-media">
            {picture ? <ProjectArtwork src={phone ? imageUrl(mobile.mediaId) : picture}
              alt={(phone ? mobile.alt : desktop?.alt || project?.content.coverAlt) || `${shown?.title} website preview`}
              loading="eager" retry /> :
              <div className="liquid-service-preview"><img alt="" src="/branding/crystal-powers-liquid-mark.svg" width="92" height="104" /></div>}
          </div>
        </div>
        <div className="liquid-reveal-copy">
          <h2>{shown?.title ?? "Services & pricing"}</h2>
          <NavLink to={shown?.href ?? "/services"} className="studio-text-link">{shown ? "Case study" : "Explore services"} <span aria-hidden="true">→</span></NavLink>
        </div>
        <div id={revealId} className="liquid-reveal-detail" hidden={!open}>
          {picture && open && <><p>{(phone ? project?.content.approach || mobile.alt : project?.content.overview) || "See the brief, the design and the finished work in the portfolio."}</p>
            <div className="liquid-reveal-controls">
              {!calm && <button type="button" onClick={() => setReplay(value => value + 1)}>Replay light effect</button>}
              <button type="button" onClick={() => {opener.current?.focus(); setOpen(false);}}>Close preview</button>
            </div></>}
        </div>
      </div>
    </div>
  </section>;
}
