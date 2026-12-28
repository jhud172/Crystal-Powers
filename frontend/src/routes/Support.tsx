import { NavLink } from "react-router-dom";
import { CopyButton } from "../components/CopyButton";
import { PageMotif } from "../features/experience/PageMotif";
import { SupportMap } from "../features/support/SupportMap";
import { supportTopics } from "../features/support/supportTopics";

const checklist = [
  "Website address:",
  "What happened:",
  "What I expected:",
  "Steps to reproduce:",
  "Browser and device:",
  "Screenshot if useful (no passwords or private account details)."
].join("\n");

export function Support() {
  return <div className="studio-interior enquiry-page support-workspace liquid-interior">
    <header className="enquiry-heading refined-heading">
      <PageMotif kind="signal" />
      <h1>Website support</h1>
      <p>Choose a request for an existing Crystal Powers website. James will check what your plan covers.</p>
    </header>
    <nav className="support-options" aria-label="Other ways to get help">
      <NavLink to="/docks/support" className="studio-text-link">Get help with Crystal Docks ↗</NavLink>
      <a href="#help-title" className="studio-text-link">General questions and chat ↓</a>
    </nav>
    <section id="support-pathways" className="support-pathways" aria-label="Choose the help you need">
      {supportTopics.map(({ id, title, prompt }) => <NavLink to={`/contact?intent=support&topic=${id}`} key={id} data-spotlight>
        <h2>{title}</h2>
        <p>{prompt}</p>
        <span className="studio-text-link">Start a support request ↗</span>
      </NavLink>)}
    </section>
    <SupportMap />
    <section id="support-preparation" className="support-preparation">
      <div>
        <h2>What to include</h2>
        <ol>
          <li>Copy the full address of the page.</li>
          <li>Explain what happened and what you expected.</li>
          <li>Add steps or a screenshot if useful. Leave out passwords and private account details.</li>
        </ol>
        <CopyButton label="Copy support checklist" value={checklist} />
      </div>
      <div>
        <h2>Before you send</h2>
        <details>
          <summary>Is support included in my plan?</summary>
          <p>Your plan sets out what’s covered. James will confirm any extra cost with you first. Response times depend on your plan and availability.</p>
        </details>
        <details>
          <summary>Can I ask about aftercare first?</summary>
          <p>Yes. You can compare the plans or ask a general question without choosing a website package.</p>
          <NavLink to="/services#maintenance" className="studio-text-link">View maintenance options ↗</NavLink>
        </details>
        <details>
          <summary>Should I send login details?</summary>
          <p>No. If James needs access, he’ll arrange it separately. Keep passwords and recovery codes out of the request and any files.</p>
        </details>
      </div>
    </section>
    <NavLink to="/contact?intent=support" className="studio-button">Request support ↗</NavLink>
  </div>;
}
