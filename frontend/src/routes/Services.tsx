import { lazy, Suspense, useEffect, useRef, useState } from "react";
import { Link, NavLink, useSearchParams } from "react-router-dom";
import { ChapterLinks } from "../components/ChapterLinks";
import { CopyButton } from "../components/CopyButton";
import { PageMotif } from "../features/experience/PageMotif";
import { hasVisitDraft, useEnquiry } from "../features/contact/EnquiryContext";
import { EnquiryStep } from "../features/contact/EnquiryStep";
import { ScopeFields } from "../features/contact/ScopeFields";
import { focusEnquiryTarget } from "../features/contact/useFormFeedback";
import { maintenanceOptions, packages } from "../features/services/services";
import { ServiceExample } from "../features/services/ServiceExample";
import { WebsiteEstimate, websiteEstimate } from "../features/services/WebsiteEstimate";
import type { PreviewChoices } from "../features/services/WebsitePreview";
import type { WebsitePlan } from "../features/services/websitePricing";
import "../features/services/websitePlanner.css";

const WebsitePlanner = lazy(() => import("../features/services/WebsitePlanner"));
const WebsitePreview = lazy(() => import("../features/services/WebsitePreview").then(
  module => module,
  () => ({ default: ({ close }: { close: () => void }) => <section id="service-details" className="enquiry-bespoke">
    <h2>Design preview unavailable</h2>
    <p role="status">Your brief is unchanged. You can still check prices or send an enquiry.</p>
    <button type="button" className="studio-button" onClick={close}>Back to your brief</button>
  </section> })
));

const services = [
  { value: "website", label: "Website", detail: `From ${packages[0].price}` },
  { value: "app", label: "App", detail: "By quote" },
  { value: "system", label: "Bespoke system", detail: "By quote" }
] as const;
const steps = ["Package", "Extras", "Aftercare", "Review"];
const headings = ["Choose a website package", "What else do you need?", "Help after launch", "Your website brief"];
const sections = ["package", "additions", "aftercare"] as const;

export function Services() {
  const enquiry = useEnquiry();
  const { form, setForm, sending } = enquiry;
  const preserveDraft = sending || hasVisitDraft(enquiry);
  const [search, setSearch] = useSearchParams();
  const incoming = search.get("intent");
  const currentService = services.find(item => item.value === incoming)
    ?? services.find(item => item.value === form.intent) ?? services[0];
  const intent = currentService.value;
  const designing = intent === "website" && search.get("planner") === "preview";

  useEffect(() => {
    if (!preserveDraft) setForm(current => current.intent === intent ? current : { ...current, intent });
  }, [intent, preserveDraft, setForm]);

  return <div className="studio-interior enquiry-page services-workspace liquid-interior">
    <header className="enquiry-heading refined-heading">
      <PageMotif kind="layers" />
      <h1>Services &amp; pricing</h1>
      <p>Compare website packages or get a quote for an app or bespoke system.</p>
    </header>
    <div id="service-choices" className="enquiry-purpose service-choices" role="group" aria-label="Choose a service">
      {services.map(item => <button key={item.value} type="button" aria-pressed={intent === item.value}
        onClick={() => setSearch({ intent: item.value })}>
        <span>{item.label}</span>
        <small>{item.detail}</small>
      </button>)}
    </div>
    {intent === "website" ? <WebsiteBuilder /> : <section id="service-details" className="enquiry-bespoke">
      <h2>{intent === "app" ? "What should your app do?" : "Which task takes up the most time?"}</h2>
      <p>{intent === "app"
        ? "Tell James who will use the app and what they need to do. For example, members might need to find a class and book a place from their phones."
        : "Describe how your team handles the work today. A client portal, a link between tools or an automated task could remove the need to enter the same information twice."}</p>
      <p>{intent === "app"
        ? "The quote depends on the devices you want to support, the features you need and any services the app connects to."
        : "James will check which systems need to exchange data, who needs access and what needs to happen when something goes wrong before quoting."}</p>
      <div className="enquiry-actions">
        <NavLink to={`/contact?intent=${intent}&from=services`} className="studio-button">Discuss your idea ↗</NavLink>
        <NavLink to={intent === "app" ? "/services/apps" : "/services/systems"} className="studio-text-link">
          {intent === "app" ? "Explore customer apps" : "Explore business systems"} ↗
        </NavLink>
      </div>
    </section>}
    {!designing && <>
      <ChapterLinks chapters={[{ id: "service-details", label: "Plan the work" }, { id: "service-example-title", label: "Try an example" }, { id: "maintenance", label: "Aftercare" }]} />
      <ServiceExample kind={intent} />
    </>}
    <section id="maintenance" className="enquiry-aftercare">
      <h2>Website aftercare</h2>
      <p>These monthly plans are optional. James will agree the support included with you and quote separately for larger changes.</p>
      <div>{maintenanceOptions.map(item => <details key={item.value}>
        <summary>{item.title}<span>{item.price} / month</span></summary>
        <p>{item.description}</p>
        <ul>{item.points.map(point => <li key={point}>{point}</li>)}</ul>
      </details>)}</div>
      <NavLink to="/support" className="studio-text-link">Existing project? Get support ↗</NavLink>
    </section>
  </div>;
}

function websiteStep(search: URLSearchParams) {
  return Math.max(0, Math.min(steps.length - 1, Math.trunc(Number(search.get("step"))) || 0));
}

function WebsiteBuilder() {
  const previewChoices = useRef<PreviewChoices | null>(null);
  const { form, setForm } = useEnquiry();
  const [search, setSearch] = useSearchParams();
  const planner = search.get("planner");
  const planning = planner === "compare" || planner === "resume" || planner === "preview";
  const step = websiteStep(search);
  const heading = useRef<HTMLHeadingElement>(null);
  const [problem, setProblem] = useState<{ step: number; field: string; message: string } | null>(null);
  const review = step === steps.length - 1;
  const { plan, aftercare, extras, oneOff, monthly, pending, customAdditions, firstYear, exclusions } = websiteEstimate(form);
  const activeProblem = problem?.step === step ? problem : null;

  useEffect(() => {
    if (planning) return;
    if (activeProblem) focusEnquiryTarget(document.getElementById(activeProblem.field));
    else if (search.has("step")) focusEnquiryTarget(heading.current);
  }, [search, activeProblem, planning]);

  function closePlanner(choices?: WebsitePlan) {
    setProblem(null);
    if (choices) setForm(current => ({ ...current, ...choices }));
    const next = !choices ? step : !choices.packageSelection ? 0
      : planner === "compare" || choices.selectedAdditions.split("|").includes("Other") ? 1
      : !choices.maintenanceSelection ? 2 : 3;
    setSearch({ intent: "website", step: String(next) }, { replace: true });
  }

  if (planning) return <Suspense fallback={<p role="status">Opening website planner…</p>}>
    {planner === "preview" ? <WebsitePreview pending={previewChoices} close={() => closePlanner()} /> : <WebsitePlanner mode={planner} close={closePlanner} />}
  </Suspense>;

  function move(next: number) {
    const invalid = !form.packageSelection
      ? { step: 0, field: "packageSelection", message: "Choose a starting point or discuss the scope with James." }
      : next > 1 && form.selectedAdditions.split("|").includes("Other") && !form.otherAdditions.trim()
        ? { step: 1, field: "otherAdditions", message: "Describe your custom additions before continuing." }
        : next > 2 && !form.maintenanceSelection
          ? { step: 2, field: "maintenanceSelection", message: "Choose aftercare or discuss it later." }
          : null;
    const issue = next > step ? invalid : null;
    setProblem(issue);
    // History can already reflect a faster click than the last React render.
    const target = issue?.step ?? next;
    if (target !== websiteStep(new URLSearchParams(window.location.search))) {
      setSearch({ intent: "website", step: String(target) });
    }
  }

  const brief = [
    "Crystal Powers / starting brief",
    "Service: website",
    `Starting point: ${plan?.title ?? (form.packageSelection || "Discuss scope")}`,
    `Additions: ${extras.map(item => item.title).join(", ") || "None selected"}`,
    ...(customAdditions ? [`Custom additions: ${customAdditions}`] : []),
    `Aftercare: ${aftercare?.title ?? "Discuss aftercare later"}`,
    `One-off estimate: ${oneOff}${pending ? " plus work still to quote" : ""}`,
    `Monthly aftercare: ${monthly}`,
    `Known first-year costs: ${firstYear}${exclusions ? " excluding " + exclusions : ""}`,
    "Final scope and costs are agreed separately."
  ].join("\n");

  return <div className="enquiry-layout website-builder-layout">
    <section id="service-details" className="enquiry-builder">
      <ol className="enquiry-steps" aria-label="Website brief progress">
        {steps.map((label, index) => <li key={label} aria-current={step === index ? "step" : undefined}>
          <button type="button" onClick={() => move(index)}>{String(index + 1).padStart(2, "0")}<span>{label}</span></button>
        </li>)}
      </ol>
      <EnquiryStep index={step}>
        <div className="builder-heading">
          <h2 tabIndex={-1} ref={heading}>{headings[step]}</h2>
          {!review && <NavLink className="studio-text-link" to="/contact?intent=website&from=services">Ask James about a website ↗</NavLink>}
        </div>
        <div className="enquiry-actions website-plan-tools">
          <Link className="studio-text-link" to={`?intent=website&step=${step}&planner=compare`}>Compare plans ↗</Link>
          <Link className="studio-text-link" to={`?intent=website&step=${step}&planner=preview`}>Try a design ↗</Link>
          <Link className="studio-text-link" to={`?intent=website&step=${step}&planner=resume`}>{form.packageSelection || extras.length || form.maintenanceSelection ? "Save or resume plan" : "Resume plan"} ↗</Link>
        </div>
        {activeProblem && <p className="field-error" role="alert">{activeProblem.message}</p>}
        {review ? <div className="enquiry-review">
          <WebsiteEstimate form={form} itemise />
          <CopyButton label="Copy your starting brief" value={brief} />
        </div> : <ScopeFields onEdit={() => setProblem(null)} errors={activeProblem ? { [activeProblem.field]: activeProblem.message } : {}} section={sections[step]} />}
        {!review && <div className="compact-estimate"><WebsiteEstimate form={form} /></div>}
        <div className="enquiry-actions">
          {step > 0 && <button className="studio-text-link" onClick={() => move(step - 1)}>← Back</button>}
          {review ? <NavLink className="studio-button" to="/contact?intent=website&from=services">Add your details ↗</NavLink>
            : <button className="studio-button" onClick={() => move(step + 1)}>Continue →</button>}
        </div>
        <NavLink to="/contact?intent=general" className="studio-text-link">Just have a question? ↗</NavLink>
      </EnquiryStep>
    </section>
    <aside className="enquiry-aside estimate-aside">
      {!review && <div className="enquiry-summary">
        <h2>Your estimate</h2>
        <WebsiteEstimate form={form} itemise />
      </div>}
      <p>{review ? "You can still change these choices before you send the enquiry." : "Your choices stay in this tab until you refresh. You can ask James at any step."}</p>
      <div className="estimate-links">
        <NavLink className="studio-text-link" to="/services/websites">Explore service websites ↗</NavLink>
        <NavLink className="studio-text-link" to="/portfolio">Explore the work ↗</NavLink>
      </div>
    </aside>
  </div>;
}
