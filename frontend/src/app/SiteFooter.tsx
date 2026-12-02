import { NavLink } from "react-router-dom";
import { navItems } from "../data/site";
import { BrandIdentity } from "../features/experience/BrandIdentity";
import { useExperience } from "../features/experience/ExperienceContext";
import { PrivacyLink } from "../features/privacy/PrivacyPublication";
import "../styles/pages/site-footer.css";

export function SiteFooter({ privateWorkspace }: { privateWorkspace: boolean }) {
  const { reducedMotion } = useExperience();

  function returnToTop() {
    document.getElementById("studio-top")?.focus({ preventScroll: true });
    window.scrollTo({ top: 0, behavior: reducedMotion ? "instant" : "smooth" });
  }

  return <footer className={privateWorkspace ? "site-footer owner-footer" : "site-footer studio-footer"}>
    <div className="site-footer-inner">
      {!privateWorkspace && <div className="site-footer-main">
        <div className="site-footer-identity">
          <BrandIdentity footer />
          <p>Websites, apps and bespoke systems. Designed and developed by James.</p>
          <NavLink className="site-footer-contact" to="/contact">
            Start a project
            <svg viewBox="0 0 20 20" fill="none" stroke="currentColor" strokeWidth="1.6" aria-hidden="true" focusable="false">
              <path d="M5 15 15 5M7 5h8v8" strokeLinecap="round" strokeLinejoin="round" />
            </svg>
          </NavLink>
        </div>
        <nav className="site-footer-nav" aria-label="Footer navigation">
          <div>
            <h2>Explore Crystal Powers</h2>
            {navItems.map(item => <NavLink key={item.href} to={item.href} end={item.href === "/"}>{item.label}</NavLink>)}
          </div>
          <div>
            <h2>Products and accounts</h2>
            <NavLink to="/projects/docks">Crystal Docks</NavLink>
            <NavLink to="/account/dashboard">Crystal Powers account</NavLink>
            <NavLink to="/client">Client workspace</NavLink>
            <NavLink to="/team">Team sign-in</NavLink>
          </div>
          <div>
            <h2>Site information</h2>
            <PrivacyLink />
            <NavLink to="/accessibility">Accessibility</NavLink>
          </div>
        </nav>
      </div>}
      <div className="site-footer-bottom">
        <p>© {new Date().getFullYear()} Crystal Powers{privateWorkspace && <span>Private workspace</span>}</p>
        <button className="site-footer-top-button" type="button" onClick={returnToTop}>
          <span>Back to top</span>
          <span className="site-footer-top-icon" aria-hidden="true">
            <svg viewBox="0 0 26 26" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round" focusable="false">
              <path d="m13 3.5 7.5 6.4v8.3L13 22.5l-7.5-4.3V9.9L13 3.5Z" />
              <path d="m9.2 13.5 3.8-4 3.8 4M13 9.5v7.2" />
            </svg>
          </span>
        </button>
      </div>
    </div>
  </footer>;
}
