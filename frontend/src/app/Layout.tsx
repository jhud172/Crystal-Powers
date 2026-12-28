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

function initialTheme(): ThemeId {
  if (typeof document === "undefined") return defaultTheme;
  const value = document.cookie.split(";").map((item) => item.trim()).find((item) => item.startsWith("crystal_theme="))?.slice(14);
  try { const decoded = decodeURIComponent(value ?? ""); return isThemeId(decoded) ? decoded : window.matchMedia("(prefers-color-scheme: dark)").matches ? "futuristic" : defaultTheme; }
  catch { return defaultTheme; }
}

export function CrystalMark() {
  return <svg viewBox="0 0 40 48" fill="none" aria-hidden="true"><path d="M20 2 35 13v22L20 46 5 35V13L20 2Z" stroke="currentColor" strokeWidth="1.4" /><path d="m20 2 7 15-7 29-7-29 7-15ZM5 13l8 4 14 0 8-4M5 35l15-9 15 9" stroke="currentColor" strokeWidth="1" /></svg>;
}

export function Layout({ children, owner = false }: PropsWithChildren<{ owner?: boolean }>) {
  const location = useLocation();
  const { reduceEffects, setReduceEffects, renderQuality, setRenderQuality } = useEffectsPreference();
  const tabletScreen = useMediaQuery(THREE_D_SCREEN_QUERY);
  const navigationType = useNavigationType();
  const reducedMotion = useMediaQuery("(prefers-reduced-motion: reduce)");
  const { theme, savedTheme, change, setTheme, cancel } = useAppearanceTransition(initialTheme, reduceEffects || reducedMotion);
  const [menuOpen, setMenuOpen] = useState(false);
  const [appearanceOpen, setAppearanceOpen] = useState(false);
  const menuButton = useRef<HTMLButtonElement>(null);
  const appearanceButton = useRef<HTMLButtonElement>(null);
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
  useEffect(() => {
    document.cookie = `crystal_theme=${encodeURIComponent(savedTheme)}; Max-Age=31536000; Path=/; SameSite=Lax`;
  }, [savedTheme]);
  useEffect(() => {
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
    window.addEventListener("scroll", onScroll, { passive: true });
    window.addEventListener("resize", refresh);
    window.addEventListener("pageshow", refresh);
    return () => {
      cancelAnimationFrame(frame);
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
  }, [menuOpen, appearanceOpen, change]);
  useEffect(() => {
    if (change || (!menuOpen && !appearanceOpen)) return;
    const outside = (event: PointerEvent) => {
      if (!(event.target instanceof Node)) return;
      if (appearanceOpen && !document.getElementById("appearance-panel")?.contains(event.target) && !appearanceButton.current?.contains(event.target)) setAppearanceOpen(false);
      if (menuOpen && !document.getElementById("studio-mobile-menu")?.contains(event.target) && !menuButton.current?.contains(event.target)) setMenuOpen(false);
    };
    document.addEventListener("pointerdown", outside);
    return () => document.removeEventListener("pointerdown", outside);
  }, [menuOpen, appearanceOpen, change]);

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
            <button ref={appearanceButton} type="button" className="studio-icon-button" aria-label="Choose appearance" aria-expanded={appearanceOpen} aria-controls="appearance-panel" onClick={() => { setMenuOpen(false); setAppearanceOpen(open => !open); }}><span aria-hidden="true">{light ? "◐" : "◑"}</span></button>
            {appearanceOpen && <div id="appearance-panel" className="studio-appearance-panel" role="region" aria-label="Appearance settings">
              <div className="studio-appearance-heading"><p>Appearance</p><button type="button" className="studio-appearance-close" aria-label="Close appearance" onClick={() => { setAppearanceOpen(false); appearanceButton.current?.focus(); }}><span aria-hidden="true">×</span></button></div>
              {appearanceOptions.map((option) => <button type="button" key={option.id} aria-pressed={theme === option.id} onClick={() => setTheme(option.id)}>{option.label}<span aria-hidden="true">{theme === option.id ? "●" : "○"}</span></button>)}
              <label className="studio-effects-choice"><input type="checkbox" checked={reduceEffects} onChange={event => setReduceEffects(event.target.checked)} aria-describedby="effects-description" /><span className="studio-choice-mark" aria-hidden="true"><svg viewBox="0 0 16 16"><path d="m3 8 3 3 7-7" /></svg></span><span>Reduce effects</span></label>
              <p id="effects-description">Use still artwork and turn off decorative motion and 3D.</p>
              {tabletScreen && <AppearanceQuality value={renderQuality} onChange={setRenderQuality} disabled={reduceEffects} />}
            </div>}
          </div>
          {owner ? <NavLink to="/" className="owner-public-link">Public site <span aria-hidden="true">↗</span></NavLink> : <><NavLink to="/contact" className="studio-header-contact" aria-label="Start a project"><span className="studio-project-label">Start a project</span> <span aria-hidden="true">↗</span></NavLink>
          <button ref={menuButton} type="button" className="studio-menu-button" aria-expanded={menuOpen} aria-controls="studio-mobile-menu" onClick={() => { setAppearanceOpen(false); setMenuOpen(open => !open); }}><span className="studio-menu-label">{menuOpen ? "Close" : "Menu"}</span><span className="studio-menu-glyph" aria-hidden="true"><i /><i /></span></button></>}
        </div>
        {menuOpen && <nav id="studio-mobile-menu" className="studio-mobile-menu" aria-label="Mobile navigation"><div className="studio-menu-intro"><p>FIND YOUR NEXT CHAPTER</p><span>Explore Crystal Powers.</span></div>{navItems.map((item, index) => <NavLink key={item.href} to={item.href} end={item.href === "/"}><span className="studio-index">0{index + 1}</span><span className="studio-menu-link-copy"><span>{item.label}</span><small>{({"/":"Ideas, projects and the interactive Prism Gate", "/portfolio":"Selected projects and the thinking behind them", "/services":"Websites, apps and bespoke systems", "/about":"Meet James and explore the process", "/support":"Help, changes and aftercare", "/contact":"Tell me what you have in mind"} as Record<string,string>)[item.href]}</small></span><span className="studio-menu-link-arrow" aria-hidden="true">↗</span></NavLink>)}<NavLink to="/projects/docks"><span className="studio-menu-link-copy"><span>Crystal Docks</span><small>Windows diagnostics and product support</small></span><span className="studio-menu-link-arrow" aria-hidden="true">↗</span></NavLink></nav>}
      </header>
      <main ref={main} tabIndex={-1} id="main-content" className="studio-main">{children}
        {!owner && location.pathname.replace(/\/+$/, "") === "/support" && <SupportHelp />}
      </main>
      <SiteFooter privateWorkspace={owner} />
    </MotionScope>
    {change && <AppearanceTransition change={change} reduced={reduceEffects || reducedMotion} onCancel={cancel} />}
  </ExperienceProvider></SiteThemeContext.Provider>;
}
