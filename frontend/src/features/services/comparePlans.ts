import { additions, packages } from "./services";
import { websiteEstimate, type WebsitePlan } from "./websitePricing";

// Match the published scope. A page is the only capacity upgrade sold separately,
// and the builder can include it just once. Bespoke work needs a reviewed quote.
export const needs = [
  { value: "Basic", label: "Explain my services and take enquiries", pages: 3 },
  { value: "Starter", label: "Give each service a dedicated section", pages: 5 },
  { value: "Standard", label: "Help people compare services and ask for quotes", pages: 7 },
  { value: "Experienced", label: "Connect a business tool or collect complex enquiries", pages: 10 },
  { value: "Multi Grade", label: "Support several audiences or business workflows", pages: 12 },
  { value: "Custom Quote", label: "Something bespoke", pages: null },
];

export function comparePlans(form: WebsitePlan, pages: number, purpose: string) {
  const required = needs.findIndex(item => item.value === purpose);
  const page = additions.find(item => item.value === "Additional page")!;
  const selected = form.selectedAdditions.split("|").filter(Boolean);
  const candidates = packages.map(item => {
    const tier = needs.findIndex(need => need.value === item.value);
    const capacity = needs[tier]?.pages;
    const quote = item.pence === null || capacity == null;
    const tooSmall = !quote && pages > capacity + 1;
    const needsPage = !quote && pages === capacity + 1;
    // When a total page count is given, include the extra only where needed.
    const extras = pages && !quote ? selected.filter(name => name !== page.value) : selected.slice();
    if (needsPage) extras.push(page.value);
    const choices = {
      packageSelection: item.value,
      maintenanceSelection: form.maintenanceSelection,
      selectedAdditions: extras.join("|"),
    };
    const estimate = websiteEstimate(choices);
    const obstacle = quote ? "James will need to quote for this."
      : tier < required ? "Outside the listed scope for your main task."
      : tooSmall ? "Too few pages, even with the extra page." : "";
    const includesPage = extras.includes(page.value);
    const base = item.pence === null || (includesPage && page.pence === null)
      ? null : item.pence + (includesPage ? page.pence! : 0);
    return { item, choices, estimate, obstacle, includesPage, base };
  });
  // Every other extra and monthly choice is identical across the two options.
  const eligible = candidates.filter(item => !item.obstacle && item.base !== null)
    .sort((a, b) => a.base! - b.base!);
  const best = pages || purpose ? eligible[0] : undefined;
  return { candidates, best, next: eligible[1] };
}
