import type { ContactFormState } from "../contact/FormFields";
import { additions, maintenanceOptions, packages, pounds } from "./services";

type Choices = Pick<ContactFormState, "packageSelection" | "selectedAdditions" | "maintenanceSelection" | "otherAdditions">;

export function websiteEstimate(form: Choices) {
  const plan = packages.find(item => item.value === form.packageSelection);
  const aftercare = maintenanceOptions.find(item => item.value === form.maintenanceSelection);
  const chosen = form.selectedAdditions.split("|").filter(Boolean);
  const extras = additions.filter(item => chosen.includes(item.value));
  const prices = [plan, ...extras].flatMap(item => item?.pence == null ? [] : [item.pence]);
  const complete = prices.length === 1 + chosen.length;
  const oneOff = prices.length ? pounds(prices.reduce((sum, price) => sum + price, 0)) : "To discuss";
  const monthly = aftercare ? aftercare.price : "To discuss";
  const pending = !complete && prices.length > 0;
  const customAdditions = chosen.includes("Other") ? form.otherAdditions.trim() : "";
  return { plan, aftercare, extras, oneOff, monthly, pending, customAdditions };
}

export function WebsiteEstimate({ form, itemise = false }: { form: Choices; itemise?: boolean }) {
  const { plan, aftercare, extras, oneOff, monthly, pending, customAdditions } = websiteEstimate(form);
  return <div className="website-estimate">
    <dl className="estimate-totals" aria-live="polite" aria-atomic="true">
      <div>
        <dt>{pending ? "Known one-off costs" : "One-off estimate"}</dt>
        <dd>{oneOff}{pending && <small>Plus work still to quote</small>}</dd>
      </div>
      <div>
        <dt>Monthly aftercare</dt>
        <dd>{monthly}{aftercare && <small>{aftercare.title}</small>}</dd>
      </div>
    </dl>
    {itemise && <dl className="estimate-breakdown">
      <div><dt>Website build</dt><dd>{plan ? `${plan.title} · ${plan.price}` : "Discuss the scope with James"}</dd></div>
      <div><dt>Optional additions</dt><dd>{extras.length} selected
        {extras.map(item => <small key={item.value}>{item.title} · {item.price}</small>)}
      </dd></div>
      {customAdditions && <div><dt>Custom additions</dt><dd>{customAdditions}</dd></div>}
    </dl>}
    <p className="enquiry-note">James will confirm the scope and price with you before work begins.</p>
  </div>;
}
