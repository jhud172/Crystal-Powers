import { useLayoutEffect, useRef, useState } from "react";
import { Link, useNavigate, useSearchParams } from "react-router-dom";
import { enquiryIntents, useEnquiry } from "../features/contact/EnquiryContext";
import { initialContactForm } from "../features/contact/FormFields";
import { DaylightPrint } from "../features/services/DaylightPrint";
import "./serviceJourneys.css";

const slots = ["Tuesday at 10am", "Tuesday at 2pm", "Friday at 4pm"];
const features = ["Time selection", "Staff approval", "Alternative times", "Customer status updates"];
type Side = "customer" | "studio";
type Booking = { state: "new" | "requested" | "confirmed"; slot: string }
  | { state: "offered"; slot: string; alternative: string };

function FeatureBrief({ intent }: { intent: "website" | "app" | "system" }) {
  const { form, setForm, files, sending, supportTopic, bookingLine } = useEnquiry();
  const [selected, setSelected] = useState(features);
  const navigate = useNavigate();
  const hasDraft = (form.intent === 'support' && !!supportTopic) || files.length > 0 || (Object.keys(form) as (keyof typeof form)[])
    .some(key => key !== "intent" && form[key] !== initialContactForm[key]);
  const target = hasDraft ? form.intent : intent;
  const label = enquiryIntents.find(item => item.value === target)?.label;
  const line = "I’d like to discuss these features from the booking example: " +
    features.filter(item => selected.includes(item)).join(", ").toLowerCase() + ".";
  // Replace only an exact, unedited line previously inserted by this button.
  const lines = form.message.split("\n");
  const previous = bookingLine.current ? lines.indexOf(bookingLine.current) : -1;
  if (previous >= 0) lines[previous] = line;
  const message = lines.includes(line) ? lines.join("\n") : [form.message, line].filter(Boolean).join("\n\n");
  const blocked = target === "support" || message.length > 2500;
  function openBrief() {
    if (blocked || !selected.length || sending) return;
    if (previous >= 0 || message !== form.message) bookingLine.current = line;
    setForm(current => ({ ...current, intent: target, message }));
    navigate("/contact?intent=" + target);
  }
  return <section className="journey-brief" aria-labelledby="sample-brief">
    <div><p className="studio-eyebrow">YOUR PROJECT</p><h2 id="sample-brief">What would you keep?</h2>
      <p>Choose what would help your customers. James can price those features for your project.</p></div>
    <div>
      <fieldset><legend className="sr-only">Features for your enquiry</legend>
        {features.map(item => <label key={item}><input type="checkbox" checked={selected.includes(item)}
          onChange={event => setSelected(event.target.checked ? [...selected, item] : selected.filter(i => i !== item))} />{item}</label>)}
      </fieldset>
      <p aria-live="polite">{blocked ? (target === "support" ? "There’s a support request in progress. Finish that first to keep your details separate." : "Your draft is too long to add these features. Shorten it first.")
        : !selected.length ? "Choose a feature or go straight to contact."
        : hasDraft ? `We’ll add your choices to your existing draft (${label}). You can edit it before sending.`
        : `You can edit your enquiry (${label}) before sending.`}</p>
      <div className="studio-actions">
        <button className="studio-button" type="button" disabled={sending || blocked || !selected.length} onClick={openBrief}>Build something like this <span aria-hidden="true">↗</span></button>
        <Link to={hasDraft ? "/contact" : "/contact?intent=" + target} className="studio-text-link">{hasDraft ? "Review existing draft" : "Just contact James"}</Link>
      </div>
    </div>
  </section>;
}

export default function BookingExample() {
  const [query] = useSearchParams();
  const source = query.get("intent");
  const intent = source === "website" || source === "system" ? source : "app";
  const studioFirst = query.get("view") === "studio";
  const start = (): Booking => ({ state: studioFirst ? "requested" : "new", slot: slots[0] });
  const [booking, setBooking] = useState<Booking>(start);
  const [side, setSide] = useState<Side>(studioFirst ? "studio" : "customer");
  const [round, setRound] = useState(0);
  const heading = useRef<HTMLHeadingElement>(null);
  const { state, slot } = booking;
  const customer = side === "customer";
  const otherSide = customer ? "studio" : "customer";
  const alternate = slots[(slots.indexOf(slot) + 1) % slots.length];
  const status = {
    new: customer ? "Choose a time" : "No requests yet",
    requested: customer ? "Waiting for the studio" : "One request to review",
    offered: customer ? "Does this time work?" : "Waiting for Alex",
    confirmed: customer ? "Your session is confirmed" : "Session confirmed"
  }[state];
  const actionable = customer ? state === "new" || state === "offered" : state === "requested";
  // Commit focus with the new status before another keyboard action can start.
  const focusStatus = useRef(false);
  useLayoutEffect(() => {
    if (focusStatus.current) {
      focusStatus.current = false;
      heading.current?.focus();
    }
  }, [booking, side]);
  function update(next: Booking, view = side) {
    focusStatus.current = true;
    setBooking(next);
    setSide(view);
  }
  function reset() {
    setRound(current => current + 1);
    update(start(), studioFirst ? "studio" : "customer");
  }
  return <div className="journey-page booking-example">
    <Link className="studio-text-link journey-back" to={intent === "website" ? "/services/websites" : intent === "system" ? "/services/systems" : "/services/apps"}>← {intent === "website" ? "Service websites" : intent === "system" ? "Business systems" : "Customer apps"}</Link>
    <header><h1>Try a booking</h1><p>Play both sides of a portrait session. This fictional example runs in your browser. No bookings or messages leave this page.</p></header>
    <section className="booking-frame" aria-label="Sample booking">
      <div className="booking-tools">
        <div role="group" aria-label="View as">
          {(["customer", "studio"] as const).map(view => <button type="button" key={view} aria-pressed={view === side}
            onClick={() => setSide(view)}>{view === "customer" ? "Customer" : "Studio"}</button>)}
        </div>
        <button type="button" className="studio-text-link" onClick={reset}>Reset<span className="sr-only"> example</span> <span aria-hidden="true">↺</span></button>
      </div>
      <div className="booking-sheet">
        <div className="booking-art">
          <DaylightPrint />
          <div><p className="studio-eyebrow">DAYLIGHT STUDIO</p><strong>Portrait session</strong><p>30 minutes · Sample booking</p></div>
        </div>
        <div className="booking-actions">
          <p className="studio-eyebrow">{customer ? "ALEX · CUSTOMER" : "STUDIO · BOOKINGS"}</p>
          <h2 ref={heading} tabIndex={-1} aria-live="polite">{status}</h2>
          {state === "new" && (customer ? <>
            <div role="group" aria-label="Available times" className="booking-options">
              {slots.map(time => <button key={time} type="button" aria-pressed={slot === time} onClick={() => setBooking({state, slot: time})}>{time}</button>)}
            </div>
            <button className="studio-button" type="button" onClick={() => update({state: "requested", slot})}>Request this time</button>
          </> : <p>Switch to the customer to request a time for Alex.</p>)}
          {state === "requested" && <>
            <p>{customer ? "You’ve asked for " : "Alex has asked for "}<strong>{slot}</strong>. {customer ? "Switch sides to review the request." : "Confirm the session or offer another time."}</p>
            {!customer && <div className="studio-actions">
              <button className="studio-button" type="button" onClick={() => update({state: "confirmed", slot})}>Confirm booking</button>
              <button className="studio-text-link" type="button" onClick={() => update({state: "offered", slot, alternative: alternate})}>Offer {alternate}</button>
            </div>}
          </>}
          {state === "offered" && <>
            <p>{customer ? "The studio can offer " : "You’ve offered "}<strong>{booking.alternative}</strong> instead of {slot}.</p>
            {customer && <div className="studio-actions">
              <button className="studio-button" type="button" onClick={() => update({state: "confirmed", slot: booking.alternative})}>Accept new time</button>
              <button className="studio-text-link" type="button" onClick={() => update({state: "new", slot})}>Decline and choose again</button>
            </div>}
          </>}
          {state === "confirmed" && <p>{customer ? "See you on " : "Alex is booked in for "}<strong>{slot}</strong>. Both sides now show the same appointment.</p>}
          {!actionable && <button className="studio-button" type="button" onClick={() => update(booking, otherSide)}>
            {customer ? "View as studio" : "View as customer"} <span aria-hidden="true">→</span>
          </button>}
        </div>
      </div>
    </section>
    <FeatureBrief key={round} intent={intent} />
  </div>;
}
