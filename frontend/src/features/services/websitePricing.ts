import type { ContactFormState } from "../contact/FormFields";
import { additions, maintenanceOptions, packages, pounds } from "./services";

export type WebsitePlan = Pick<ContactFormState, "packageSelection" | "selectedAdditions" | "maintenanceSelection">;
export type Choices = WebsitePlan & Partial<Pick<ContactFormState, "otherAdditions">>;

type Price = number | null;
export function knownCosts(build: Price, extras: Price[], monthly: Price) {
  const oneOff = [build, ...extras].filter((value): value is number => value !== null);
  const year = monthly === null ? oneOff : [...oneOff, 12 * monthly];
  const subtotal = (values: number[]) => values.length ? pounds(values.reduce((sum, cost) => sum + cost)) : "To discuss";
  const unknownWork = oneOff.length !== extras.length + 1;
  return {
    oneOff: subtotal(oneOff),
    pending: unknownWork && oneOff.length > 0,
    monthly: monthly === null ? "To discuss" : pounds(monthly),
    firstYear: subtotal(year),
    exclusions: [unknownWork && "work still to quote", monthly === null && "undecided aftercare"].filter(Boolean).join(" and "),
  };
}

export function websiteEstimate(form: Choices) {
  const plan = packages.find(item => item.value === form.packageSelection);
  const aftercare = maintenanceOptions.find(item => item.value === form.maintenanceSelection);
  const chosen = form.selectedAdditions.split("|").filter(Boolean);
  const extras = additions.filter(item => chosen.includes(item.value));
  const extraPrices = chosen.map(name => extras.find(item => item.value === name)?.pence ?? null);
  const costs = knownCosts(plan?.pence ?? null, extraPrices, aftercare?.pence ?? null);
  const customAdditions = chosen.includes("Other") ? form.otherAdditions?.trim() ?? "" : "";
  return { plan, aftercare, extras, customAdditions, ...costs };
}
