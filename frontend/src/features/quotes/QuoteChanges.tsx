import type { Quote } from "./QuotePanel";

type Line = Quote["terms"]["lines"][number];
const prices = new Intl.NumberFormat("en-GB", { style: "currency", currency: "GBP" });
export const pounds = (pence: number) => prices.format(pence / 100);
const calendar = new Intl.DateTimeFormat("en-GB", { day: "numeric", month: "long", year: "numeric", timeZone: "Europe/London" });
export const quoteDate = (value: string) => calendar.format(new Date(value));

// Line numbers can change. Cancel only exact pairs, including duplicate labels and payment frequency.
function changedLines(before: Line[], now: Line[]) {
  const added = now.slice();
  const removed = before.filter(line => {
    const match = added.findIndex(item => item.label === line.label && item.cadence === line.cadence && item.amountPence === line.amountPence);
    if (match < 0) return true;
    added.splice(match, 1);
    return false;
  });
  return { added, removed };
}

function itemText(items: Line[]) {
  return items.map(item => item.label + " · " + pounds(item.amountPence) + (item.cadence === "ONCE" ? " once" : " a month")).join("\n");
}

export function QuoteChanges({ current, previous }: { current: Quote; previous: Quote }) {
  const before = previous.terms;
  const now = current.terms;
  const { added, removed } = changedLines(before.lines, now.lines);
  const totals = [
    { label: "One-off", old: before.oneOffPence, value: now.oneOffPence },
    { label: "Monthly", old: before.monthlyPence, value: now.monthlyPence },
  ].filter(row => row.old !== row.value);
  const changes = [
    { title: "Included work", old: before.scope, value: now.scope },
    { title: "Exclusions", old: before.exclusions, value: now.exclusions },
    { title: "Milestones", old: before.milestones, value: now.milestones },
    { title: "Valid through (UK time)", old: quoteDate(before.expiresOn), value: quoteDate(now.expiresOn) },
  ].filter(field => field.old !== field.value);
  const itemChanges = !!(added.length || removed.length);
  if (!totals.length && !changes.length && !itemChanges) {
    return <p className="quote-matching">The terms and costs match version {previous.revision}.</p>;
  }
  return <details className="quote-difference">
    <summary>Changes since version {previous.revision}
      <span>{totals.length
        ? totals.map(row => row.label + " " + pounds(Math.abs(row.value - row.old)) + (row.value < row.old ? " less" : " more")).join(" · ")
        : "Totals unchanged"}</span>
      <span>{[...changes.map(field => field.title), ...(itemChanges ? ["Cost items"] : [])].join(" · ")}</span>
    </summary>
    <dl>
      {totals.map(row => <div key={row.label}><dt>{row.label} total</dt>
        <dd>{pounds(row.old)} to {pounds(row.value)}</dd></div>)}
      {itemChanges && <div><dt>Changed cost items</dt>
        <dd><b>Version {previous.revision}</b> {itemText(removed) || "None"}</dd>
        <dd><b>Version {current.revision}</b> {itemText(added) || "None"}</dd>
      </div>}
      {changes.map(field => <div key={field.title}>
        <dt>{field.title}</dt>
        <dd><b>Version {previous.revision}</b> {field.old}</dd>
        <dd><b>Version {current.revision}</b> {field.value}</dd>
      </div>)}
    </dl>
  </details>;
}
