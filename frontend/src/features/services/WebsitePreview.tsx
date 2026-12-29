import { useEffect, useRef, useState, type MutableRefObject } from "react";
import { Link, useNavigate } from "react-router-dom";
import { hasVisitDraft, useEnquiry } from "../contact/EnquiryContext";
import { focusEnquiryTarget } from "../contact/useFormFeedback";
import { additions, packages } from "./services";
import { websiteEstimate } from "./websitePricing";
import { PotteryPrint } from "./PotteryPrint";
import "./websitePreview.css";

const layouts = ["Split", "Gallery"] as const;
const colours = ["Clay", "Sea", "Ink"] as const;
const devices = ["Desktop", "Phone"] as const;
const tasks = [
  { label: "Enquiries", note: "an enquiry form", heading: "Pots for everyday rituals.", action: "Ask about a piece", feature: "",
    title: "Which piece?", detail: "Tell us the shape, glaze and number of pieces you have in mind." },
  { label: "Workshops", note: "a booking request form", heading: "Take a seat at the wheel.", action: "Request a place", feature: "Advanced booking form",
    title: "Wheel workshop", detail: "Saturday, 10am to noon. Choose a date and tell us how many places you’d like." },
  { label: "Journal", note: "a journal for regular posts", heading: "Notes from the kiln.", action: "Read the journal", feature: "Blog setup and styling",
    title: "A warmer white", detail: "A handful of ash left a soft speckle in our latest batch of glaze." },
] as const;

type Design = {
  layout: typeof layouts[number];
  colour: typeof colours[number];
  task: typeof tasks[number];
};

export type PreviewChoices = { design: Design; device: typeof devices[number] };

function designNote({ layout, colour, task }: Design) {
  return `I like the ${layout.toLowerCase()} layout and ${colour.toLowerCase()} palette in the website preview. I’d like to discuss ${task.note}.`;
}

// Recover only the exact suggestion we added, never display free text in the example.
function initialDesign(previous: string | null): Design {
  if (previous) {
    for (const layout of layouts) for (const colour of colours) for (const task of tasks) {
      if (designNote({ layout, colour, task }) === previous) return { layout, colour, task };
    }
  }
  return { layout: layouts[0], colour: colours[0], task: tasks[0] };
}

function SampleSite({ design, device }: { design: Design; device: typeof devices[number] }) {
  const { layout, colour, task } = design;
  const [inside, setInside] = useState(false);
  return <div className="site-study" data-device={device} data-colour={colour} data-layout={layout} role="group"
    aria-label={`${device} example for Linn Pottery. ${layout} layout, ${colour} palette.`}>
    <div key={device + layout + colour + task.label} className="study-page">
      <div className="study-brand">
        <strong>Linn Pottery</strong>
        <span>Studio &nbsp; / &nbsp; {task.label}</span>
      </div>
      <div className="study-main">
        <div className="study-copy">
          <span>Cardiff, Wales</span>
          <div aria-live="polite" aria-atomic="true">
            <strong>{inside ? task.title : task.heading}</strong>
            {inside && <span>{task.detail}</span>}
          </div>
          <button type="button" onClick={() => setInside(!inside)}>
            {inside && <span aria-hidden="true">← </span>}
            {inside ? "Back to studio" : task.action}
            {!inside && <span aria-hidden="true"> →</span>}
          </button>
        </div>
        <div className="study-art"><PotteryPrint /></div>
      </div>
    </div>
  </div>;
}

export default function WebsitePreview({ close, pending }: { close: () => void; pending: MutableRefObject<PreviewChoices | null> }) {
  const { form, files, setForm, sending, supportTopic, previewLine } = useEnquiry();
  const navigate = useNavigate();
  const title = useRef<HTMLHeadingElement>(null);
  useEffect(() => { focusEnquiryTarget(title.current); }, []);
  const lines = form.message.split("\n");
  const previous = previewLine.current ? lines.indexOf(previewLine.current) : -1;
  const [design, setDesign] = useState(() => pending.current?.design ?? initialDesign(previous >= 0 ? previewLine.current : null));
  const [device, setDevice] = useState<typeof devices[number]>(() => pending.current?.device ?? "Desktop");
  // Returning from Extras should restore the illustration, never consent to a price change.
  useEffect(() => { pending.current = { design, device }; }, [pending, design, device]);
  const [include, setInclude] = useState(false);
  const note = designNote(design);
  if (previous >= 0) lines[previous] = note;
  const message = lines.includes(note) ? lines.join("\n") : [form.message, note].filter(Boolean).join("\n\n");
  const different = form.intent !== "website" && hasVisitDraft({ form, files, supportTopic });
  const tooLong = message.length > 2500;
  const { task, layout, colour } = design;

  // An empty brief uses a labelled illustration of the starting price only.
  // Keep every existing extra and never count an existing addition twice.
  const addition = additions.find(item => task.feature === item.value);
  const selected = form.selectedAdditions.split("|").filter(Boolean);
  const added = addition && !selected.includes(addition.value) ? addition : undefined;
  const packageSelection = form.packageSelection || packages[0].value;
  const selectedAdditions = added ? [...selected, added.value].join("|") : form.selectedAdditions;
  const costs = websiteEstimate({ ...form, packageSelection, selectedAdditions });
  const canInclude = !form.packageSelection || !!added;
  const applyPlan = canInclude && include;

  function openEnquiry() {
    if (different || tooLong || sending) return;
    if (previous >= 0 || form.message !== message) previewLine.current = note;
    setForm(current => ({
      ...current, intent: "website", message,
      ...(applyPlan ? { packageSelection, selectedAdditions } : {}),
    }));
    navigate("/contact?intent=website&from=services");
  }

  return <section id="service-details" className="website-preview" aria-labelledby="website-preview-title"
    onKeyDown={event => { if (event.key === "Escape" && !event.defaultPrevented) close(); }}>
    <div className="builder-heading">
      <h2 id="website-preview-title" tabIndex={-1} ref={title}>Try a website design</h2>
      <button type="button" className="studio-text-link" onClick={close}>← Back to your brief</button>
    </div>
    <div className="design-workbench">
      <div className="design-result">
        <div className="design-toolbar">
          <span>Fictional studio</span>
          <div className="design-options" role="group" aria-label="Preview size">
            {devices.map(value => <button key={value} type="button" aria-pressed={device === value}
              onClick={() => setDevice(value)}>{value}</button>)}
          </div>
        </div>
        <div className="design-canvas">
          <SampleSite key={task.label} design={design} device={device} />
        </div>
      </div>
      <div className="design-controls">
        <fieldset><legend>Layout</legend>
          <div className="design-options">
            {layouts.map(value => <button key={value} type="button" aria-pressed={layout === value}
              onClick={() => setDesign({ ...design, layout: value })}>
              <span aria-hidden="true" className={"design-icon design-icon-" + value.toLowerCase()} /> {value}
            </button>)}
          </div>
        </fieldset>
        <fieldset><legend>Colour palette</legend>
          <div className="design-options">
            {colours.map(value => <button key={value} type="button" aria-pressed={colour === value}
              onClick={() => setDesign({ ...design, colour: value })}>
              <span aria-hidden="true" className="design-swatch" data-colour={value} /> {value}
            </button>)}
          </div>
        </fieldset>
        <fieldset><legend>Homepage focus</legend>
          <div className="design-options">
            {tasks.map(value => <button key={value.label} type="button" aria-pressed={task === value}
              onClick={() => { if (task !== value) { setInclude(false); setDesign({ ...design, task: value }); } }}>
              {value.label}
            </button>)}
          </div>
        </fieldset>
        <div className="design-cost" role="status" aria-atomic="true">
          <div><b>{!form.packageSelection ? "Example build" : costs.pending ? "Known one-off costs" : "One-off estimate"}</b><strong>{costs.oneOff}</strong></div>
          <p>{costs.plan?.title ?? "Bespoke scope"} · {costs.plan?.pence != null ? costs.plan.price : "To discuss"}</p>
          {addition && <p>{addition.title} · {addition.price}{!added && " (already selected)"}</p>}
          {costs.extras.filter(item => item.value !== task.feature).map(item =>
            <p key={item.value}>{item.title} · {item.pence === null ? "To discuss" : item.price} (still in your plan)</p>)}
          {costs.pending && <p>Plus work still to quote.</p>}
        </div>
        {!!selected.length && !different && <div className="design-extras">
          <p>Changing the preview keeps your existing extras.</p>
          <Link className="studio-text-link" to="?intent=website&step=1">Edit extras ↗</Link>
        </div>}
      </div>
    </div>
    <div className="design-handover">
      <div>
        <h3>Your design notes</h3>
        <p>{note}</p>
        <p className="design-hint">The illustration and layout are examples. James will confirm the scope and price. Monthly aftercare is separate.</p>
      </div>
      <div>
        {different ? <p role="status">Your draft is for a different service. Review it before starting a website enquiry.</p>
          : tooLong ? <p role="status">Shorten your draft before adding these notes. Your message is unchanged.</p> : <>
            {canInclude && <label className="design-include">
              <input type="checkbox" checked={include} disabled={sending} onChange={event => setInclude(event.target.checked)} />
              <span>Also add {[!form.packageSelection && costs.plan?.title, added?.title].filter(Boolean).join(" and ")} to my plan</span>
            </label>}
            <div className="design-actions">
              <button type="button" className="studio-button" disabled={sending} onClick={openEnquiry}>
                {applyPlan ? "Add notes and plan" : previous >= 0 ? "Update design notes" : "Add notes to enquiry"} <span aria-hidden="true">↗</span>
              </button>
            </div>
            <p className="design-hint">{applyPlan ? "We’ll keep your other choices." : "Your plan will stay the same."} You can edit the enquiry before sending.</p>
          </>}
        {(different || tooLong) && <Link className="studio-text-link" to="/contact">Review existing draft ↗</Link>}
      </div>
    </div>
  </section>;
}
