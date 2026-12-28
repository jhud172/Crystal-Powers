import { websiteEstimate, type Choices } from "./websitePricing";
export { websiteEstimate } from "./websitePricing";

export function WebsiteEstimate({ form, itemise = false }: { form: Choices; itemise?: boolean }) {
  const { plan, aftercare, extras, oneOff, monthly, pending, customAdditions, firstYear, exclusions } = websiteEstimate(form);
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
    <dl className="estimate-year">
      <div><dt>{exclusions ? "Known first-year costs" : "First year including 12 months of aftercare"}</dt>
        <dd>{firstYear}{exclusions && firstYear !== "To discuss" && <small>Excludes {exclusions}</small>}</dd>
      </div>
    </dl>
    {itemise && <dl className="estimate-breakdown">
      <div><dt>Website build</dt><dd>{plan ? `${plan.title} · ${plan.price}` : "Discuss the scope with James"}</dd></div>
      <div><dt>Optional additions</dt><dd>{extras.length} selected
        {extras.map(item => <small key={item.value}>{item.title} · {item.price}</small>)}
      </dd></div>
      {customAdditions && <div><dt>Custom additions</dt><dd>{customAdditions}</dd></div>}
    </dl>}
    <p className="enquiry-note">This estimate covers the listed choices only. James will check any other requirements and confirm the price before work begins.</p>
  </div>;
}
