import { NavLink } from "react-router-dom";
import { ApiError, imageUrl, PublicProject } from "./projectApi";
import { useEnquiry } from "../contact/EnquiryContext";
import { projectAddress } from "./portfolioNavigation";

type Props = { projects: PublicProject[]; loading: boolean; error: ApiError | null; refresh: () => void };

/** Home owns one published collection for both the opening reveal and the showcase. */
export function FeaturedProjects({ projects, loading, error, refresh }: Props) {
  const { setForm } = useEnquiry();
  const featured = projects.filter(project => project.featured).slice(0, 3);
  const primary = featured[0];
  if (!primary || loading || error) return <section id="selected-work" className="studio-section studio-featured studio-featured-fallback home-proof" aria-labelledby="selected-work-title">
    <p className="studio-eyebrow">01 / SELECTED WORK</p>
    <h2 id="selected-work-title" tabIndex={-1}>{loading ? "Preparing the showcase." : error ? "The showcase is taking a moment." : "What would you like to build?"}</h2>
    <p role={loading || error ? "status" : undefined}>{loading ? "Loading published projects…" : error ? "The work could not load just now. Please try again, or tell James what you have in mind." : projects.length ? "Explore the published work, or talk to James about your idea." : "Explore how James works and which services might fit your brief."}</p>
    <div className="studio-actions">{error && <button type="button" className="studio-button" onClick={refresh}>Try again</button>}<NavLink className="studio-text-link" to={error ? "/contact" : projects.length ? "/portfolio" : "/services"}>{error ? "Start a conversation" : projects.length ? "Explore the portfolio" : "Compare services"} <span aria-hidden="true">↗</span></NavLink></div>
  </section>;
  const { content } = primary;
  const intent = content.category === "APP" ? "app" : content.category === "SYSTEM" ? "system" : "website";
  return <section id="selected-work" className="studio-section studio-featured home-proof" aria-labelledby="selected-work-title">
    <article className="home-project">
      <div className="home-project-story">
        <h2 id="selected-work-title" tabIndex={-1}>Behind the project</h2>
        <NavLink to={projectAddress(primary.slug)} className="studio-text-link">Explore the project <span aria-hidden="true">↗</span></NavLink>
      </div>
      <div className="project-brief">
        <p>{content.overview || content.summary}</p>
        {content.approach && <p>{content.approach}</p>}
        <NavLink className="studio-button" to={`/contact?intent=${intent}`} onClick={() => setForm(current => ({...current, projectInterest:content.title}))}>
          Discuss a project like this <span aria-hidden="true">↗</span>
        </NavLink>
      </div>
    </article>
    {featured.length > 1 && <div className="studio-featured-list">{featured.slice(1).map(project => <NavLink to={projectAddress(project.slug)} key={project.id}>{project.content.coverMediaId && <img src={imageUrl(project.content.coverMediaId)} alt={project.content.coverAlt} loading="lazy" />}<h3>{project.content.title} <span aria-hidden="true">↗</span></h3><p>{project.content.summary}</p></NavLink>)}</div>}
  </section>;
}
