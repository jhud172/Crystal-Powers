import { useEffect } from "react";
import { NavLink, useSearchParams } from "react-router-dom";
import { PageMotif } from "../features/experience/PageMotif";
import { enquiryIntents, hasEnquiryInput, isEnquiryIntent, useEnquiry } from "../features/contact/EnquiryContext";
import { supportTopics } from "../features/support/supportTopics";
import { EnquiryForm } from "../features/contact/EnquiryForm";
import { WebsiteEstimate } from "../features/services/WebsiteEstimate";

export function Contact() {
  const { form, setForm, files, sending, previewLine, supportTopic: draftTopic, setSupportTopic } = useEnquiry();
  const [search, setSearch] = useSearchParams();
  const incoming = search.get("intent");
  const confirmSwitch = isEnquiryIntent(incoming) && incoming !== form.intent && (hasEnquiryInput(form, files) || (form.intent === "support" && !!draftTopic));
  const support = form.intent === "support";
  const incomingTopic = search.get("topic");
  const supportTopic = support ? draftTopic : undefined;
  const canEditPreview = form.intent === "website" && previewLine.current && form.message.split("\n").includes(previewLine.current);
  const hasEstimate = form.intent === "website" && !!(form.packageSelection || form.maintenanceSelection || form.selectedAdditions);

  useEffect(() => {
    if (confirmSwitch) return;
    if (isEnquiryIntent(incoming)) setForm(current => current.intent === incoming ? current : { ...current, intent: incoming });
    if (incoming === "support" && incomingTopic !== null) {
      setSupportTopic(supportTopics.find(item => item.id === incomingTopic));
    }
  }, [incoming, incomingTopic, setForm, setSupportTopic, confirmSwitch]);

  function chooseIntent(intent: string, topic?: string) {
    setForm(current => current.intent === intent ? current : { ...current, intent });
    const params = new URLSearchParams({ intent });
    if (intent === "support" && topic === "") setSupportTopic(undefined);
    if (topic) params.set("topic", topic);
    if (search.get("from") === "services") params.set("from", "services");
    setSearch(params, { replace: true, preventScrollReset: true });
  }

  if (confirmSwitch) return <div className="studio-interior enquiry-page contact-workspace liquid-interior">
    <header className="enquiry-heading refined-heading">
      <h1>Keep your current draft?</h1>
      <p>You’ve already started a draft for “{enquiryIntents.find(item => item.value === form.intent)?.label}”.
        Switching will carry your message, contact details and any files into “{enquiryIntents.find(item => item.value === incoming)?.label}”.
        You can review them before sending.</p>
    </header>
    <div className="enquiry-actions">
      <button type="button" className="studio-button" disabled={sending} onClick={() => chooseIntent(form.intent)}>Keep current draft</button>
      <button type="button" className="studio-text-link" disabled={sending} onClick={() => setForm(current => ({ ...current, intent: incoming }))}>Switch and review</button>
    </div>
  </div>;

  return <div className="studio-interior enquiry-page contact-workspace liquid-interior">
    <header className="enquiry-heading refined-heading">
      <PageMotif kind="orbit" />
      <h1>{support ? "Request website support" : "Contact James"}</h1>
      <p>{support ? "Tell James which site needs attention and what you need help with." : "A short outline is enough. You can check and edit everything before you send it."}</p>
    </header>
    <div className="enquiry-purpose" role="group" aria-label="Enquiry purpose" id="intent">
      {enquiryIntents.map(item => <button type="button" disabled={sending} aria-pressed={form.intent === item.value}
        key={item.value} onClick={() => { if (item.value !== form.intent) chooseIntent(item.value); }}>{item.label}</button>)}
    </div>
    <div className="enquiry-layout" id="enquiry-details" tabIndex={-1}>
      <div>
        {support && <div className="enquiry-support-topic">
          <label className="field-label" htmlFor="supportTopic">What do you need help with?</label>
          <select id="supportTopic" className="field-input" value={supportTopic?.id ?? ""} disabled={sending}
            onChange={event => chooseIntent("support", event.target.value)}>
            <option value="">General website support</option>
            {supportTopics.map(item => <option key={item.id} value={item.id}>{item.title}</option>)}
          </select>
        </div>}
        {canEditPreview && !sending && <div className="brief-design-return">
          <span>Design notes included</span>
          <NavLink to="/services?intent=website&planner=preview" className="studio-text-link">Edit your design ↗</NavLink>
        </div>}
        <EnquiryForm fromServices={search.get("from") === "services"} supportTopic={supportTopic}
          onReset={() => { if (incomingTopic !== null) chooseIntent(form.intent, ""); }} />
      </div>
      <aside className="enquiry-aside" data-spotlight>
        {hasEstimate && <>
          <h2>Your estimate</h2>
          <WebsiteEstimate form={form} itemise />
        </>}
        <h2>What happens next?</h2>
        <p>{support ? "James will review your request against your support plan and discuss any extra cost before making changes."
          : "James will reply using your chosen contact method. You’ll agree the scope, timing and cost together before work starts."}</p>
        {support ? <NavLink to="/docks/support" className="studio-text-link">Get help with Crystal Docks ↗</NavLink>
          : <NavLink to="/services" className="studio-text-link">Explore services ↗</NavLink>}
      </aside>
    </div>
  </div>;
}
