import { useEffect, useId, useRef, useState, type FormEvent, type ReactNode } from "react";
import { api, ApiError } from "../portfolio/projectApi";
import "../../styles/pages/sales.css";

const services: Record<string, string> = { website: "Websites", app: "Customer apps", system: "Business systems", general: "General enquiries", unknown: "Unknown service" };
const sources: Record<string, string> = { contact: "Contact form", services: "Services form", unknown: "Unknown source" };
const outcomes: Record<string, string> = {
  UNREVIEWED: "Awaiting review", OPEN: "Open", QUALIFIED: "Qualified", WON: "Won", LOST: "Lost",
  TEST: "Exclude test", DUPLICATE: "Exclude duplicate", NON_SALES: "Exclude non-sales request",
};
const reasons = { BUDGET: "Budget", TIMING: "Timing", OTHER_PROVIDER: "Chose another provider", NO_REPLY: "No reply", NO_LONGER_NEEDED: "No longer needed", OTHER: "Other" };
const dated = (outcome: string) => outcome === "OPEN" || outcome === "QUALIFIED";
const date = (day: string) => new Date(day + "T12:00:00Z").toLocaleDateString("en-GB", { day: "numeric", month: "short", year: "numeric", timeZone: "Europe/London" });
const currency = new Intl.NumberFormat("en-GB", { style: "currency", currency: "GBP" });
const cash = (pence: number) => currency.format(pence / 100);
const updated = "crystal-sales-review-saved";
const unavailable = "crystal-sales-review-unavailable";
type Disabled = { disabled: boolean };
type Review = { version: number; outcome: string; followUpOn: string | null; lossReason: string | null };
type Agenda = { today: string; more: boolean; tasks: (Omit<Review, "version" | "lossReason"> & { requestId: string; service: string; receivedOn: string })[] };
type Segment = {
  service: string; source: string; unreviewed: number; enquiries: number; qualified: number; won: number;
  lost: number; quoted: number; quotedPence: number; monthlyPence: number; invoicedPence: number;
  paid: number; paidPence: number; refundedPence: number; needsReconciliation: number;
};

function Panel({ title, hint, disabled, open, toggle, children, requestId }: Disabled & {
  title: string; hint: string; open: boolean; toggle: () => void; children: ReactNode; requestId?: string;
}) {
  const id = useId();
  const trigger = useRef<HTMLButtonElement>(null);
  // Move from the agenda to the matching detail only if focus is still on that action after loading.
  useEffect(() => {
    if (requestId && !disabled && document.activeElement instanceof HTMLButtonElement
        && document.activeElement.dataset.salesTarget === requestId) trigger.current?.focus();
  }, [requestId, disabled]);
  return <div className="sales-panel">
    <button type="button" ref={trigger} id={requestId && "sales-review-" + requestId} disabled={disabled} className="sales-toggle" aria-expanded={open} aria-controls={id} onClick={toggle}>
      <strong>{title}</strong><span>{hint}</span><span aria-hidden="true">{open ? "−" : "+"}</span>
    </button>
    <div className="sales-body" hidden={!open} id={id}>{open && children}</div>
  </div>;
}

// Read only when expanded. On refresh replace old results, including after a session or role change.
function useRead<T>(url: string, open: boolean, onError?: (failure: unknown) => void) {
  const failure = useRef(onError);
  failure.current = onError;
  const [result, setResult] = useState<{ key: string; value?: T; error?: string }>();
  const [revision, setRevision] = useState(0);
  const key = url + ":" + revision;
  useEffect(() => {
    if (!open) { setResult(undefined); return; }
    const abort = new AbortController();
    api<T>(url, { signal: abort.signal }).then(value => {
      if (!abort.signal.aborted) setResult({ key, value });
    }).catch(error => {
      if (abort.signal.aborted) return;
      setResult({ key, error: error.message });
      if (error instanceof ApiError && [401, 403, 404].includes(error.status)) failure.current?.(error);
    });
    return () => abort.abort();
  }, [url, key, open]);
  return { result: result?.key === key ? result : undefined, refresh: () => setRevision(v => v + 1) };
}

export function SalesDue({ disabled, onOpen, onError }: Disabled & { onOpen: (id: string) => void; onError?: (error: unknown) => void }) {
  const [open, setOpen] = useState(false);
  const [unreviewed, setUnreviewed] = useState(false);
  const [page, setPage] = useState(0);
  const { result, refresh } = useRead<Agenda>(`/api/team/sales/due?unreviewed=${unreviewed}&page=${page}`, open, onError);
  const agenda = result?.value;
  useEffect(() => {
    const reload = () => { setPage(0); refresh(); };
    const hide = () => { setOpen(false); setPage(0); };
    window.addEventListener(updated, reload);
    window.addEventListener(unavailable, hide);
    return () => {
      window.removeEventListener(updated, reload);
      window.removeEventListener(unavailable, hide);
    };
  }, []);
  return <Panel title="Sales follow-ups" hint="Due dates and enquiries to review" open={open} disabled={disabled} toggle={() => setOpen(!open)}>
    <div className="sales-actions">
      <button type="button" className="admin-secondary" disabled={disabled} aria-pressed={!unreviewed} onClick={() => { setPage(0); setUnreviewed(false); }}>By due date</button>
      <button type="button" className="admin-secondary" disabled={disabled} aria-pressed={unreviewed} onClick={() => { setPage(0); setUnreviewed(true); }}>Awaiting review</button>
      <button type="button" className="admin-text-button" disabled={disabled || !result} onClick={() => { setPage(0); refresh(); }}>Refresh list</button>
    </div>
    {!result && <p role="status">Loading enquiries…</p>}
    {result?.error && <p role="alert">{result.error}</p>}
    {agenda && <>
      <p role="status">{unreviewed ? "Oldest enquiries first. Review each one before it counts towards sales." : "Earliest dates first, in UK time. These reminders stay in the inbox."}</p>
      {agenda.tasks.length === 0 && <p>{page ? "There are no more enquiries here." : unreviewed ? "No enquiries are waiting for review." : "No follow-ups scheduled."}</p>}
      <ul className="sales-tasks">{agenda.tasks.map(task => {
        const due = task.followUpOn;
        const overdue = due && due < agenda.today;
        return <li key={task.requestId}>
          <button type="button" data-sales-target={task.requestId} disabled={disabled} onClick={event => {
            event.currentTarget.focus({ preventScroll: true });
            onOpen(task.requestId);
            document.getElementById("sales-review-" + task.requestId)?.focus();
          }}>
            <span><strong>{services[task.service] ?? services.unknown}</strong> · {task.requestId.slice(0, 8)}</span>
            <span>{outcomes[task.outcome]}</span>
            <span className={overdue ? "sales-overdue" : undefined}>{due ? overdue ? "Overdue · " : due === agenda.today ? "Today · " : "Due " : "Received "}
              <time dateTime={due ?? task.receivedOn}>{date(due ?? task.receivedOn)}</time></span>
            <strong>Open enquiry <span aria-hidden="true">→</span></strong>
          </button>
        </li>;
      })}</ul>
    </>}
    {(page > 0 || agenda?.more) && <nav aria-label="Sales follow-up pages" className="sales-actions">
      <button type="button" className="admin-secondary" disabled={disabled || page === 0} onClick={() => setPage(page - 1)}>Previous</button>
      <span>Page {page + 1}</span>
      <button type="button" className="admin-secondary" disabled={disabled || !agenda?.more} onClick={() => setPage(page + 1)}>Next</button>
    </nav>}
  </Panel>;
}

type FollowUpProps = Disabled & {
  requestId: string; onBusy: (value: boolean) => void; onDirty: (value: boolean) => void; onError: (error: unknown) => void;
};
export function SalesFollowUp({ requestId, disabled, onBusy, onDirty, onError }: FollowUpProps) {
  const [open, setOpen] = useState(false);
  const [saved, setSaved] = useState<Review>();
  const [edit, setEdit] = useState<Review>();
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");
  const [conflict, setConflict] = useState(false);
  const [busy, setBusy] = useState(false);
  const pending = useRef<AbortController | null>(null);
  const url = "/api/team/sales/requests/" + requestId;
  const dirty = !!edit && !!saved && (saved.outcome !== edit.outcome
    || (dated(edit.outcome) && saved.followUpOn !== edit.followUpOn)
    || (edit.outcome === "LOST" && saved.lossReason !== edit.lossReason));
  const locked = disabled || busy;
  useEffect(() => { onDirty(dirty); }, [dirty, onDirty]);
  useEffect(() => () => { pending.current?.abort(); onBusy(false); onDirty(false); }, [onBusy, onDirty]);

  async function sync(save: boolean) {
    if (pending.current || locked || (save && (!edit || !dirty || conflict))) return;
    const abort = new AbortController();
    pending.current = abort;
    setBusy(true); onBusy(true); setError(""); setNotice("");
    try {
      const result = await api<Review>(url, {
        signal: abort.signal,
        ...(save && edit ? { method: "PUT", body: JSON.stringify({
          expectedVersion: edit.version, outcome: edit.outcome,
          followUpOn: dated(edit.outcome) ? edit.followUpOn : null,
          lossReason: edit.outcome === "LOST" ? edit.lossReason : null,
        }) } : {}),
      });
      if (abort.signal.aborted) return;
      setSaved(result); setEdit(result); setConflict(false);
      if (save) {
        setNotice("Sales review saved. No message was sent.");
        window.dispatchEvent(new Event(updated));
      }
    } catch (failure) {
      if (abort.signal.aborted) return;
      if (failure instanceof ApiError && [401, 403, 404].includes(failure.status)) {
        setSaved(undefined); setEdit(undefined);
        window.dispatchEvent(new Event(unavailable));
        onError(failure); return;
      }
      if (failure instanceof ApiError && failure.status === 409) setConflict(true);
      setError((failure as Error).message);
    } finally {
      if (!abort.signal.aborted) { pending.current = null; setBusy(false); onBusy(false); }
    }
  }

  function submit(event: FormEvent) { event.preventDefault(); void sync(true); }
  function change(next: Review) { setNotice(""); if (!conflict) setError(""); setEdit(next); }
  const hint = dirty ? "Unsaved changes" : saved ? outcomes[saved.outcome] + (saved.followUpOn ? " · " + date(saved.followUpOn) : "") : "Internal only";
  return <Panel title="Sales review" requestId={requestId} hint={hint} disabled={locked} open={open} toggle={() => {
    if (!open && !dirty) { setSaved(undefined); setEdit(undefined); void sync(false); }
    setOpen(!open);
  }}>
    <p>Record the outcome for the team. This leaves the client’s progress unchanged and sends no message.</p>
    {saved?.outcome === "UNREVIEWED" && <p>Choose a sales outcome to include this enquiry, its quotes and payments in the owner report.</p>}
    {busy && <p role="status">{edit && dirty ? "Updating review…" : "Loading review…"}</p>}
    {error && <p role="alert">{error}</p>}
    {notice && <p role="status">{notice}</p>}
    {edit && <form onSubmit={submit}>
      <div className="sales-fields">
        <label>Sales outcome
          <select required disabled={locked || conflict} value={edit.outcome === "UNREVIEWED" ? "" : edit.outcome}
            onChange={event => change({ ...edit, outcome: event.target.value })}>
            <option value="" disabled>Choose an outcome</option>
            {Object.entries(outcomes).filter(([key]) => key !== "UNREVIEWED").map(([key, label]) => <option key={key} value={key}>{label}</option>)}
          </select>
        </label>
        {dated(edit.outcome) && <label>Follow-up date (optional)
          <input type="date" disabled={locked || conflict} min="2000-01-01" max="9999-12-31" value={edit.followUpOn ?? ""}
            onChange={event => change({ ...edit, followUpOn: event.target.value || null })} />
        </label>}
        {edit.outcome === "LOST" && <label>Reason for losing the enquiry
          <select required disabled={locked || conflict} value={edit.lossReason ?? ""} onChange={event => change({ ...edit, lossReason: event.target.value })}>
            <option disabled value="">Choose a reason</option>
            {Object.entries(reasons).map(([key, label]) => <option key={key} value={key}>{label}</option>)}
          </select>
        </label>}
      </div>
      {edit.followUpOn && !dated(edit.outcome) && <p>Saving this outcome clears the follow-up date.</p>}
      {["TEST", "DUPLICATE", "NON_SALES"].includes(edit.outcome) && <p>This enquiry and any linked amounts will be left out of the sales report.</p>}
      <div className="sales-actions">
        <button type="submit" className="admin-primary" disabled={locked || conflict || !dirty}>Save sales review</button>
        {dirty && !conflict && <button type="button" className="admin-text-button" disabled={locked} onClick={() => { setEdit(saved); setError(""); }}>Discard review edits</button>}
        {edit.followUpOn && dated(edit.outcome) && <button type="button" className="admin-text-button" disabled={locked || conflict} onClick={() => change({ ...edit, followUpOn: null })}>Clear date</button>}
      </div>
    </form>}
    {(conflict || (!edit && !busy)) && <button type="button" className="admin-secondary" disabled={locked} onClick={() => void sync(false)}>
      {dirty ? "Discard edits and reload review" : "Reload review"}
    </button>}
  </Panel>;
}

export function SalesReport({ disabled }: Disabled) {
  const [open, setOpen] = useState(false);
  const [service, setService] = useState("");
  const [source, setSource] = useState("");
  const { result, refresh } = useRead<Segment[]>("/api/admin/sales/report", open);
  const rows = (result?.value ?? []).filter(row => (!service || row.service === service) && (!source || row.source === source));
  const total = (key: Exclude<keyof Segment, "service" | "source">) => rows.reduce((sum, row) => sum + row[key], 0);
  const enquiries = total("enquiries");
  const paid = total("paid");
  const unclear = total("needsReconciliation");
  return <Panel title="Enquiries and payments" hint="Owner report · all time" open={open} disabled={disabled} toggle={() => setOpen(!open)}>
    <div className="sales-fields">
      <label>Service<select disabled={disabled} value={service} onChange={event => setService(event.target.value)}>
        <option value="">All services</option>
        {Object.entries(services).map(([key, label]) => <option key={key} value={key}>{label}</option>)}
      </select></label>
      <label>Source<select disabled={disabled} value={source} onChange={event => setSource(event.target.value)}>
        <option value="">All sources</option>
        {Object.entries(sources).map(([key, label]) => <option key={key} value={key}>{label}</option>)}
      </select></label>
      <button type="button" className="admin-secondary" disabled={disabled || !result} onClick={refresh}>Refresh report</button>
    </div>
    {!result && <p role="status">Loading sales figures…</p>}
    {result?.error && <p role="alert">{result.error}</p>}
    {result?.value && <>
      <p role="status">{enquiries ? `${paid} of ${enquiries} reviewed ${enquiries === 1 ? "enquiry" : "enquiries"} led to a retained payment (${(100 * paid / enquiries).toLocaleString("en-GB", { maximumFractionDigits: 1 })}%).` : "No reviewed sales enquiries in this selection."} {total("unreviewed")} awaiting review in the support inbox.</p>
      {unclear > 0 && <p className="sales-overdue">{unclear} {unclear === 1 ? "enquiry needs" : "enquiries need"} a billing check. Totals exclude payments with disputed, incomplete or shared records.</p>}
      {enquiries > 0 && <>
        <dl className="sales-ledger">
          <div><dt>Open</dt><dd>{enquiries - total("qualified") - total("won") - total("lost")}</dd></div>
          <div><dt>Qualified</dt><dd>{total("qualified")}</dd></div>
          <div><dt>Won</dt><dd>{total("won")}</dd></div>
          <div><dt>Lost</dt><dd>{total("lost")}</dd></div>
        </dl>
        <dl className="sales-ledger">
          <div><dt>One-off quotes</dt><dd>{cash(total("quotedPence"))}</dd></div>
          <div><dt>Quoted monthly</dt><dd>{cash(total("monthlyPence"))}</dd></div>
          <div><dt>Invoiced</dt><dd>{cash(total("invoicedPence"))}</dd></div>
          <div><dt>Paid</dt><dd>{cash(total("paidPence"))}</dd></div>
          <div><dt>Refunded</dt><dd>{cash(total("refundedPence"))}</dd></div>
          <div><dt>After refunds</dt><dd>{cash(total("paidPence") - total("refundedPence"))}</dd></div>
        </dl>
        <p>Published quotes cover {total("quoted")} of {enquiries} {enquiries === 1 ? "enquiry" : "enquiries"}. Figures use the latest published version unless withdrawn.</p>
      </>}
      <p>Only sales enquiries reviewed in Client requests count towards these totals, including quotes and payments. Support, tests, duplicates and other non-sales requests are excluded. Source is the form used to enquire.</p>
      <p>Invoiced covers issued one-off bills and recorded monthly invoices. Paid covers confirmed live receipts before refunds. A fully refunded enquiry no longer counts as a conversion.</p>
    </>}
  </Panel>;
}
