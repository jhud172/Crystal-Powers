import { ChangeEvent } from "react";

export type ContactFormState = {
  intent: string;
  projectInterest: string;
  websiteAddress: string;
  expectedResult: string;
  reproductionSteps: string;
  firstName: string;
  lastName: string;
  email: string;
  phoneNumber: string;
  preferredContactPoint: string;
  packageSelection: string;
  maintenanceSelection: string;
  selectedAdditions: string;
  otherAdditions: string;
  message: string;
  extraInformation: string;
};

export const initialContactForm: ContactFormState = {
  intent: "website",
  projectInterest: "",
  websiteAddress: "",
  expectedResult: "",
  reproductionSteps: "",
  firstName: "",
  lastName: "",
  email: "",
  phoneNumber: "",
  preferredContactPoint: "Email",
  packageSelection: "",
  maintenanceSelection: "",
  selectedAdditions: "",
  otherAdditions: "",
  message: "",
  extraInformation: ""
};

type FieldErrors = Record<string, string>;

type Props = {
  form: ContactFormState;
  errors: FieldErrors;
  onChange: (event: ChangeEvent<HTMLInputElement | HTMLSelectElement | HTMLTextAreaElement>) => void;
  docksSupport?: boolean;
  messagePrompt?: string;
  messageLimit?: number;
  part: "project" | "contact";
};

export function ContactFields({ form, errors, onChange, docksSupport = false, messagePrompt, messageLimit = 2500, part }: Props) {
  const invalid = (name: string) => ({ "aria-invalid": !!errors[name], "aria-describedby": errors[name] ? `${name}-error` : undefined });
  if (part === "contact") return (
    <>
      <div>
        <label htmlFor="firstName" className="field-label">First name</label>
        <input id="firstName" name="firstName" value={form.firstName} onChange={onChange} type="text" className="field-input" placeholder="First name" autoComplete="given-name" maxLength={80} required {...invalid("firstName")} />
        <ErrorText id="firstName-error" message={errors.firstName} />
      </div>
      <div>
        <label htmlFor="lastName" className="field-label">Last name (optional)</label>
        <input id="lastName" name="lastName" value={form.lastName} onChange={onChange} type="text" className="field-input" placeholder="Last name" autoComplete="family-name" maxLength={80} {...invalid("lastName")} />
        <ErrorText id="lastName-error" message={errors.lastName} />
      </div>
      <div>
        <label htmlFor="email" className="field-label">Email</label>
        <input id="email" name="email" value={form.email} onChange={onChange} type="email" className="field-input" placeholder="you@example.com" autoComplete="email" required maxLength={150} {...invalid("email")} />
        <ErrorText id="email-error" message={errors.email} />
      </div>
      <div>
        <label htmlFor="preferredContactPoint" className="field-label">{docksSupport ? "How should we reply?" : "Preferred contact point"}</label>
        <select id="preferredContactPoint" name="preferredContactPoint" value={form.preferredContactPoint} onChange={onChange} className="field-input" required {...invalid("preferredContactPoint")}>
          <option value="Email">Email</option>
          <option value="WhatsApp">WhatsApp</option>
        </select>
        <ErrorText id="preferredContactPoint-error" message={errors.preferredContactPoint} />
      </div>
      {form.preferredContactPoint === "WhatsApp" && (
      <div>
        <label htmlFor="phoneNumber" className="field-label">Phone number (for WhatsApp)</label>
        <input id="phoneNumber" name="phoneNumber" value={form.phoneNumber} onChange={onChange} type="tel" className="field-input" placeholder="+44 7..." autoComplete="tel" required maxLength={40} {...invalid("phoneNumber")} />
        <ErrorText id="phoneNumber-error" message={errors.phoneNumber} />
      </div>
      )}
    </>
  );
  const guidance = docksSupport || messagePrompt ? "" : form.intent === "support"
    ? "For example, the contact form stops working after I choose a date."
    : form.intent === "general" ? "A sentence or two is enough to get started."
      : form.intent === "app" ? "For example, I need an app that lets members book sessions on their phones."
        : form.intent === "system" ? "For example, I want enquiries from several inboxes to reach one shared queue."
          : "For example, I need a website that helps customers see my services and request a quote.";
  const extra = <>
    <label htmlFor="extraInformation" className="field-label">{docksSupport ? "Anything else? (optional)" : "Extra information"}</label>
    <textarea id="extraInformation" name="extraInformation" value={form.extraInformation} onChange={onChange} rows={4} className="field-input resize-y"
      placeholder={docksSupport ? "For example, the Crystal Docks version shown in the app." : "Anything else James should know, such as a target date or budget."}
      maxLength={2500} {...invalid("extraInformation")} />
    <ErrorText id="extraInformation-error" message={errors.extraInformation} />
  </>;
  return (
    <>
      <div className="services-form-span-two">
        <label htmlFor="message" className="field-label">{docksSupport ? "What do you need help with?" : form.intent === "support" ? "What happened or what would you like changed?" : form.intent === "general" ? "Your question" : "Tell me about your idea"}</label>
        <textarea id="message" name="message" value={form.message} onChange={onChange} rows={6} className="field-input resize-y" placeholder={messagePrompt ?? (docksSupport ? "Describe the issue and include your support reference if you chose to share one." : form.intent === "support" ? "Which page or feature needs help, what happened and what should happen instead?" : form.intent === "general" ? "What would you like to ask James?" : "Project type, timings, priorities and anything important about the build.")} required maxLength={messageLimit} {...invalid("message")} aria-describedby={[guidance && "message-example", errors.message && "message-error"].filter(Boolean).join(" ") || undefined} />
        {guidance && <p id="message-example" className="enquiry-note">{guidance}</p>}
        <ErrorText id="message-error" message={errors.message} />
      </div>
      {docksSupport ? <div className="services-form-span-two">{extra}</div>
        : <details className="services-form-span-two enquiry-attachments" open={!!(form.extraInformation || errors.extraInformation)}>
          <summary>Anything else? (optional)</summary>
          {extra}
        </details>}
    </>
  );
}

export function ErrorText({ message, id }: { message?: string; id?: string }) {
  return message ? <p id={id} className="field-error">{message}</p> : null;
}
