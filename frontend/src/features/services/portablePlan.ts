import { additions, maintenanceOptions, packages, pounds } from "./services";
import { knownCosts, type WebsitePlan } from "./websitePricing";

export const maxPlanBytes = 8192;
const buildChoices = [...packages,
  { value: "Discuss scope", title: "Discuss the scope", pence: null },
  { value: "", title: "Package undecided", pence: null }];
const careChoices = [...maintenanceOptions,
  { value: "Discuss aftercare", title: "Discuss aftercare later", pence: null },
  { value: "", title: "Aftercare undecided", pence: null }];

type Entry = { value: string; title: string; pence: number | null };
type Snapshot = { build: Entry; extras: Entry[]; care: Entry };
const price = (item: Entry) => item.pence === null ? "To discuss" : pounds(item.pence);
const row = (name: string, item: Entry) => [name, item.title, price(item)].join(" | ");

function formatPlan({ build, extras, care }: Snapshot) {
  const costs = knownCosts(build.pence, extras.map(item => item.pence), care.pence);
  return [
    "Crystal Powers website plan (v1)",
    "",
    row("Build", build),
    ...extras.map(item => row("Extra", item)),
    row("Monthly aftercare", care),
    "",
    "Known one-off costs | " + costs.oneOff,
    "Known first-year costs | " + costs.firstYear,
    costs.exclusions ? "Excludes " + costs.exclusions + "." : "Includes 12 months of aftercare.",
    "",
    "This is an estimate. James will confirm the scope and price before work starts.",
    "Open Services and choose Resume plan to check current prices and carry on.",
    "This file contains only website choices and prices. Add any notes again when you resume.",
    "",
  ].join("\n");
}

function invalid(): never {
  throw new Error("Invalid website plan");
}

// Never serialise the form or spread uploaded data into it. Each output string is
// generated from a catalogue entry, including the flag for a bespoke addition.
export function exportPlan(plan: WebsitePlan) {
  const selected = plan.selectedAdditions.split("|").filter(Boolean);
  const build = buildChoices.find(item => item.value === plan.packageSelection);
  const extras = additions.filter(item => selected.includes(item.value));
  const care = careChoices.find(item => item.value === plan.maintenanceSelection);
  if (!build || !care || selected.length !== extras.length) invalid();
  return formatPlan({ build, extras, care });
}

export function readPlan(file: string) {
  if (file.length > maxPlanBytes) invalid();
  const text = file.replace(/\r\n/g, "\n");
  const rows = text.split("\n");
  const changes: string[] = [];
  function parse(line: string, catalogue: Entry[]) {
    const [, title, amount] = line.split(" | ");
    const current = catalogue.find(item => item.title === title);
    if (!current || !amount) invalid();
    const saved = { ...current };
    if (amount !== "To discuss") {
      if (!/^£[0-9,]{1,9}\.[0-9]{2}$/.test(amount) || current.pence === null) invalid();
      saved.pence = Number(amount.replace(/[£,.]/g, ""));
      if (!Number.isSafeInteger(saved.pence) || saved.pence < 1) invalid();
    } else if (current.pence !== null) invalid();
    if (saved.pence !== current.pence) {
      changes.push(current.title + " was " + price(saved) + " in the file and is now " + price(current) + ".");
    }
    return saved;
  }

  const build = parse(rows[2] ?? "", buildChoices);
  const extras: Entry[] = [];
  let cursor = 3;
  while (rows[cursor]?.startsWith("Extra | ")) {
    const extra = parse(rows[cursor++], additions);
    if (extras.some(item => item.value === extra.value)) invalid();
    extras.push(extra);
  }
  const care = parse(rows[cursor] ?? "", careChoices);
  // Reconstruct every byte, including the version, headings and historical
  // arithmetic. Prices from the file are only used to detect changes.
  if (formatPlan({ build, extras, care }) !== text) invalid();
  const choices: WebsitePlan = {
    packageSelection: build.value,
    selectedAdditions: extras.map(item => item.value).join("|"),
    maintenanceSelection: care.value,
  };
  return { choices, changes };
}
