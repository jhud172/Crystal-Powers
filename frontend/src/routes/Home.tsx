import { ChapterLinks } from "../components/ChapterLinks";
import { NavLink } from "react-router-dom";
import { usePublishedProjects } from "../features/portfolio/projectApi";
import { FeaturedProjects } from "../features/portfolio/FeaturedProjects";
import { CrystalOpening } from "../features/experience/CrystalOpening";
import { LiquidLightHero } from "../features/experience/LiquidLightHero";
import { CollaborationChapters } from "../features/studio/CollaborationChapters";

export function Home() {
  const showcase = usePublishedProjects();
  const selected = showcase.projects.find(project => project.featured);
  return <div className="studio-home">
    <LiquidLightHero project={selected} />
    <ChapterLinks label="Explore the studio" chapters={[{id:"selected-work",label:"The work"},{id:"services-title",label:"Services"},{id:"studio-introduction",label:"The studio"},{id:"prism-title",label:"Prism Gate"}]} />
    <FeaturedProjects {...showcase} />
    <section className="studio-services studio-section" aria-labelledby="services-title">
      <div className="home-services-intro">
        <p className="studio-eyebrow">WORK WITH JAMES</p>
        <h2 id="services-title">What can we build?</h2>
        <NavLink to="/services" className="studio-text-link">See packages and prices <span aria-hidden="true">↗</span></NavLink>
      </div>
        <div className="studio-service-list home-service-choices">{[
          ["01", "Websites", "Turn a search for your services into an enquiry.", "websites", "Try a website design", "/services?intent=website&planner=preview"],
          ["02", "Apps & digital products", "Let customers book, check progress and make changes.", "apps", "Try a booking example", "/examples/booking"],
          ["03", "Bespoke systems", "Bring requests, decisions and handovers into one place.", "systems", "Run a print studio", "/examples/workflow"]
        ].map(([index, title, description, path, task, example]) => <div key={path} className="home-service-choice">
          <NavLink to={`/services/${path}`} className="studio-service-row">
            <span className="studio-index">{index}</span>
            <div><h3>{title} <span aria-hidden="true">↗</span></h3><p>{description}</p></div>
          </NavLink>
          <NavLink to={example} className="home-try">
            <svg viewBox="0 0 24 24" width="22" height="22" aria-hidden="true" stroke="currentColor" fill="none" strokeWidth="1.5" strokeLinejoin="round">
              {path === "websites" ? <><rect x="2" y="4" width="20" height="16" rx="3" /><path d="M2 9h20M10 9v11" /></>
                : path === "apps" ? <><rect x="3" y="5" width="18" height="16" rx="3" /><path d="M8 2v6m8-6v6M3 10h18m-13 5 3 3 5-6" /></>
                : <><path d="m2 7 10-5 10 5-10 5zM2 17l10 5 10-5" /><path d="m2 12 10 5 10-5" /></>}
            </svg>{task}
          </NavLink>
        </div>)}</div>

    </section>
    <section id="studio-introduction" className="studio-process studio-section">
      <h2>From brief to launch</h2>
      <div className="home-founder"><p>I’m James. You’ll work directly with me from the first conversation through to launch.</p><NavLink to="/about" className="studio-text-link">Meet James <span aria-hidden="true">↗</span></NavLink></div>
      <CollaborationChapters />
    </section>
    <section className="prism-showcase" aria-labelledby="prism-title">
      <h2 id="prism-title" className="sr-only">Prism Gate interactive crystal</h2>
      <CrystalOpening />
    </section>
    <section className="studio-section home-product" aria-labelledby="home-docks-title">
      <div><p className="studio-eyebrow">A CRYSTAL POWERS PRODUCT</p><h2 id="home-docks-title">Crystal Docks for Windows</h2><p>Check what is using memory and storage, and see what Windows reports about your PC.</p></div>
      <NavLink to="/projects/docks" className="studio-text-link">Explore Crystal Docks ↗</NavLink>
    </section>
    <section className="studio-final studio-section"><h2>What’s your<br />project?</h2><div><p>A rough idea is enough to get started.</p><NavLink to="/contact" className="studio-button">Tell me about your project <span aria-hidden="true">↗</span></NavLink></div></section>
  </div>;
}
