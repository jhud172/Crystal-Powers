import { CopyableReference, ReferenceFiles, referenceTypes } from "../../components/ReferenceFiles";
import { PrivacyLink } from "../privacy/PrivacyPublication";
import { ChangeEvent, FormEvent, useEffect, useRef, useState } from "react";
import { ContactFields, ErrorText } from "./FormFields";
import { enquiryIntents, useEnquiry } from "./EnquiryContext";
import { EnquiryStep } from "./EnquiryStep";
import { ScopeFields } from "./ScopeFields";
import { focusEnquiryTarget, useFormFeedback } from "./useFormFeedback";
import { maintenanceOptions, packages } from "../services/services";
import type { SupportTopic } from "../support/supportTopics";
import { useNavigationProtection } from "../../app/NavigationProtection";

type Feedback = { success: boolean; message: string; fieldErrors?: Record<string, string>; requestId?: string | null };
const labels: Record<string, string> = {
  projectInterest: "Project reference", firstName: "Name", lastName: "Last name", email: "Email",
  phoneNumber: "Phone number", preferredContactPoint: "Contact method", message: "Message",
  extraInformation: "Extra information", intent: "Enquiry purpose", packageSelection: "Website starting point",
  maintenanceSelection: "Aftercare", selectedAdditions: "Additions", otherAdditions: "Custom additions",
  websiteAddress: "Website address", expectedResult: "Expected result", reproductionSteps: "Steps to reproduce",
  referenceFiles: "Reference files"
};

const replyFields = new Set(["firstName", "lastName", "email", "preferredContactPoint", "phoneNumber"]);
const scopeFields = new Set(["packageSelection", "maintenanceSelection", "selectedAdditions", "otherAdditions"]);
const stages = [
  { id: "project", label: "Brief" },
  { id: "contact", label: "Contact" },
  { id: "review", label: "Review" }
] as const;
type Stage = typeof stages[number]["id"];

const docksProductAddress = "https://crystal-powers.com/docks";

export function EnquiryForm({ fromServices = false, docksSupport = false, supportTopic, onReset }: { fromServices?: boolean; docksSupport?: boolean; supportTopic?: SupportTopic; onReset?: () => void }) {
  const { form, setForm, files, setFiles, sending, setSending, reset, submission, fileIdentity } = useEnquiry();
  const [status, setStatus] = useState<Feedback | null>(null);
  const [stage, setStage] = useState<Stage>("project");
  const [showScope, setShowScope] = useState(false);
  const review = stage === "review";
  const showProjectFields = !review && (docksSupport || stage === "project");
  const showContactFields = !review && (docksSupport || stage === "contact");
  const [showAttachments, setShowAttachments] = useState(false);
  const [fileError, setFileError] = useState("");
  const [confirmReset, setConfirmReset] = useState(false);
  const formRef = useRef<HTMLFormElement>(null);
  const stageHeading = useRef<HTMLHeadingElement>(null);
  const feedbackRef = useRef<HTMLElement>(null);
  const busy = useRef(false);
  const request = useRef<AbortController | null>(null);
  const mounted = useRef(true);
  const errors = status?.fieldErrors ?? {};
  const topicPrefix = supportTopic ? `Support topic: ${supportTopic.title}\n\n` : "";
  const messageLimit = 2500 - topicPrefix.length;
  const importedPackage = packages.find(item => item.value === form.packageSelection);
  const requestLabel = docksSupport ? "support request" : "enquiry";
  useNavigationProtection(sending,"Your enquiry is being sent. Leave before its result is confirmed? It may already have been received.");
  useFormFeedback(status, formRef, feedbackRef);
  useEffect(() => { mounted.current = true; return () => { mounted.current = false; request.current?.abort(); setSending(false); }; }, [setSending]);
  useEffect(() => {
    setStage("project");
    setStatus(current => current?.success ? current : null);
    setConfirmReset(false);
  }, [form.intent, supportTopic]);

  function moveTo(next: Stage) {
    setStage(next);
    setStatus(null);
    setConfirmReset(false);
    requestAnimationFrame(() => focusEnquiryTarget(stageHeading.current));
  }

  function showField(name: string) {
    if (scopeFields.has(name)) setShowScope(true);
    if (name === "referenceFiles") setShowAttachments(true);
    const targetStage = replyFields.has(name) ? "contact" : "project";
    // Docks puts both sets of fields on the first step. Leave review before focusing a rejection.
    setStage(docksSupport ? "project" : targetStage);
    requestAnimationFrame(() => {
      const control = document.getElementById(name);
      const disclosure = control?.closest("details");
      if (disclosure) disclosure.open = true;
      focusEnquiryTarget(control ?? stageHeading.current);
    });
  }

  function clearFieldError(name: string) {
    if (!errors[name]) return;
    const remaining = { ...errors };
    delete remaining[name];
    setStatus(current => current && Object.keys(remaining).length ? { ...current, fieldErrors: remaining } : null);
  }

  function update(event: ChangeEvent<HTMLInputElement | HTMLSelectElement | HTMLTextAreaElement>) {
    const { name, value } = event.target;
    setForm(current => ({ ...current, [name]: value }));
    if (name === "preferredContactPoint" && value !== "WhatsApp") clearFieldError("phoneNumber");
  }
  function addFiles(event: ChangeEvent<HTMLInputElement>) {
    const next = [...files, ...Array.from(event.target.files ?? [])];
    const error = next.length > 5 ? "Choose up to five files." : next.reduce((sum, file) => sum + file.size, 0) > 15 * 1024 * 1024 ? "The total upload limit is 15 MB." : next.some(file => !referenceTypes.includes(file.type)) ? "Choose JPEG, PNG, GIF, WebP, MP4, WebM or MOV files." : "";
    setFileError(error);
    if (!error) setFiles(next);
    event.target.value = "";
  }
  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (busy.current) return;
    if (!review) {
      const controls = formRef.current?.querySelectorAll<HTMLInputElement | HTMLSelectElement | HTMLTextAreaElement>("input, select, textarea") ?? [];
      const fieldErrors: Record<string, string> = {};
      for (const control of controls) {
        if (control.id && !control.validity.valid) fieldErrors[control.id] = control.validationMessage;
      }
      if (showContactFields && !form.firstName.trim()) fieldErrors.firstName = "Enter your first name.";
      if (showContactFields && form.preferredContactPoint === "WhatsApp" && !form.phoneNumber.trim()) {
        fieldErrors.phoneNumber = "Enter a phone number for a WhatsApp reply.";
      }
      if (showProjectFields && !form.message.trim()) fieldErrors.message = "Describe what you need help with.";
      else if (showProjectFields && form.message.length > messageLimit) fieldErrors.message = `Keep the message to ${messageLimit} characters for this topic.`;
      if (showProjectFields && form.intent === "website" && form.selectedAdditions.split("|").includes("Other") && !form.otherAdditions.trim()) {
        fieldErrors.otherAdditions = "Describe the custom additions you need, or untick Other.";
      }
      if (showProjectFields && form.intent === "support" && !docksSupport && !isWebsiteAddress(form.websiteAddress)) {
        fieldErrors.websiteAddress = "Enter the full website address, starting with https:// or http:// and without any login details.";
      }
      if (Object.keys(fieldErrors).length) {
        if (Object.keys(fieldErrors).some(name => scopeFields.has(name))) setShowScope(true);
        setStatus({ success: false, message: "Check the highlighted fields before continuing.", fieldErrors });
        return;
      }
      if (showProjectFields && fileError) {
        showField("referenceFiles");
        return;
      }
      moveTo(showContactFields ? "review" : "contact");
      return;
    }
    busy.current = true; setSending(true); setStatus(null);
    const controller = new AbortController(); request.current = controller;
    const body = new FormData();
    // Keep inactive purpose fields out of the submitted brief, while retaining choices for edits.
    const brief = websiteBrief(form);
    const payload = { ...form, ...brief, ...replyAndProject(form), ...(form.intent !== "support" ? { websiteAddress: "", expectedResult: "", reproductionSteps: "" } : {}),
      ...(docksSupport ? { websiteAddress: docksProductAddress } : {}), message: topicPrefix + form.message };
    Object.entries(payload).forEach(([name, value]) => body.append(name, value));
    files.forEach(file => body.append("referenceFiles", file));
    try {
      const signature = JSON.stringify([payload, files.map(file => [fileIdentity(file),file.name,file.type,file.size,file.lastModified])]);
      if (!submission.current || submission.current.signature !== signature) submission.current = { signature, key: crypto.randomUUID(), endpoint:fromServices || files.length ? "/api/services" : "/api/contact" };
      // An unchanged retry retains its original source/endpoint across Services and Contact.
      const response = await fetch(submission.current.endpoint, { method: "POST", body, headers: { "Idempotency-Key": submission.current.key }, signal: controller.signal });
      const result = await response.json() as Feedback;
      if (!mounted.current) return;
      const invalidField = Object.keys(result.fieldErrors ?? {})[0];
      if ((!response.ok || !result.success) && invalidField) showField(invalidField);
      setStatus({ ...result, success: response.ok && result.success });
      if (response.ok && result.success) { reset(true); onReset?.(); setStage("project"); }
    } catch {
      if (mounted.current && !controller.signal.aborted) { setStatus({ success: false, message: `We could not confirm that your ${requestLabel} was sent. Your details are still here. Please try again shortly.` }); }
    } finally { busy.current = false; if (mounted.current) setSending(false); }
  }

  if (status?.success) return <section ref={feedbackRef} className="enquiry-complete form-status" role="status" tabIndex={-1}>{!docksSupport && <p className="studio-eyebrow">CRYSTAL POWERS</p>}<h2>{docksSupport ? "Support request sent" : "Enquiry sent"}</h2><p>{status.message}</p>{status.requestId && <CopyableReference value={status.requestId} />}{!docksSupport && <p>No project or payment is agreed by sending this form.</p>}<button type="button" className="studio-button" onClick={() => { moveTo("project"); if (docksSupport) requestAnimationFrame(() => document.getElementById("firstName")?.focus()); }}>{docksSupport ? "Start another request" : "Start another enquiry ↗"}</button></section>;

  return <form ref={formRef} className="enquiry-form" onSubmit={submit} noValidate>
    {status && <section ref={feedbackRef} className="form-status enquiry-feedback" role="alert" tabIndex={-1}><h2>{status.requestId ? "Your request is saved." : docksSupport ? "Check your support request" : "Please check your enquiry."}</h2><p>{status.message}</p>{status.requestId && <CopyableReference value={status.requestId} label="Saved request reference" />}{Object.keys(errors).length > 0 && <ul>{Object.entries(errors).map(([name, message]) => <li key={name}><a href={`#${name}`} onClick={event => { event.preventDefault(); showField(name); }}>{labels[name] ?? name}: {message}</a></li>)}</ul>}</section>}
    <fieldset disabled={sending}>
      {!docksSupport && <ol className="enquiry-stage-progress" aria-label="Enquiry progress">
        {stages.map(({ id, label }) => <li key={id} aria-current={stage === id ? "step" : undefined}>{label}</li>)}
      </ol>}
      <EnquiryStep index={docksSupport ? null : stages.findIndex(item => item.id === stage)}>
        {stage !== "review" && !docksSupport && <h2 ref={stageHeading} tabIndex={-1} className="enquiry-stage-heading">{stage === "project" ? (form.intent === "support" ? "Your support request" : form.intent === "general" ? "Your question" : "Your project") : "How to reach you"}</h2>}
        {showProjectFields && replyAndProject(form).projectInterest && <div className="enquiry-project-interest">
          <p>Inspired by <strong>{form.projectInterest}</strong></p>
          <button type="button" className="studio-text-link" onClick={() => setForm(current => ({ ...current, projectInterest: "" }))}>Remove project reference</button>
        </div>}
        {showContactFields && <div className="enquiry-field-grid"><ContactFields form={form} errors={errors} onChange={update} docksSupport={docksSupport} part="contact" /></div>}
        {showProjectFields && <>
          <div className="enquiry-field-grid"><ContactFields form={form} errors={errors} onChange={update} docksSupport={docksSupport} part="project" messagePrompt={supportTopic?.prompt} messageLimit={messageLimit} /></div>
          {form.intent === "website" && <details className="enquiry-attachments" open={showScope} onToggle={event => setShowScope(event.currentTarget.open)}>
            <summary>{importedPackage ? "Website brief: " + importedPackage.title : "Website package, additions and aftercare (optional)"}</summary>
            <p className="enquiry-note">Leave any choice open to discuss it with James.</p>
            <ScopeFields errors={errors} optional />
          </details>}
          {form.intent === "support" && <section className="enquiry-detail"><h2>{docksSupport ? "Troubleshooting details (optional)" : "Website details"}</h2>
            {!docksSupport && <><label htmlFor="websiteAddress" className="field-label">Website address</label><input id="websiteAddress" name="websiteAddress" className="field-input" type="url" value={form.websiteAddress} onChange={update} placeholder="https://your-website.com" maxLength={2048} required aria-invalid={!!errors.websiteAddress} aria-describedby={errors.websiteAddress ? "websiteAddress-error" : undefined} /><ErrorText id="websiteAddress-error" message={errors.websiteAddress} /></>}
            <label htmlFor="expectedResult" className="field-label">What did you expect? (optional)</label><textarea id="expectedResult" name="expectedResult" className="field-input" rows={3} maxLength={1500} value={form.expectedResult} onChange={update} aria-invalid={!!errors.expectedResult} aria-describedby={errors.expectedResult ? "expectedResult-error" : undefined} /><ErrorText id="expectedResult-error" message={errors.expectedResult} />
            <label htmlFor="reproductionSteps" className="field-label">Steps to reproduce (optional)</label><textarea id="reproductionSteps" name="reproductionSteps" className="field-input" rows={3} maxLength={2500} value={form.reproductionSteps} onChange={update} aria-invalid={!!errors.reproductionSteps} aria-describedby={errors.reproductionSteps ? "reproductionSteps-error" : undefined} /><ErrorText id="reproductionSteps-error" message={errors.reproductionSteps} />
          </section>}
          <details className="enquiry-attachments" open={showAttachments} onToggle={event => setShowAttachments(event.currentTarget.open)}>
            <summary>{docksSupport ? "Attachments" : "Reference files"} (optional) · {files.length} selected</summary>
            <label className="field-label" htmlFor="referenceFiles">Images or short videos</label>
            <input id="referenceFiles" type="file" accept={referenceTypes.join(",")} multiple onChange={addFiles}
              aria-invalid={!!(fileError || errors.referenceFiles)}
              aria-describedby={fileError || errors.referenceFiles ? "upload-guidance referenceFiles-error" : "upload-guidance"} />
            <p id="upload-guidance" className="enquiry-note">Up to five files and 15 MB total. Choose JPEG, PNG, GIF, WebP, MP4, WebM or MOV. Images can be up to 12,000 pixels per side and 80 megapixels. Check previews for passwords or private details before sending.</p>
            {files.length > 0 && <ReferenceFiles files={files} identity={fileIdentity} onRemove={file => {
              setFiles(current => current.filter(item => item !== file));
              setFileError("");
              clearFieldError("referenceFiles");
            }} />}
            <ErrorText id="referenceFiles-error" message={fileError || errors.referenceFiles} />
            {fileError && <button className="studio-text-link" type="button" onClick={() => { setFileError(""); formRef.current?.querySelector<HTMLInputElement>("#referenceFiles")?.focus(); }}>Continue without the rejected files</button>}
          </details>
        </>}
        {review && <section className="enquiry-review"><h2 ref={stageHeading} tabIndex={-1}>{docksSupport ? "Review your support request" : "Review and send"}</h2><dl>{supportTopic && <div><dt>Support topic</dt><dd>{supportTopic.title}</dd></div>}{Object.entries(payloadForReview(form, docksSupport)).filter(([, value]) => !!value).map(([name, value]) => <div key={name}><dt>{labels[name] ?? name}</dt><dd>{value}</dd></div>)}</dl>{files.length > 0 && <ReferenceFiles files={files} identity={fileIdentity} />}<div className="enquiry-actions">
          <button type="button" className="studio-text-link" onClick={() => moveTo("project")}>{docksSupport ? "Edit request" : "Edit your project"}</button>
          {!docksSupport && <button type="button" className="studio-text-link" onClick={() => moveTo("contact")}>Edit contact details</button>}
        </div></section>}
        <p className="enquiry-note">{docksSupport ? "We use the details you send to respond to your request." : "Your details are used to respond to your enquiry. Sending does not commit you to a project, payment or aftercare plan."} <PrivacyLink className="studio-text-link"/></p>
        <div className="enquiry-actions">
          {stage === "contact" && !docksSupport && <button type="button" className="studio-text-link" onClick={() => moveTo("project")}>Back to your project</button>}
          <button className="studio-button" type="submit">{sending ? "Sending…" : docksSupport ? (review ? "Send request" : "Review request →") : review ? "Send enquiry ↗" : stage === "project" ? "Continue to contact details" : "Review enquiry →"}</button><button className="studio-text-link" type="button" onClick={() => setConfirmReset(true)}>{docksSupport ? "Clear this request" : "Clear this enquiry"}</button></div>
        {confirmReset && <div className="enquiry-reset" role="group" aria-label={docksSupport ? "Confirm clearing request" : "Confirm clearing enquiry"}><p>This clears your details, choices and reference files from this tab.</p><button type="button" onClick={() => { reset(true); onReset?.(); moveTo("project"); setFileError(""); setConfirmReset(false); setShowAttachments(false); setShowScope(false);
          if (docksSupport) requestAnimationFrame(() => formRef.current?.querySelector<HTMLInputElement>("#firstName")?.focus()); }}>Clear everything</button><button type="button" onClick={() => setConfirmReset(false)}>{docksSupport ? "Keep my request" : "Keep my enquiry"}</button></div>}
        <p className="enquiry-note">{docksSupport ? "Your draft stays on this page until you send it or leave." : "You can move between Services and Contact without losing this brief. Refreshing or closing the tab clears it."}</p>
      </EnquiryStep>
    </fieldset>
  </form>;
}

function isWebsiteAddress(address: string) {
  try {
    const url = new URL(address);
    return /^https?:\/\//i.test(address) && !!url.hostname && !url.username && !url.password;
  } catch {
    return false;
  }
}

// A change of purpose or reply method must not send details hidden from the review.
function replyAndProject(form: ReturnType<typeof useEnquiry>["form"]) {
  return {
    phoneNumber: form.preferredContactPoint === "WhatsApp" ? form.phoneNumber : "",
    projectInterest: form.intent === "support" ? "" : form.projectInterest
  };
}

function payloadForReview(form: ReturnType<typeof useEnquiry>["form"], docksSupport: boolean): Record<string, string> {
  const brief = websiteBrief(form);
  return { intent: docksSupport ? "Crystal Docks support" : enquiryIntents.find(item => item.value === form.intent)?.label ?? form.intent, ...replyAndProject(form), firstName: `${form.firstName} ${form.lastName}`.trim(), email: form.email, preferredContactPoint: form.preferredContactPoint, message: form.message, extraInformation: form.extraInformation,
    ...(form.intent === "website" ? { packageSelection: packages.find(item => item.value === brief.packageSelection)?.title ?? (brief.packageSelection === "Discuss scope" ? "Discuss the scope with James" : brief.packageSelection), maintenanceSelection: maintenanceOptions.find(item => item.value === brief.maintenanceSelection)?.title ?? (brief.maintenanceSelection === "Discuss aftercare" ? "Discuss aftercare later" : brief.maintenanceSelection), selectedAdditions: brief.selectedAdditions.split("|").join(", "), otherAdditions: brief.otherAdditions } : {}),
    ...(form.intent === "support" ? { websiteAddress: form.websiteAddress, expectedResult: form.expectedResult, reproductionSteps: form.reproductionSteps } : {}) };
}

function websiteBrief(form: ReturnType<typeof useEnquiry>["form"]) {
  if (form.intent !== "website") {
    return { packageSelection: "", maintenanceSelection: "", selectedAdditions: "", otherAdditions: "" };
  }
  return {
    packageSelection: form.packageSelection || "Discuss scope",
    maintenanceSelection: form.maintenanceSelection || "Discuss aftercare",
    selectedAdditions: form.selectedAdditions,
    otherAdditions: form.selectedAdditions.split("|").includes("Other") ? form.otherAdditions : ""
  };
}
