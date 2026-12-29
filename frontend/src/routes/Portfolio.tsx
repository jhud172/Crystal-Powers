import { useState } from "react";
import { hasScreenPair, ProjectPair } from "../features/portfolio/ProjectPair";
import { NavLink, useSearchParams } from "react-router-dom";
import { ProjectArtwork } from "../features/portfolio/ProjectArtwork";
import { categoryLabel, imageUrl, usePublishedProjects } from "../features/portfolio/projectApi";
import { projectAddress, projectFilter, projectFilters } from "../features/portfolio/portfolioNavigation";

export function Portfolio() {
  const { projects, loading, error, refresh } = usePublishedProjects();
  const [paired, setPaired] = useState<Set<string>>(() => new Set());
  function compare(id: string) {
    setPaired(current => {
      const next = new Set(current);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
  }
  const [search, setSearch] = useSearchParams();
  const filter = projectFilter(search.get("category"));
  const shown = projects.filter(project => filter === "ALL" || project.content.category === filter);
  const counts = new Map(projectFilters.map(category => [
    category, projects.filter(project => category === "ALL" || project.content.category === category).length
  ]));
  const populatedCategories = projectFilters.filter(category => category !== "ALL" && counts.get(category));
  const filters = projectFilters.filter(category => category === "ALL" || category === filter || counts.get(category));
  const showFilters = !loading && !error && (populatedCategories.length > 1 || filter !== "ALL");
  return <div className="studio-portfolio work-index liquid-work">
    <header className="studio-section work-heading refined-heading"><h1>Selected work</h1><p className="studio-page-lead">See the finished work and the decisions behind it.</p></header>
    <section className="studio-section studio-project-list" aria-label="Projects">
      <div className="work-filter-bar">{showFilters && <div className="studio-device-tabs" role="group" aria-label="Filter projects">{filters.map(category => <button type="button" key={category} onClick={() => setSearch(category === "ALL" ? {} : { category })} aria-pressed={category === filter}>{category === "ALL" ? "All work" : categoryLabel[category]}<span className="work-filter-count" aria-hidden="true">{counts.get(category)}</span></button>)}</div>}<p role="status" aria-live="polite">{loading ? "Loading projects…" : error ? "Projects unavailable" : `${shown.length} ${shown.length === 1 ? "project" : "projects"}`}</p></div>
      {loading ? <div key="loading" className="work-loading" aria-label="Loading project previews" role="status"><div aria-hidden="true" /><p>Preparing the showcase…</p></div> : error ? <div key="error" className="studio-empty"><h2>The projects couldn’t load.</h2><p>Please try again, or get in touch to discuss your project.</p><div className="studio-actions"><button className="studio-button" onClick={refresh}>Try again</button><NavLink className="studio-text-link" to="/contact">Start a conversation ↗</NavLink></div></div> : shown.length === 0 ? <div key="empty" className="studio-empty"><h2>{projects.length ? "A different starting point?" : "Planning a project?"}</h2><p>{projects.length ? "There are no published projects in this category yet. Explore all work, or tell James what you have in mind." : "Projects appear here when they are ready to share. In the meantime, let’s talk about your idea."}</p><div className="studio-actions">{filter !== "ALL" && <button className="studio-button" onClick={() => setSearch({})}>Show all work</button>}<NavLink className="studio-text-link" to="/contact">Start a conversation ↗</NavLink></div></div> : <div key="projects" className={shown.length === 1 ? "work-grid work-grid-single" : "work-grid"}>{shown.map((project, index) => <article className="studio-project-entry" data-spotlight key={project.id}>
        <div className="work-preview">
          <NavLink className="studio-project-image-link" to={projectAddress(project.slug, filter)} aria-label={`Explore ${project.content.title}`} id={`work-${project.id}`}>{paired.has(project.id) && hasScreenPair(project.content) ? <ProjectPair content={project.content} eager /> : <><ProjectArtwork src={project.content.coverMediaId ? imageUrl(project.content.coverMediaId) : undefined} alt={project.content.coverAlt} loading={index === 0 ? "eager" : "lazy"} /><span>Explore <span aria-hidden="true">↗</span></span></>}</NavLink>
          {hasScreenPair(project.content) && <div className="work-size-choice">
            <button type="button" className="studio-text-link" aria-pressed={paired.has(project.id)}
              aria-controls={`work-${project.id}`} onClick={() => compare(project.id)}>
              <svg width="24" height="21" viewBox="0 0 24 21" stroke="currentColor" fill="none" strokeWidth="1.5" aria-hidden="true">
                <path d="M14 15H3a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h14a2 2 0 0 1 2 2M6 18h8m-4-3v3" />
                <rect x="16" y="7" width="7" height="12" rx="1.6" />
              </svg>Compare desktop and phone
            </button>
          </div>}
        </div>
        <div className="studio-project-entry-copy"><p className="studio-eyebrow">{categoryLabel[project.content.category]}</p><div><h2><NavLink to={projectAddress(project.slug, filter)}>{project.content.title}</NavLink></h2><p>{project.content.summary}</p>
        </div><NavLink className="studio-text-link" to={projectAddress(project.slug, filter)}>Read the case study ↗</NavLink></div>
      </article>)}</div>}
    </section>
  </div>;
}
