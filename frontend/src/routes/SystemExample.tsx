import { useLayoutEffect, useRef, useState } from "react";
import { Link, useNavigate } from "react-router-dom";
import { enquiryIntents, useEnquiry } from "../features/contact/EnquiryContext";
import { initialContactForm } from "../features/contact/FormFields";
import { HarbourPrint, PrintSheet, printInks } from "../features/services/HarbourPrint";
import "./serviceJourneys.css";
import "./systemExample.css";

const jobs = [
  { name: "Harbour", item: "posters", due: "10:30", run: "100 × A3", stock: "Silk", operator: "Jo" },
  { name: "Orchard", item: "menus", due: "12:00", run: "60 × A5", stock: "Recycled", operator: "Kit" },
  { name: "Summit", item: "covers", due: "15:00", run: "200 × A4", stock: "Matt", operator: "Jo" }
] as const;
type Job = typeof jobs[number];
const states = {
  review: "Review proof", changes: "Change due", revised: "Review update",
  approved: "Approved", press: "At press"
};
type Stage = keyof typeof states;
const milestones: Record<Stage, string> = {
  review: "Proof 1", changes: "Indigo requested", revised: "Proof 2", approved: "Approval", press: "At press"
};
const initialQueue: Stage[][] = [["review"], ["review", "approved"], ["review", "changes"]];

function Print({ job, revised }: { job: Job; revised: boolean }) {
  if (job.name === "Harbour") return <HarbourPrint revised={revised} />;
  const { ink, paper, highlight, mid } = printInks(revised);
  return <PrintSheet name={job.name} revised={revised}>
    {job.name === "Orchard" ? <>
      <rect x="10" y="10" width="140" height="167" fill={ink} />
      <path d="M40 178Q88 135 83 30M76 104Q48 63 37 58M81 79L119 43" fill="none" stroke={paper} strokeWidth="3" />
      <g fill={mid}><path d="M80 66Q69 13 23 21Q25 65 80 66M62 150Q131 144 137 100Q84 91 62 150" /></g>
      <g fill={highlight}><circle cx="47" cy="113" r="29" /><circle cx="113" cy="66" r="28" /></g>
    </> : <>
      <rect x="10" y="10" width="140" height="167" fill={mid} />
      <circle cx="55" cy="58" r="29" fill={highlight} />
      <path d="M10 155L89 45L150 129V177H10Z" fill={paper} />
      <path d="M89 45L150 129V177H34L80 116L67 111L97 77Z" fill={ink} />
      <path d="M10 99L61 161L35 177H10Z" fill={revised ? mid : highlight} />
    </>}
  </PrintSheet>;
}

const features = ["Shared job queue", "Proof approval", "Revision history", "Production handover"];
function WorkflowBrief() {
  const { form, files, setForm, sending, supportTopic, workflowLine } = useEnquiry();
  const navigate = useNavigate();
  const lines = form.message.split("\n");
  const index = workflowLine.current ? lines.indexOf(workflowLine.current) : -1;
  const [selected, setSelected] = useState(() => index === -1 ? features :
    features.filter(item => lines[index].includes(item.toLowerCase())));
  const hasDraft = files.length > 0 || (form.intent === "support" && !!supportTopic) || (Object.keys(form) as (keyof typeof form)[])
    .some(key => key !== "intent" && form[key] !== initialContactForm[key]);
  const target = hasDraft ? form.intent : "system";
  const label = enquiryIntents.find(choice => choice.value === target)?.label;
  const line = "I’d like a system with " + features.filter(item => selected.includes(item)).join(", ").toLowerCase() + ".";
  // Only replace a line this action wrote and the visitor has left untouched.
  if (index >= 0) lines[index] = line;
  const message = lines.includes(line) ? lines.join("\n") : [form.message, line].filter(Boolean).join("\n\n");
  const reason = target === "support" ? "Finish your support request first to keep it separate."
    : !selected.length ? "Choose at least one feature or contact James directly."
    : message.length > 2500 ? "Shorten your draft before adding these features." : "";
  function openBrief() {
    if (sending || reason) return;
    if (index >= 0 || message !== form.message) workflowLine.current = line;
    setForm(current => ({ ...current, message, intent: target }));
    navigate("/contact?intent=" + target);
  }
  return <section className="journey-brief" aria-labelledby="print-brief">
    <div><p className="studio-eyebrow">YOUR PROJECT</p><h2 id="print-brief">What would help your team?</h2>
      <p>Pick the parts you’d use, then tell James how your team works.</p></div>
    <div>
      <fieldset><legend className="sr-only">Features for your enquiry</legend>
        {features.map(item => <label key={item}><input type="checkbox" checked={selected.includes(item)}
          onChange={event => setSelected(event.target.checked ? [...selected, item] : selected.filter(i => i !== item))} />{item}</label>)}
      </fieldset>
      <p aria-live="polite">{reason || (hasDraft
        ? `You can review your choices in your existing draft (${label}) before sending.`
        : "Your choices will open in an editable enquiry for a bespoke system.")}</p>
      <div className="studio-actions">
        <button className="studio-button" type="button" disabled={sending || !!reason} onClick={openBrief}>Build something like this <span aria-hidden="true">↗</span></button>
        <Link to={hasDraft ? "/contact" : "/contact?intent=system"} className="studio-text-link">{hasDraft ? "Review existing draft" : "Just contact James"}</Link>
      </div>
    </div>
  </section>;
}

function latest(stages: Stage[]) { return stages[stages.length - 1]; }

export default function SystemExample() {
  const [queue, setQueue] = useState(initialQueue);
  const [current, setCurrent] = useState(0);
  const [original, setOriginal] = useState(false);
  const heading = useRef<HTMLHeadingElement>(null);
  const job = jobs[current];
  const stages = queue[current];
  const state = latest(stages);
  const revised = stages.includes("revised");
  const review = state === "review" || state === "revised";
  const path: Stage[] = stages.includes("changes")
    ? ["review", "changes", "revised", "approved", "press"] : ["review", "approved", "press"];
  const pending = queue.filter(history => latest(history) !== "press").length;
  const next = queue.findIndex(history => latest(history) !== "press");
  const details = {
    review: "Check the print run and colours before the job goes to press.",
    changes: "The designer has been asked for an indigo version. Printing is on hold.",
    revised: "The designer has switched the inks. Compare both versions before you approve.",
    approved: "Proof " + (revised ? 2 : 1) + " is signed off. " + job.operator + " can now take over at the press.",
    press: job.operator + " has the approved proof and print instructions." + (pending ? "" : " Every job is now at press.")
  };
  function change(history: Stage[]) {
    setOriginal(false);
    setQueue(queue.map((item, i) => i === current ? history : item));
  }
  function choose(i: number) {
    setOriginal(false);
    setCurrent(i);
  }
  function reset() {
    choose(0);
    setQueue(initialQueue);
  }
  // Keep focus in the job when an action replaces its button. Initial entry leaves focus alone.
  const focusAfterChange = useRef(false);
  function advance(stage: Stage) {
    focusAfterChange.current = true;
    change([...stages, stage]);
  }
  useLayoutEffect(() => {
    if (focusAfterChange.current) {
      focusAfterChange.current = false;
      heading.current?.focus();
    }
  }, [queue, current]);
  return <div className="journey-page print-example">
    <Link to="/services/systems" className="studio-text-link journey-back">← Business systems</Link>
    <header><h1>Run a print studio</h1><p>Pick a job, check its proof and hand it over. This fictional queue runs in your browser. Nothing goes to a real printer.</p></header>
    <section aria-label="Sample print studio" className="print-desk">
      <div className="print-tools">
        <strong><span aria-hidden="true" />Inkfold</strong>
        <span role="status">{jobs.length - pending} of {jobs.length} at press</span>
        <button type="button" className="studio-text-link" onClick={reset}>Reset<span className="sr-only"> example</span></button>
      </div>
      <div className="print-workspace">
        <div aria-label="Jobs in deadline order" role="group" className="print-queue">
          <h2>Today’s queue</h2>
          {jobs.map((item, i) => <button key={item.name} type="button" aria-pressed={current === i} onClick={() => choose(i)}>
            <strong>{item.name}</strong><span>{item.due}</span>
            <small>{states[latest(queue[i])]}</small>
          </button>)}
        </div>
        <div className="print-job">
          <div className="print-proof">
            <Print job={job} revised={revised && !original} />
            <span>Proof {revised && !original ? 2 : 1}</span>
          </div>
          <div className="print-instructions">
            <div className="print-label"><span id="print-state">{original ? "Previous version" : states[state]}</span>
              <button type="button" disabled={original || stages.length < 2} className="studio-text-link"
                onClick={() => { focusAfterChange.current = true; change(stages.slice(0, -1)); }}>Undo</button>
            </div>
            <h2 ref={heading} tabIndex={-1} aria-describedby="print-state print-task">{job.name} {job.item}</h2>
            <p className="print-spec">{job.run} · {job.stock} · Due {job.due}</p>
            <p id="print-task">{original ? "You’re looking at the first proof. Return to the new version to continue." : details[state]}</p>
          </div>
          <div className="print-actions">
            {review && !original && <button className="studio-button" type="button" onClick={() => advance("approved")}>Approve proof {revised ? 2 : 1}</button>}
            {state === "review" && <button type="button" className="studio-text-link" onClick={() => advance("changes")}>Ask for indigo</button>}
            {state === "changes" && <button className="studio-button" type="button" onClick={() => advance("revised")}>View revised proof</button>}
            {state === "revised" && <button className={original ? "studio-button" : "studio-text-link"} type="button" onClick={() => setOriginal(!original)}>{original ? "Return to proof 2" : "Compare with proof 1"}</button>}
            {state === "approved" && <button className="studio-button" type="button" onClick={() => advance("press")}>Send to press</button>}
            {state === "press" && (next >= 0 ? <button className="studio-button" type="button"
              onClick={() => { focusAfterChange.current = true; choose(next); }}>Next job · {jobs[next].name}</button>
              : <a href="#print-brief" className="studio-button">Choose features</a>)}
          </div>
          <ol className="print-log" aria-label="Job progress">
            {path.map(stage => <li key={stage} aria-current={state === stage ? "step" : undefined}>
              {stages.includes(stage) && state !== stage && <span className="sr-only">Completed </span>}
              {milestones[stage]}
            </li>)}
          </ol>
        </div>
      </div>
    </section>
    <WorkflowBrief />
  </div>;
}
