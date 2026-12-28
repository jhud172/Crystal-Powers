import { useEffect, useRef, useState, type ReactNode } from "react";
import { NavLink } from "react-router-dom";
import { useEnquiry } from "../contact/EnquiryContext";
import { focusEnquiryTarget } from "../contact/useFormFeedback";
import { comparePlans, needs } from "./comparePlans";
import { exportPlan, maxPlanBytes, readPlan } from "./portablePlan";
import { packages, pounds } from "./services";
import { websiteEstimate, type WebsitePlan } from "./websitePricing";

type Close = (choices?: WebsitePlan) => void;
type Pair<T> = [T, T];

export default function WebsitePlanner({ mode, close }: { mode: "compare" | "resume"; close: Close }) {
  const heading = useRef<HTMLHeadingElement>(null);
  useEffect(() => { focusEnquiryTarget(heading.current); }, [mode]);

  return <section id="service-details" className="website-planner" aria-labelledby="website-planner-title"
    onKeyDown={event => { if (event.key === "Escape" && !event.defaultPrevented) close(); }}>
    <div className="builder-heading">
      <h2 id="website-planner-title" ref={heading} tabIndex={-1}>{mode === "compare" ? "Compare website plans" : "Save or resume your plan"}</h2>
      <button className="studio-text-link" type="button" onClick={() => close()}>← Back to your brief</button>
    </div>
    {mode === "compare" ? <Compare close={close} /> : <SaveAndResume close={close} />}
    <NavLink className="studio-text-link" to="/contact?intent=website&from=services">Ask James about a website ↗</NavLink>
  </section>;
}

function PriceSheet({ columns, plans, scope, actions }: {
  columns: Pair<ReactNode>; plans: Pair<WebsitePlan>; scope?: Pair<ReactNode>; actions?: Pair<ReactNode>;
}) {
  const prices = plans.map(websiteEstimate);
  const row = (label: string, cells: ReactNode[], className?: string) =>
    <tr className={className}><th scope="row">{label}</th>{cells.map((cell, i) => <td key={i}>{cell}</td>)}</tr>;
  return <table className="website-price-sheet" aria-label="Website plan comparison at current prices">
    <thead><tr><td />{columns.map((column, i) => <th scope="col" key={i}>{column}</th>)}</tr></thead>
    <tbody>
      {row("Website build", prices.map(({ plan }, i) => <>
        <strong>{plan?.price ?? "To discuss"}</strong>
        <small>{plan?.title ?? (plans[i].packageSelection ? "Discuss the scope" : "Package undecided")}</small>
      </>))}
      {row("Optional extras", prices.map(({ extras }) => extras.length ? extras.map(item =>
        <span key={item.value}>{item.title} · {item.price}</span>) : "None selected"))}
      {row("One-off costs", prices.map(({ oneOff, pending }) => <>{oneOff}{pending && <small>Plus work still to quote</small>}</>))}
      {row("Monthly aftercare", prices.map(({ monthly, aftercare }, i) =>
        aftercare ? <>{monthly}<small>{aftercare.title}</small></> : plans[i].maintenanceSelection ? "Discuss later" : "Undecided"))}
      {row("First year", prices.map(({ firstYear, exclusions }) => <>
        <strong>{firstYear}</strong>
        <small>{exclusions ? firstYear === "To discuss" ? "Awaiting a quote" : "Excludes " + exclusions : "Includes 12 months of aftercare"}</small>
      </>), "website-year-row")}
      {scope && row("What you get", scope)}
      {actions && row("Your choice", actions)}
    </tbody>
  </table>;
}

function Compare({ close }: { close: Close }) {
  const { form } = useEnquiry();
  const [pages, setPages] = useState(0);
  const [purpose, setPurpose] = useState("");
  const [pair, setPair] = useState<Pair<string> | null>(null);
  const { candidates, best, next } = comparePlans(form, pages, purpose);
  const tailored = candidates.find(entry => entry.item.value === "Custom Quote")!;
  const current = candidates.find(entry => entry.item.value === form.packageSelection);
  const first = best ?? (purpose ? tailored : current ?? candidates[0]);
  const second = best ? next ?? tailored : candidates.find(entry => entry !== first)!;
  const shown = pair ? pair.map(value => candidates.find(entry => entry.item.value === value)!) : [first, second];
  const hasPage = form.selectedAdditions.split("|").includes("Additional page");

  function apply(index: number) {
    const { estimate, choices, obstacle, item, includesPage } = shown[index];
    if (obstacle && item.pence !== null) return <span>{obstacle}</span>;
    return <>
      <button className="studio-button" type="button" onClick={() => close(choices)}>Use plan {index === 0 ? "A" : "B"}</button>
      {shown[index] === best && <small className="plan-match">Lowest listed price</small>}
      {hasPage !== includesPage && <small>{includesPage ? "Adds one extra page" : "Removes the extra page"}</small>}
      {estimate.pending && <small>James will confirm the outstanding price.</small>}
    </>;
  }
  function scope(index: number) {
    const candidate = shown[index];
    return <ul>{candidate.item.points.map(point => <li key={point}>{point}</li>)}</ul>;
  }

  function select(index: number) {
    const current = shown[index].item;
    const label = index === 0 ? "Plan A" : "Plan B";
    return <label>{label}
      <select className="field-input" value={current.value} aria-label={label}
        onChange={event => setPair(index === 0 ? [event.target.value, shown[1].item.value] : [shown[0].item.value, event.target.value])}>
        {packages.map(item => <option key={item.value} value={item.value} disabled={item === shown[1 - index].item}>{item.title}</option>)}
      </select>
    </label>;
  }

  return <>
    <p>Choose any two packages. Add a page count or main task for a recommendation.</p>
    <div className="plan-criteria">
      <label>Total pages
        <select className="field-input" value={pages} onChange={event => setPages(Number(event.target.value))}>
          <option value={0}>Unsure</option>
          {Array.from({ length: 12 }, (_, i) => <option key={i} value={i + 1}>{i === 11 ? "12+" : i + 1}</option>)}
        </select>
      </label>
      <label>Main task
        <select className="field-input" value={purpose} onChange={event => setPurpose(event.target.value)}>
          <option value="">No preference</option>
          {needs.map(item => <option key={item.value} value={item.value}>{item.label}</option>)}
        </select>
      </label>
    </div>
    <div role="status" aria-atomic="true" className="plan-advice">
      {best ? <>
        <h3>{best.item.title}{best.includesPage ? " + one page" : ""} · {pounds(best.base!)}</h3>
        <p>Lowest listed price for your needs before other extras and aftercare. {best.item.points[0]}{best.includesPage && ", plus one additional page"}.
          {" "}{best.item.points[1]}.
          {next && <> For {pounds(next.base! - best.base!)} more, {next.item.title} offers {next.item.points[1].toLowerCase()}.</>}
        </p>
        {best.estimate.pending && <p>Custom work needs a quote before you can compare final prices.</p>}
      </> : purpose ? <p>These requirements need a tailored quote. James can confirm the scope and price.</p> : null}
    </div>
    {pair && best && !shown.includes(best) &&
      <button type="button" className="studio-text-link" onClick={() => setPair(null)}>Show the lowest listed option</button>}
    {pair && purpose && !best && !shown.includes(tailored) &&
      <button type="button" className="studio-text-link" onClick={() => setPair(null)}>Show tailored quote</button>}
    <p className="plan-terms">Both plans use your current extras and aftercare.{!!pages && " We include the extra page only if needed."} Your brief stays the same until you choose a plan.</p>
    <PriceSheet columns={[select(0), select(1)]} plans={[shown[0].choices, shown[1].choices]}
      scope={[scope(0), scope(1)]}
      actions={[apply(0), apply(1)]} />
  </>;
}

function SaveAndResume({ close }: { close: Close }) {
  const { form } = useEnquiry();
  const [preview, setPreview] = useState<ReturnType<typeof readPlan>>();
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  const hasPlan = form.packageSelection || form.maintenanceSelection || form.selectedAdditions;
  const custom = preview?.choices.selectedAdditions.split("|").includes("Other");

  function download() {
    setError("");
    try {
      const url = URL.createObjectURL(new Blob([exportPlan(form)], { type: "text/plain;charset=utf-8" }));
      const link = document.createElement("a");
      link.href = url;
      link.download = "crystal-powers-website-plan.txt";
      link.click();
      window.setTimeout(() => URL.revokeObjectURL(url), 1000);
    } catch {
      setError("This plan could not be saved. Check your choices and try again.");
    }
  }

  async function inspect(file: File | undefined) {
    setPreview(undefined);
    setError("");
    if (!file) return;
    setBusy(true);
    try {
      if (!file.size || file.size > maxPlanBytes || !/\.txt$/i.test(file.name)) throw new Error("Unexpected file");
      setPreview(readPlan(await file.text()));
    } catch {
      setError("Choose an unedited Crystal Powers website plan (.txt, up to 8 KB). Your current choices are unchanged.");
    } finally {
      setBusy(false);
    }
  }

  return <>
    <p>Keep a readable copy of your choices and prices. The text file leaves out your contact details, notes, custom descriptions and attachments. We check it on this device when you resume.</p>
    <div className="plan-file-actions">
      {hasPlan && <button type="button" className="studio-button" onClick={download}>Download current plan</button>}
      <label>Resume plan from a text file
        <input type="file" accept=".txt,text/plain" disabled={busy} onChange={event => {
          const file = event.target.files?.[0];
          event.target.value = "";
          void inspect(file);
        }} />
      </label>
    </div>
    {error && <p role="alert" className="field-error">{error}</p>}
    <div role="status" aria-atomic="true">
      {busy ? "Checking the file…" : preview && <>
        <h3>Check your choices before you resume</h3>
        {preview.changes.length > 0 && <p><strong>Prices have changed.</strong> {preview.changes.join(" ")}</p>}
        <p>Both columns show current prices. Using the saved plan replaces the package, extras and aftercare only. Your details, notes and attachments stay in this tab.</p>
        {custom && <p>{form.otherAdditions.trim() ? "Review your existing custom description in Extras." : "Add your custom description again in Extras."}</p>}
      </>}
    </div>
    {preview && <>
      <PriceSheet columns={["Current brief", "Saved plan"]} plans={[form, preview.choices]} />
      <div className="enquiry-actions">
        <button className="studio-button" type="button" onClick={() => close(preview.choices)}>Use saved plan</button>
        <button className="studio-text-link" type="button" onClick={() => close()}>Keep current brief</button>
      </div>
    </>}
  </>;
}
