import { Link } from "react-router-dom";
import { usePublishedProjects } from "../features/portfolio/projectApi";
import { projectAddress } from "../features/portfolio/portfolioNavigation";
import { OptionalArtwork } from "../features/services/ServiceExample";
import { samples } from "../features/services/samples";
import { ProjectPair } from "../features/portfolio/ProjectPair";
import { packages } from "../features/services/services";
import "./serviceJourneys.css";

const services = {
  website: {
    title: "Websites for service businesses",
    intro: "Help someone who’s just found you decide whether you’re right for them, see your work and ask about a date or a price.",
    brief: "Which service do people ask about most?",
    prompt: "Start with that service, the area you cover and what you’d like visitors to do next.",
    price: `From ${packages[0].price} for a one-off build. The first package covers up to three core pages and a contact form. Extra pages, integrations and ongoing care can change the cost.`,
    scope: [
      ["A useful first page", "Lead with the service, who it’s for and where you work. Give returning visitors a quick route to contact."],
      ["Evidence close to the decision", "Pair examples of your work with the questions you answer most often, from how you work to what affects the price."],
      ["An enquiry you can act on", "Ask for enough detail to reply. If people need to choose a slot or sign in, we can scope that separately."]
    ]
  },
  app: {
    title: "Customer apps and portals",
    intro: "Give customers a place to return to when they want to book, check a request or agree a change without chasing an email.",
    brief: "What do your customers come back to do?",
    prompt: "Describe one repeat task and what a customer should see when it’s done.",
    price: "Quoted to your brief. A single web flow, a signed-in portal and a mobile app have different costs. The quote depends on devices, accounts and the services the app needs to talk to.",
    scope: [
      ["The first task", "Start with the action customers need most. A booking request might need just a choice of times and a way to check the reply."],
      ["A way back in", "Decide whether customers need accounts, which records they can see and how they recover access."],
      ["When plans change", "Work through full slots, lost connections and late replies so people can finish without making a second request."]
    ]
  },
  system: {
    title: "Bespoke business systems",
    intro: "Give the team one place to see what’s waiting, who has the next decision and what you’ve promised the customer.",
    brief: "Where does work get held up?",
    prompt: "Walk James through a typical request, the tools you use and who makes the final decision.",
    price: "Quoted to your brief. The main variables are staff roles, approval rules, existing data and connections to other tools. Flag any licences or supplier fees you already pay.",
    scope: [
      ["One queue for incoming work", "Bring requests together with their owner, due date and current status. Make the next job easy to spot."],
      ["Decisions with a history", "Agree who can approve, amend or decline a request and which details should stay private."],
      ["A handover that fits your team", "Map any imports, existing tools and access needs before deciding what to replace. Plan the switch and who will look after it."]
    ]
  }
};

function PublishedExample() {
  const { projects, loading, error, refresh } = usePublishedProjects();
  const sites = projects.filter(item => item.content.category === "WEBSITE");
  const site = sites.find(item => item.featured) ?? sites[0];
  if (loading || error || !site) return <div className="journey-plate">
    <p role="status">{loading ? "Loading published work…" : error ? "Published work is unavailable just now." : "Explore a sample ceramics website."}</p>
    {error && <button type="button" className="studio-text-link" onClick={refresh}>Try again</button>}
    {!loading && <Link className="studio-text-link" to={samples.website.url}>Try a design ↗</Link>}
  </div>;
  const { content } = site;
  return <Link to={projectAddress(site.slug)} className="journey-plate">
    <ProjectPair content={content} eager />
    <span className="studio-eyebrow">PUBLISHED WORK</span>
    <strong>{content.title} <span aria-hidden="true">↗</span></strong>
    <span>{content.summary}</span>
  </Link>;
}

export default function ServiceDetail({ kind }: { kind: keyof typeof services }) {
  const service = services[kind];
  const example = samples[kind];
  const contact = "/contact?intent=" + kind;
  return <div className="journey-page service-detail">
    <Link className="studio-text-link journey-back" to={"/services?intent=" + kind}>← Services &amp; pricing</Link>
    <div className="journey-opening">
      <header>
        <div className="journey-rate">{kind === "website" ? `Web design · From ${packages[0].price}` : kind === "app" ? "Customer software · By quote" : "Internal tools · By quote"}</div>
        <h1>{service.title}</h1>
        <p>{service.intro}</p>
        <div className="studio-actions">
          {kind === "website" && <>
            <Link className="studio-button" to={example.url}>Try a design <span aria-hidden="true">↗</span></Link>
            <Link className="studio-text-link" to="/services?intent=website&planner=compare">Compare plans <span aria-hidden="true">↗</span></Link>
          </>}
          <Link className={kind === "website" ? "studio-text-link" : "studio-button"} to={contact}>Ask James for a quote <span aria-hidden="true">↗</span></Link>
        </div>
      </header>
      {kind === "website" ? <PublishedExample /> :
        <Link to={example.url} className="journey-plate">
          <OptionalArtwork kind={kind} />
          <span className="studio-eyebrow">INTERACTIVE EXAMPLE · FICTIONAL STUDIO</span>
          <strong>{example.title} <span aria-hidden="true">↗</span></strong>
          <span>{example.description}</span>
        </Link>}
    </div>
    <section className="journey-brief" aria-labelledby="scope-title">
      <div><p className="studio-eyebrow">POSSIBLE SCOPE</p><h2 id="scope-title">What could it include?</h2></div>
      <dl>{service.scope.map(([title, description]) => <div key={title}><dt>{title}</dt><dd>{description}</dd></div>)}</dl>
    </section>
    <section className="journey-brief" aria-labelledby="price-title">
      <div><p className="studio-eyebrow">COST &amp; NEXT STEPS</p><h2 id="price-title">{service.brief}</h2></div>
      <div><p>{service.price}</p><p>{service.prompt}</p>
        <div className="studio-actions"><Link className="studio-button" to={contact}>Start an enquiry <span aria-hidden="true">↗</span></Link>
          <Link className="studio-text-link" to={"/services?intent=" + kind}>{kind === "website" ? "Build an estimate" : "See all services"}</Link>
        </div>
      </div>
    </section>
  </div>;
}
