import { hasVisitDraft, useEnquiry } from "../features/contact/EnquiryContext";
import { AppearanceTransition } from "./AppearanceTransition";
import { useAppearanceTransition } from "./useAppearanceTransition";
import { SupportHelp } from "../features/support/SupportHelp";
import { BrandIdentity } from "../features/experience/BrandIdentity";
import { SiteFooter } from "./SiteFooter";
import { createContext, PropsWithChildren, useContext, useEffect, useLayoutEffect, useMemo, useRef, useState } from "react";
import { NavLink, useLocation, useNavigationType } from "react-router-dom";
import { appearanceOptions, defaultTheme, getThemeAssets, isThemeId, navItems, ThemeAssets, ThemeId, themes } from "../data/site";
import { MotionScope } from "../features/experience/MotionScope";
import { ExperienceProvider } from "../features/experience/ExperienceContext";
import { useEffectsPreference } from "../hooks/useEffectsPreference";
import { AppearanceQuality } from "../features/experience/AppearanceQuality";
import { THREE_D_SCREEN_QUERY } from "../features/experience/screenPolicy";
import { useMediaQuery } from "../hooks/useMediaQuery";
import { RouteMetadata } from "./RouteMetadata";

type SiteThemeContextValue = { theme: ThemeId; setTheme: (theme: ThemeId) => void; assets: ThemeAssets };
const SiteThemeContext = createContext<SiteThemeContextValue | null>(null);
export function useSiteTheme() {
  return useContext(SiteThemeContext) ?? { theme: defaultTheme, setTheme: (_theme: ThemeId) => {}, assets: getThemeAssets(defaultTheme) };
}

function initialTheme(): ThemeId | null {
  if (typeof document === "undefined") return null;
  try {
    const value = document.cookie.split(";").map((item) => item.trim()).find((item) => item.startsWith("crystal_theme="))?.slice(14);
    const decoded = decodeURIComponent(value ?? "");
    return isThemeId(decoded) ? decoded : null;
  } catch { return null; }
}

/** Keep the inert surface just long enough to reverse the same reveal on close. */
function useHeaderPanel<T extends HTMLElement>(open: boolean, reduced: boolean) {
  const button = useRef<HTMLButtonElement>(null);
  const panel = useRef<T>(null);
  const [retained, setRetained] = useState(false);
  const mounted = open || (retained && !reduced);

  useLayoutEffect(() => {
    if (!open || reduced) {
      if (!mounted) { setRetained(false); return; }
      const timeout = window.setTimeout(() => setRetained(false), 240);
      return () => window.clearTimeout(timeout);
    }
    setRetained(true);
    const anchor = () => {
      if (!button.current || !panel.current) return;
      const trigger = button.current.getBoundingClientRect();
      const offset = trigger.left + trigger.width / 2 - panel.current.getBoundingClientRect().left;
      panel.current.style.setProperty("--panel-origin", offset + "px");
    };
    anchor();
    // Resolve the collapsed geometry before opening, including on narrow touch screens.
    if (panel.current && !panel.current.hasAttribute("data-anchored")) {
      void getComputedStyle(panel.current).maskSize;
      panel.current.dataset.anchored = "";
    }
    window.addEventListener("resize", anchor);
    return () => window.removeEventListener("resize", anchor);
  }, [open, reduced, mounted]);
  return { panel, button, mounted };
}

export function CrystalMark() {
  return <svg viewBox="0 0 40 48" fill="none" aria-hidden="true"><path d="M20 2 35 13v22L20 46 5 35V13L20 2Z" stroke="currentColor" strokeWidth="1.4" /><path d="m20 2 7 15-7 29-7-29 7-15ZM5 13l8 4 14 0 8-4M5 35l15-9 15 9" stroke="currentColor" strokeWidth="1" /></svg>;
}

/** Read the visit-only draft here so typing never re-renders the whole shell. */
function EnquiryShortcut() {
  const enquiry = useEnquiry();
  const hasDraft = hasVisitDraft(enquiry);
  const label = enquiry.sending ? "View enquiry" : hasDraft ? "Return to draft" : "Start a project";
  return <NavLink to="/contact" className="studio-header-contact" aria-label={label} data-draft={hasDraft}>
    <span className="studio-project-label">{label}</span>
    <span aria-hidden="true">{hasDraft ? <svg width="17" height="17" viewBox="0 0 20 20" fill="none" stroke="currentColor" strokeLinecap="round" strokeLinejoin="round" strokeWidth="1.6">
      <path d="m4 12 10-10 4 4L8 16l-5 1zM12 4l4 4M12 17h5" />
    </svg> : <svg width="18" height="18" viewBox="0 0 20 20" fill="none" stroke="currentColor" strokeLinecap="round" strokeLinejoin="round" strokeWidth="1.65">
      <path d="M5 15 15 5M5 5h10v10" />
    </svg>}</span>
  </NavLink>;
}

export function Layout({ children, owner = false }: PropsWithChildren<{ owner?: boolean }>) {
  const location = useLocation();
  const { reduceEffects, setReduceEffects, renderQuality, setRenderQuality } = useEffectsPreference();
  const tabletScreen = useMediaQuery(THREE_D_SCREEN_QUERY);
  const navigationType = useNavigationType();
  const reducedMotion = useMediaQuery("(prefers-reduced-motion: reduce)");
  const systemTheme = useMediaQuery("(prefers-color-scheme: dark)") ? "futuristic" : defaultTheme;
  const reduced = reduceEffects || reducedMotion;
  const { theme, savedTheme, change, setTheme, cancel } = useAppearanceTransition(initialTheme, systemTheme, reduced);
  const previousTheme = useRef(savedTheme);
  const [menuOpen, setMenuOpen] = useState(false);
  const [appearanceOpen, setAppearanceOpen] = useState(false);
  const { button: menuButton, panel: menuPanel, mounted: showMenu } = useHeaderPanel<HTMLElement>(menuOpen, reduced || appearanceOpen);
  const { button: appearanceButton, panel: appearancePanel, mounted: showAppearance } = useHeaderPanel<HTMLDivElement>(appearanceOpen, reduced || menuOpen);
  const desktop = useMediaQuery("(min-width: 1051px)");
  useLayoutEffect(() => { if (desktop) setMenuOpen(false); }, [desktop]);
  const main = useRef<HTMLElement>(null);
  const header = useRef<HTMLElement>(null);
  const previousPath = useRef<string | null>(null);
  const light = ["clean", "fresh", "summer-vibes"].includes(theme);
  const value = useMemo(() => ({ theme, setTheme, assets: getThemeAssets(theme) }), [theme, setTheme]);

  useLayoutEffect(() => {
    // Commit related foreground/background roles together. Hover transitions
    // otherwise interpolate an old surface under the new foreground colour.
    document.body.classList.add("theme-changing");
    document.body.dataset.theme = theme;
    document.body.classList.add("theme-ready");
    document.querySelector('meta[name="theme-color"]')?.setAttribute("content", themes.find(item => item.id === theme)!.color);
    let settledFrame = 0;
    const firstFrame = requestAnimationFrame(() => { settledFrame = requestAnimationFrame(() => document.body.classList.remove("theme-changing")); });
    return () => { cancelAnimationFrame(firstFrame); cancelAnimationFrame(settledFrame); document.body.classList.remove("theme-changing"); };
  }, [theme, light]);
  useLayoutEffect(() => {
    if (previousTheme.current === savedTheme) return;
    previousTheme.current = savedTheme;
    try {
      document.cookie = savedTheme
        ? `crystal_theme=${encodeURIComponent(savedTheme)}; Max-Age=31536000; Path=/; SameSite=Lax`
        : "crystal_theme=; Max-Age=0; Path=/; SameSite=Lax";
    } catch (error) {
      // The current tab can still use a theme when the browser denies storage.
      if (!(error instanceof DOMException && error.name === "SecurityError")) throw error;
    }
  }, [savedTheme]);
  useLayoutEffect(() => {
    // Move route focus before first paint so it cannot steal the first field edit.
    // Query-only builder/history changes own their field and heading focus.
    // A POP/PUSH change alone must not move it to the shared main element.
    if (previousPath.current === location.pathname) return;
    const firstRoute = previousPath.current === null;
    previousPath.current = location.pathname;
    setMenuOpen(false); setAppearanceOpen(false);
    if (firstRoute) return;
    if (navigationType !== "POP") window.scrollTo({ top: 0, behavior: "instant" });
    main.current?.focus({ preventScroll: true });
  }, [location.pathname, navigationType]);
  useEffect(() => {
    const target = header.current;
    if (!target || owner || reducedMotion || reduceEffects) return;
    let lastTop = -1;
    let frame = 0;

    function update(force = false) {
      const page = document.scrollingElement;
      if (!page) return;
      // Tab changes can resize the document while the reader stays in place.
      const top = page.scrollTop;
      if (!force && top === lastTop) return;
      lastTop = top;
      const range = page.scrollHeight - page.clientHeight;
      const progress = range > 0 ? Math.max(0, Math.min(1, top / range)) : 0;
      target?.style.setProperty("--studio-reading-progress", String(progress));
    }

    function onScroll() {
      if (frame) return;
      frame = requestAnimationFrame(() => { frame = 0; update(); });
    }

    const refresh = () => update(true);
    refresh();
    const contentResize = new ResizeObserver(refresh);
    contentResize.observe(document.body);
    window.addEventListener("scroll", onScroll, { passive: true });
    window.addEventListener("resize", refresh);
    window.addEventListener("pageshow", refresh);
    return () => {
      cancelAnimationFrame(frame);
      contentResize.disconnect();
      window.removeEventListener("scroll", onScroll);
      window.removeEventListener("resize", refresh);
      window.removeEventListener("pageshow", refresh);
      target.style.removeProperty("--studio-reading-progress");
    };
  }, [location.pathname, owner, reducedMotion, reduceEffects]);

  // When the transition dialog leaves, Escape belongs to the picker immediately.
  useLayoutEffect(() => {
    function escape(event: KeyboardEvent) {
      if (event.key !== "Escape" || change) return;
      if (menuOpen) { setMenuOpen(false); menuButton.current?.focus(); }
      if (appearanceOpen) { setAppearanceOpen(false); appearanceButton.current?.focus(); }
    }
    window.addEventListener("keydown", escape);
    return () => window.removeEventListener("keydown", escape);
  }, [menuOpen, appearanceOpen, change, appearanceButton, menuButton]);
  useEffect(() => {
    if (change || (!menuOpen && !appearanceOpen)) return;
    const outside = (event: PointerEvent | FocusEvent) => {
      if (!(event.target instanceof Node)) return;
      if (event.target instanceof Element && event.target.closest(".appearance-transition")) return;
      if (appearanceOpen && !document.getElementById("appearance-panel")?.contains(event.target) && !appearanceButton.current?.contains(event.target)) setAppearanceOpen(false);
      if (menuOpen && !document.getElementById("studio-mobile-menu")?.contains(event.target) && !menuButton.current?.contains(event.target)) setMenuOpen(false);
    };
    document.addEventListener("pointerdown", outside);
    document.addEventListener("focusin", outside);
    return () => {
      document.removeEventListener("pointerdown", outside);
      document.removeEventListener("focusin", outside);
    };
  }, [menuOpen, appearanceOpen, change, appearanceButton, menuButton]);

  return <SiteThemeContext.Provider value={value}><ExperienceProvider reduceEffects={reduceEffects} renderQuality={renderQuality}>
    <RouteMetadata />
    <MotionScope animateRoutes={!owner} className={`studio-shell${owner ? " owner-shell" : ""}`} data-route={owner ? "workspace" : location.pathname === "/" ? "home" : location.pathname.split("/")[1]} data-appearance={light ? "light" : "dark"} data-reduced-effects={reduceEffects}>
      <a className="studio-skip" href="#main-content">Skip to content</a>
      <header ref={header} id="studio-top" tabIndex={-1} className="studio-header">
        {owner ? <NavLink to={location.pathname === "/team" || location.pathname.startsWith("/team/") ? "/team" : location.pathname === "/client" || location.pathname.startsWith("/client/") ? "/client" : location.pathname.startsWith("/account/") || location.pathname.startsWith("/docks/") ? "/account/dashboard" : "/admin"} className="studio-brand" aria-label={owner ? "Crystal Powers private workspace" : "Crystal Powers home"}><img draggable={false} className="brand-private-emblem" src="/branding/crystal-powers-liquid-mark.svg" alt="" width={26} height={40} /><span>CRYSTAL<br />POWERS</span></NavLink> : <BrandIdentity />}
        {owner ? <p className="owner-workspace-label">Private workspace</p> : <nav className="studio-desktop-nav" aria-label="Primary navigation">{navItems.map(item => <NavLink key={item.href} to={item.href} end={item.href === "/"}>{item.label}</NavLink>)}</nav>}
        <div className="studio-header-actions">
          {owner && !location.pathname.startsWith("/account/") && <NavLink to="/account/dashboard" className="owner-public-link">Dashboard</NavLink>}
          <div className="studio-appearance">
            <button ref={appearanceButton} type="button" className="studio-icon-button" aria-label="Choose appearance" aria-expanded={appearanceOpen} aria-controls={appearanceOpen ? "appearance-panel" : undefined} onClick={() => { setMenuOpen(false); setAppearanceOpen(open => !open); }}>
              <svg width="29" height="18" viewBox="0 0 29 18" fill="none" stroke="currentColor" aria-hidden="true">
                <circle cx="8" cy="9" r="7" strokeWidth="1.4" />
                <path d={light ? "M8 2a7 7 0 0 0 0 14Z" : "M8 2a7 7 0 0 1 0 14Z"} fill="currentColor" />
                <path className="studio-appearance-chevron" d="m20 7 3.5 3.5L27 7" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round" />
              </svg>
            </button>
            {showAppearance && <div ref={appearancePanel} inert={!appearanceOpen} id={appearanceOpen ? "appearance-panel" : undefined} className="studio-appearance-panel" role="region" aria-label="Appearance settings">
              <div className="studio-appearance-heading"><p>Appearance</p><button type="button" className="studio-appearance-close" aria-label="Close appearance" onClick={() => { setAppearanceOpen(false); appearanceButton.current?.focus(); }}><span aria-hidden="true">×</span></button></div>
              <div className="studio-theme-options">
                {[{ id: null, label: "System" }, ...appearanceOptions].map(option =>
                  <button type="button" key={option.id ?? "system"} aria-pressed={savedTheme === option.id} onClick={() => setTheme(option.id)}>
                    <span className="studio-theme-sample" style={{ backgroundColor: themes.find(item => item.id === option.id)?.color }} aria-hidden="true" />
                    {option.label}
                    {savedTheme === option.id && <span aria-hidden="true">✓</span>}
                  </button>
                )}
              </div>
              <label className="studio-effects-choice"><input type="checkbox" checked={reduceEffects} onChange={event => setReduceEffects(event.target.checked)} aria-describedby="effects-description" /><span className="studio-choice-mark" aria-hidden="true"><svg viewBox="0 0 16 16"><path d="m3 8 3 3 7-7" /></svg></span><span>Reduce effects</span></label>
              <p id="effects-description">Use still artwork and turn off decorative motion and 3D.</p>
              {tabletScreen && <AppearanceQuality value={renderQuality} onChange={setRenderQuality} disabled={reduceEffects} />}
            </div>}
          </div>
          {owner ? <NavLink to="/" className="owner-public-link">Public site <span aria-hidden="true">↗</span></NavLink> : <><EnquiryShortcut />
          <button ref={menuButton} type="button" className="studio-menu-button" aria-expanded={menuOpen} aria-controls={menuOpen ? "studio-mobile-menu" : undefined} onClick={() => { setAppearanceOpen(false); setMenuOpen(open => !open); }}><span className="studio-menu-label">{menuOpen ? "Close" : "Menu"}</span><span className="studio-menu-glyph" aria-hidden="true"><i /><i /></span></button></>}
        </div>
        {showMenu && <nav ref={menuPanel} inert={!menuOpen} id={menuOpen ? "studio-mobile-menu" : undefined} className="studio-mobile-menu" aria-label="Mobile navigation"
          onClick={event => {
            if (event.button || event.ctrlKey || event.metaKey || event.altKey || event.shiftKey) return;
            const link = event.target instanceof Element ? event.target.closest("a") : null;
            // Same-path navigation keeps route focus in place, so return it here.
            if (link?.pathname === location.pathname) {
              setMenuOpen(false);
              menuButton.current?.focus({ preventScroll: true });
            }
          }}><div className="studio-menu-intro"><p>FIND YOUR NEXT CHAPTER</p><span>Explore Crystal Powers.</span></div>{navItems.map((item, index) => <NavLink key={item.href} to={item.href} end={item.href === "/"}><span className="studio-index">0{index + 1}</span><span className="studio-menu-link-copy"><span>{item.label}</span><small>{({"/":"Ideas, projects and the interactive Prism Gate", "/portfolio":"Selected projects and the thinking behind them", "/services":"Websites, apps and bespoke systems", "/about":"Meet James and explore the process", "/support":"Help, changes and aftercare", "/contact":"Tell me what you have in mind"} as Record<string,string>)[item.href]}</small></span><span className="studio-menu-link-arrow" aria-hidden="true">↗</span></NavLink>)}<NavLink to="/projects/docks"><span className="studio-menu-link-copy"><span>Crystal Docks</span><small>Windows diagnostics and product support</small></span><span className="studio-menu-link-arrow" aria-hidden="true">↗</span></NavLink></nav>}
      </header>
      <main ref={main} tabIndex={-1} id="main-content" className="studio-main">{children}
        {!owner && location.pathname.replace(/\/+$/, "") === "/support" && <SupportHelp />}
      </main>
      <SiteFooter privateWorkspace={owner} />
    </MotionScope>
    {change && <AppearanceTransition change={change} reduced={reduceEffects || reducedMotion} onCancel={cancel} />}
  </ExperienceProvider></SiteThemeContext.Provider>;
}
