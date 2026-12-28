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
      <p className="studio-eyebrow">WORK WITH JAMES</p>
      <div>
        <h2 id="services-title">What can we build?</h2>
        <div className="studio-service-list">{[
          ["01", "Websites", "Turn a search for your services into an enquiry.", "websites"],
          ["02", "Apps & digital products", "Let customers book, check progress and make changes.", "apps"],
          ["03", "Bespoke systems", "Bring requests, decisions and handovers into one place.", "systems"]
        ].map(([index, title, description, path]) => <NavLink to={`/services/${path}`} className="studio-service-row" key={title}>
          <span className="studio-index">{index}</span><div><h3>{title}</h3><p>{description}</p></div><span className="studio-row-arrow" aria-hidden="true">↗</span>
        </NavLink>)}</div>
        <div className="studio-actions">
          <NavLink to="/services" className="studio-text-link">See packages and prices <span aria-hidden="true">↗</span></NavLink>
          <NavLink to="/examples/booking" className="studio-text-link">Try a booking example <span aria-hidden="true">↗</span></NavLink>
        </div>
      </div>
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
