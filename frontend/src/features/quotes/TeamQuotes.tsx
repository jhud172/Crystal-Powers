import { useRef, useState, type FormEvent } from "react";
import { expired, pounds, QuotePanel, Totals, useQuotes, type CommonProps, type Page, type Quote } from "./QuotePanel";

type TeamProps = CommonProps & {
  actorScope: string;
  subject: string;
  initialScope?: string;
  onInvoiceDrafted?: () => void;
};
type TeamPage = Page & { actorScope: string; recipient: { id: string; name: string; email: string } | null };
type Line = { key: string; label: string; amount: string; cadence: "ONCE" | "MONTHLY" };
type Editor = { scope: string; exclusions: string; milestones: string; expiresOn: string; lines: Line[] };
type QuoteInput = Omit<Editor, "lines"> & { lines: Quote["terms"]["lines"] };
const newLine = (): Line => ({ key: crypto.randomUUID(), label: "", amount: "", cadence: "ONCE" });

function edit(quote: Quote | undefined, startingScope: string, today: string): Editor {
  const terms = quote?.terms;
  return {
    scope: terms?.scope ?? startingScope,
    exclusions: terms?.exclusions ?? "",
    milestones: terms?.milestones ?? "",
    expiresOn: terms && terms.expiresOn >= today ? terms.expiresOn : "",
    lines: terms?.lines.map(item => ({
      key: crypto.randomUUID(), label: item.label, cadence: item.cadence, amount: (item.amountPence / 100).toFixed(2),
    })) ?? [newLine()],
  };
}

function pence(amount: string) {
  if (!/^\d{1,6}(?:\.\d{1,2})?$/.test(amount)) return 0;
  const [whole, fraction = ""] = amount.split(".");
  return Number(whole) * 100 + Number(fraction.padEnd(2, "0"));
}

function QuoteForm({ initial, subject, today, disabled, onCancel, onSave }: {
  initial: Editor;
  subject: string;
  today: string;
  disabled: boolean;
  onCancel: () => void;
  onSave: (input: QuoteInput) => void;
}) {
  const [form, setForm] = useState(initial);
  const rows = useRef<HTMLFieldSetElement>(null);
  const items = form.lines.map(line => ({ label: line.label, cadence: line.cadence, amountPence: pence(line.amount) }));
  const total = (kind: Line["cadence"]) => items.reduce((sum, line) => sum + (line.cadence === kind ? line.amountPence : 0), 0);
  const once = total("ONCE"), monthly = total("MONTHLY");
  const invalidAmount = items.some(item => !item.amountPence);
  const overLimit = once > 99999999 || monthly > 99999999;
  function update(key: string, field: Partial<Line>) {
    setForm({ ...form, lines: form.lines.map(line => line.key === key ? { ...line, ...field } : line) });
  }
  function resize(lines: Line[], index: number) {
    setForm({ ...form, lines });
    requestAnimationFrame(() => rows.current?.querySelectorAll<HTMLInputElement>(".quote-line > label:first-child input")
      [Math.min(index, lines.length - 1)]?.focus());
  }
  function submit(event: FormEvent) {
    event.preventDefault();
    if (disabled || invalidAmount || overLimit) return;
    onSave({ ...form, lines: items });
  }
  return <form className="admin-form quote-form" onSubmit={submit}>
    <p>Draft for <strong>{subject}</strong>. Check the scope against the enquiry. Only the team can see this draft.</p>
    <label>Included work<textarea autoFocus required maxLength={4000} disabled={disabled} value={form.scope} onChange={e => setForm({ ...form, scope: e.target.value })} /></label>
    <label>Exclusions<textarea required maxLength={2000} disabled={disabled} value={form.exclusions} onChange={e => setForm({ ...form, exclusions: e.target.value })} /></label>
    <label>Milestones<textarea required maxLength={2000} disabled={disabled} value={form.milestones} onChange={e => setForm({ ...form, milestones: e.target.value })} /></label>
    <label>Valid through (UK time)<input type="date" required min={today} max="9999-12-31" disabled={disabled} value={form.expiresOn} onChange={e => setForm({ ...form, expiresOn: e.target.value })} /></label>
    <fieldset ref={rows} disabled={disabled}>
      <legend>Itemised costs</legend>
      {form.lines.map((line, index) => <div className="quote-line" key={line.key}>
        <label>Item {index + 1}<input required maxLength={100} value={line.label} onChange={e => update(line.key, { label: e.target.value })} /></label>
        <label>Frequency<select value={line.cadence} onChange={e => update(line.key, { cadence: e.target.value === "MONTHLY" ? "MONTHLY" : "ONCE" })}>
          <option value="ONCE">One-off</option><option value="MONTHLY">Monthly</option>
        </select></label>
        <label>Amount (£)<input inputMode="decimal" maxLength={9} required pattern="[0-9]{1,6}([.][0-9]{1,2})?" value={line.amount} onChange={e => update(line.key, { amount: e.target.value })} /></label>
        {form.lines.length > 1 && <button type="button" className="admin-secondary" aria-label={"Remove item " + (index + 1)} onClick={() => resize(form.lines.filter(row => row.key !== line.key), index)}>Remove</button>}
      </div>)}
      {form.lines.length < 20 && <button type="button" className="admin-secondary" onClick={() => resize([...form.lines, newLine()], form.lines.length)}>Add item</button>}
    </fieldset>
    {invalidAmount ? <p>Enter every amount in pounds and pence, from £0.01 to £999,999.99.</p> : <Totals once={once} monthly={monthly} />}
    {overLimit && <p role="alert">Keep each total at or below £999,999.99.</p>}
    <div className="quote-actions">
      <button type="submit" className="admin-primary" disabled={disabled || invalidAmount || overLimit}>Save private draft</button>
      <button type="button" className="admin-secondary" disabled={disabled} onClick={onCancel}>Discard edits</button>
    </div>
  </form>;
}

export function TeamQuotes(props: TeamProps) {
  return <TeamPanel key={props.actorScope + props.requestId} {...props} />;
}

function TeamPanel(props: TeamProps) {
  const [editor, setEditor] = useState<Editor | null>(null);
  const key = useRef<{ signature: string; id: string } | null>(null);
  const state = useQuotes<TeamPage>(props, "/api/team/support/requests/" + encodeURIComponent(props.requestId) + "/quotes",
    data => data.actorScope === props.actorScope, !!editor);
  const { page, disabled, run } = state;
  const current = page?.quotes[0];
  const recipient = page?.recipient;
  const owner = props.actorScope.startsWith("OWNER:");
  const outOfDate = current && page && expired(current, page.today);
  const editing = !!editor && !!page;
  const published = current?.state === "PUBLISHED" && !outOfDate;
  const accepted = current?.state === "ACCEPTED";
  const invoice = current && (current.terms.oneOffPence ? pounds(current.terms.oneOffPence) + " once" : pounds(current.terms.monthlyPence) + " monthly");
  async function save(terms: QuoteInput) {
    const signature = JSON.stringify(terms);
    if (key.current?.signature !== signature) key.current = { signature, id: crypto.randomUUID() };
    if (await run("", { ...terms, actorScope: props.actorScope, submissionKey: key.current.id,
      expectedRevision: current?.revision ?? 0, expectedState: current?.state ?? "NONE" }, "Private draft saved. Review it before sharing.")) {
      key.current = null;
      setEditor(null);
    }
  }
  async function review(action: "publish" | "withdraw" | "invoice", question: string, success: string) {
    if (!current || disabled || !window.confirm(question)) return;
    if (await run("/" + current.id + "/" + action, {
      actorScope: props.actorScope, clientId: recipient?.id ?? null, revision: current.revision, confirmed: true,
    }, success) && action === "invoice") props.onInvoiceDrafted?.();
  }
  const discard = () => { setEditor(null); key.current = null; };
  return <QuotePanel state={state} editing={editing} discard={discard}>
    {editing ? <QuoteForm initial={editor} subject={props.subject} today={page.today} disabled={disabled}
      onCancel={() => { if (window.confirm("Discard your unsaved quote edits?")) discard(); }}
      onSave={save} /> : <>
      {!current && <p>Start with the enquiry and add the scope, milestones and costs for James to review.</p>}
      {current && !owner && <p>James reviews and shares quotes with clients.</p>}
      {current?.state === "DRAFT" && !outOfDate && owner && (recipient
        ? <p>Review this version for <strong>{recipient.name}</strong> ({recipient.email}). Sharing makes it available in their private project. No email is sent.</p>
        : <p>Link an active client account before sharing this quote. Reload quotes after activation.</p>)}
      {published && owner && <p>Withdraw this version before preparing a replacement. The client can respond until then.</p>}
      {accepted && current.billingDraftId && <p>Linked to a billing draft. Check its current status in billing.</p>}
      {accepted && !current.billingDraftId && owner && <p>Prepare a draft for {invoice}. {current.terms.oneOffPence > 0 && current.terms.monthlyPence > 0 && "Monthly work stays separate. "}Review it in billing before issuing anything.</p>}
      <div className="quote-actions">
        {!published && !accepted && <button className="admin-secondary" type="button" disabled={disabled}
          onClick={() => setEditor(edit(current, props.initialScope || "", page!.today))}>{current ? "Prepare new version" : "Create quote"}</button>}
        {owner && current?.state === "DRAFT" && recipient && !outOfDate && <button className="admin-primary" type="button" disabled={disabled}
          onClick={() => void review("publish", "Share version " + current.revision + " with " + recipient.email + " in their private project?", "Shared with the linked client. No email was sent.")}>Share reviewed quote</button>}
        {owner && current && published && <button className="admin-secondary" type="button" disabled={disabled}
          onClick={() => void review("withdraw", "Withdraw version " + current.revision + "? The client will no longer be able to accept it.", "Quote withdrawn.")}>Withdraw quote</button>}
        {owner && current && accepted && !current.billingDraftId && <button className="admin-primary" type="button" disabled={disabled || !recipient}
          onClick={() => void review("invoice", "Create one invoice draft for " + invoice + " from version " + current.revision + "? No payment will be requested.", "Draft prepared in billing. No payment was requested.")}>Prepare invoice draft</button>}
      </div>
    </>}
  </QuotePanel>;
}
