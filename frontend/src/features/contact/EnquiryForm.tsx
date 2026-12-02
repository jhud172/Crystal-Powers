import { CopyableReference, ReferenceFiles, referenceTypes } from "../../components/ReferenceFiles";
import { PrivacyLink } from "../privacy/PrivacyPublication";
import { ChangeEvent, FormEvent, useEffect, useRef, useState } from "react";
import { ContactFields, ErrorText } from "./FormFields";
import { enquiryIntents, useEnquiry } from "./EnquiryContext";
import { ScopeFields } from "./ScopeFields";
import { focusEnquiryTarget, useFormFeedback } from "./useFormFeedback";
import { maintenanceOptions, packages } from "../services/services";
import { useNavigationProtection } from "../../app/NavigationProtection";

type Feedback = { success: boolean; message: string; fieldErrors?: Record<string, string>; requestId?: string | null };
const labels: Record<string, string> = { projectInterest: "Project reference", firstName: "Name", lastName: "Last name", email: "Email", phoneNumber: "Phone number", preferredContactPoint: "Contact method", message: "Message", intent: "Enquiry purpose", packageSelection: "Website starting point", maintenanceSelection: "Aftercare", otherAdditions: "Custom additions", websiteAddress: "Website address", expectedResult: "Expected result", reproductionSteps: "Steps to reproduce", referenceFiles: "Reference files" };

const docksProductAddress = "https://crystal-powers.com/docks";

export function EnquiryForm({ fromServices = false, docksSupport = false }: { fromServices?: boolean; docksSupport?: boolean }) {
  const { form, setForm, files, setFiles, sending, setSending, reset, submission, fileIdentity } = useEnquiry();
  const [status, setStatus] = useState<Feedback | null>(null);
  const [review, setReview] = useState(false);
  const [showAttachments, setShowAttachments] = useState(false);
  const [fileError, setFileError] = useState("");
  const [confirmReset, setConfirmReset] = useState(false);
  const formRef = useRef<HTMLFormElement>(null);
  const reviewRef = useRef<HTMLElement>(null);
  const feedbackRef = useRef<HTMLElement>(null);
  const busy = useRef(false);
  const request = useRef<AbortController | null>(null);
  const mounted = useRef(true);
  const errors = status?.fieldErrors ?? {};
  const requestLabel = docksSupport ? "support request" : "enquiry";
  useNavigationProtection(sending,"Your enquiry is being sent. Leave before its result is confirmed? It may already have been received.");
  useFormFeedback(status, formRef, feedbackRef);
  useEffect(() => { mounted.current = true; return () => { mounted.current = false; request.current?.abort(); setSending(false); }; }, [setSending]);
  useEffect(() => { if (review) focusEnquiryTarget(reviewRef.current); }, [review]);
  useEffect(() => { setReview(false); if (!status?.success) setStatus(null); }, [form.intent]);

  function update(event: ChangeEvent<HTMLInputElement | HTMLSelectElement | HTMLTextAreaElement>) {
    const { name, value } = event.target;
    setForm(current => ({ ...current, [name]: value }));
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
      if (formRef.current?.reportValidity()) {
        if (docksSupport && fileError) {
          setShowAttachments(true);
          formRef.current.querySelector<HTMLInputElement>("#referenceFiles")?.focus();
          return;
        }
        setReview(true); setStatus(null);
      }
      return;
    }
    busy.current = true; setSending(true); setStatus(null);
    const controller = new AbortController(); request.current = controller;
    const body = new FormData();
    // Keep inactive purpose fields out of the submitted brief, while retaining choices for edits.
    const payload = { ...form, ...(form.intent !== "website" ? { packageSelection: "", maintenanceSelection: "", selectedAdditions: "", otherAdditions: "" } : {}), ...(form.intent !== "support" ? { websiteAddress: "", expectedResult: "", reproductionSteps: "" } : {}),
      ...(docksSupport ? { websiteAddress: docksProductAddress } : {}) };
    Object.entries(payload).forEach(([name, value]) => body.append(name, value));
    files.forEach(file => body.append("referenceFiles", file));
    try {
      const signature = JSON.stringify([payload, files.map(file => [fileIdentity(file),file.name,file.type,file.size,file.lastModified])]);
      if (!submission.current || submission.current.signature !== signature) submission.current = { signature, key: crypto.randomUUID(), endpoint:fromServices || files.length ? "/api/services" : "/api/contact" };
      // An unchanged retry retains its original source/endpoint across Services and Contact.
      const response = await fetch(submission.current.endpoint, { method: "POST", body, headers: { "Idempotency-Key": submission.current.key }, signal: controller.signal });
      const result = await response.json() as Feedback;
      if (!mounted.current) return;
      if (!response.ok || !result.success) setReview(false);
      if (result.fieldErrors?.referenceFiles) setShowAttachments(true);
      setStatus({ ...result, success: response.ok && result.success });
      if (response.ok && result.success) { submission.current = null; reset(true); setReview(false); }
    } catch {
      if (mounted.current && !controller.signal.aborted) { setReview(false); setStatus({ success: false, message: `We could not confirm that your ${requestLabel} was sent. Your details are retained; please try again shortly.` }); }
    } finally { busy.current = false; if (mounted.current) setSending(false); }
  }

  if (status?.success) return <section ref={feedbackRef} className="enquiry-complete form-status" role="status" tabIndex={-1}>{!docksSupport && <p className="studio-eyebrow">ENQUIRY SENT</p>}<h2>{docksSupport ? "Support request sent" : "A good beginning."}</h2><p>{status.message}</p>{status.requestId && <CopyableReference value={status.requestId} />}{!docksSupport && <p>No project or payment is agreed by sending this form.</p>}<button type="button" className="studio-button" onClick={() => { setStatus(null); requestAnimationFrame(() => { if (mounted.current) document.getElementById("firstName")?.focus(); }); }}>{docksSupport ? "Start another request" : "Start another enquiry ↗"}</button></section>;

  return <form ref={formRef} className="enquiry-form" onSubmit={submit} noValidate>
    {status && <section ref={feedbackRef} className="form-status enquiry-feedback" role="alert" tabIndex={-1}><h2>{status.requestId ? "Your request is saved." : docksSupport ? "Check your support request" : "Please check your enquiry."}</h2><p>{status.message}</p>{status.requestId && <CopyableReference value={status.requestId} label="Saved request reference" />}{Object.keys(errors).length > 0 && <ul>{Object.entries(errors).map(([name, message]) => <li key={name}><a href={`#${name}`} onClick={event => { event.preventDefault(); focusEnquiryTarget(document.getElementById(name)); }}>{labels[name] ?? name}: {message}</a></li>)}</ul>}</section>}
    <fieldset disabled={sending}>
      {form.projectInterest && <div className="enquiry-project-interest"><p>Inspired by <strong>{form.projectInterest}</strong></p><p className="enquiry-note">A reference for the conversation, not an agreed specification or quote.</p><button type="button" className="studio-text-link" onClick={() => setForm(current => ({ ...current, projectInterest: "" }))}>Remove project reference</button></div>}
      {!review ? <>
        <div className="enquiry-field-grid"><ContactFields form={form} errors={errors} onChange={update} includeScope={false} docksSupport={docksSupport} /></div>
        {form.intent === "website" && <section className="enquiry-detail"><h2>Your website brief</h2><ScopeFields errors={errors} /></section>}
        {form.intent === "support" && <section className="enquiry-detail"><h2>{docksSupport ? "Troubleshooting details (optional)" : "Help James identify the issue"}</h2>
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
          }} />}
          <ErrorText id="referenceFiles-error" message={fileError || errors.referenceFiles} />
          {docksSupport && fileError && <button className="studio-text-link" type="button" onClick={() => { setFileError(""); formRef.current?.querySelector<HTMLInputElement>("#referenceFiles")?.focus(); }}>Continue without the rejected files</button>}
        </details>
      </> : <section ref={reviewRef} tabIndex={-1} className="enquiry-review">{!docksSupport && <p className="studio-eyebrow">REVIEW BEFORE SENDING</p>}<h2>{docksSupport ? "Review your support request" : "Does this look right?"}</h2><dl>{Object.entries(payloadForReview(form, docksSupport)).filter(([, value]) => !!value).map(([name, value]) => <div key={name}><dt>{labels[name] ?? name}</dt><dd>{value}</dd></div>)}</dl>{files.length > 0 && <ReferenceFiles files={files} identity={fileIdentity} />}<button type="button" className="studio-text-link" onClick={() => {
        setReview(false);
        if (docksSupport) requestAnimationFrame(() => formRef.current?.querySelector<HTMLInputElement>("#firstName")?.focus());
      }}>{docksSupport ? "← Edit request" : "← Edit your enquiry"}</button></section>}
      <p className="enquiry-note">{docksSupport ? "We use the details you send to respond to your request." : "Your details are used to respond to your enquiry. Sending does not commit you to a project, payment or aftercare plan."} <PrivacyLink className="studio-text-link"/></p>
      <div className="enquiry-actions"><button className="studio-button" type="submit">{sending ? "Sending…" : docksSupport ? (review ? "Send request" : "Review request →") : (review ? "Send enquiry ↗" : "Review enquiry →")}</button><button className="studio-text-link" type="button" onClick={() => setConfirmReset(true)}>{docksSupport ? "Clear this request" : "Clear this enquiry"}</button></div>
      {confirmReset && <div className="enquiry-reset" role="group" aria-label={docksSupport ? "Confirm clearing request" : "Confirm clearing enquiry"}><p>This clears your details, choices and reference files from this tab.</p><button type="button" onClick={() => { reset(); setStatus(null); setReview(false); setFileError(""); setConfirmReset(false); setShowAttachments(false);
        if (docksSupport) requestAnimationFrame(() => formRef.current?.querySelector<HTMLInputElement>("#firstName")?.focus()); }}>Clear everything</button><button type="button" onClick={() => setConfirmReset(false)}>{docksSupport ? "Keep my request" : "Keep my enquiry"}</button></div>}
      <p className="enquiry-note">{docksSupport ? "Your draft stays on this page until you send it or leave." : "You can move between Services and Contact without losing this brief. Refreshing or closing the tab clears it."}</p>
    </fieldset>
  </form>;
}

function payloadForReview(form: ReturnType<typeof useEnquiry>["form"], docksSupport: boolean): Record<string, string> {
  return { intent: docksSupport ? "Crystal Docks support" : enquiryIntents.find(item => item.value === form.intent)?.label ?? form.intent, projectInterest: form.projectInterest, firstName: `${form.firstName} ${form.lastName}`.trim(), email: form.email, preferredContactPoint: form.preferredContactPoint, phoneNumber: form.phoneNumber, message: form.message, extraInformation: form.extraInformation,
    ...(form.intent === "website" ? { packageSelection: packages.find(item => item.value === form.packageSelection)?.title ?? form.packageSelection, maintenanceSelection: maintenanceOptions.find(item => item.value === form.maintenanceSelection)?.title ?? form.maintenanceSelection, selectedAdditions: form.selectedAdditions.split("|").join(", "), otherAdditions: form.otherAdditions } : {}),
    ...(form.intent === "support" ? { websiteAddress: form.websiteAddress, expectedResult: form.expectedResult, reproductionSteps: form.reproductionSteps } : {}) };
}
