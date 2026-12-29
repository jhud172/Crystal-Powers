import { useEffect, useImperativeHandle, useRef, useState, type ReactNode, type Ref } from "react";
import { api, ApiError } from "../portfolio/projectApi";
import { pounds, quoteDate, QuoteChanges } from "./QuoteChanges";
import "./quotes.css";
export { pounds };

export type CommonProps = {
  requestId: string;
  disabled: boolean;
  onBusy: (value: boolean) => void;
  onDirty: (value: boolean) => void;
  onExpired: () => void;
  onChecked?: (page: Page | null) => void;
};
export type Quote = {
  id: string;
  revision: number;
  state: "DRAFT" | "PUBLISHED" | "CHANGES_REQUESTED" | "ACCEPTED" | "WITHDRAWN" | "SUPERSEDED";
  terms: {
    scope: string;
    exclusions: string;
    milestones: string;
    expiresOn: string;
    lines: { label: string; cadence: "ONCE" | "MONTHLY"; amountPence: number }[];
    oneOffPence: number;
    monthlyPence: number;
  };
  publishedAt: string | null;
  decidedAt: string | null;
  feedback: string;
  billingDraftId: string | null;
};
export type Page = { requestId: string; today: string; quotes: Quote[] };

const status = {
  DRAFT: "Private draft",
  PUBLISHED: "Ready for review",
  ACCEPTED: "Accepted",
  CHANGES_REQUESTED: "Changes requested",
  WITHDRAWN: "Withdrawn",
  SUPERSEDED: "Earlier draft",
};

export function expired(quote: Quote, today: string) {
  return (quote.state === "PUBLISHED" || quote.state === "DRAFT") && quote.terms.expiresOn < today;
}

function describe(quote: Quote, today: string) {
  return "Version " + quote.revision + " · " + (expired(quote, today) ? "Expired" : status[quote.state]);
}

export function Totals({ once, monthly }: { once: number; monthly: number }) {
  return <dl className="quote-totals">
    <div><dt>One-off</dt><dd>{pounds(once)}</dd></div>
    <div><dt>Per month</dt><dd>{pounds(monthly)}</dd></div>
  </dl>;
}

function Offer({ quote, previous }: { quote: Quote; previous?: Quote }) {
  const { terms } = quote;
  return <div className="quote-offer">
    <Totals once={terms.oneOffPence} monthly={terms.monthlyPence} />
    <div className="quote-dates">
      {quote.publishedAt && <span>Shared {quoteDate(quote.publishedAt)}</span>}
      <span>Valid through {quoteDate(terms.expiresOn)} UK time</span>
      {quote.decidedAt && <span>{status[quote.state]} on {quoteDate(quote.decidedAt)}</span>}
    </div>
    {previous && <QuoteChanges key={quote.id} current={quote} previous={previous} />}
    <dl className="quote-scope">
      <div><dt>Included</dt><dd>{terms.scope}</dd></div>
      <div><dt>Excluded</dt><dd>{terms.exclusions}</dd></div>
      <div><dt>Milestones</dt><dd>{terms.milestones}</dd></div>
    </dl>
    <ul aria-label="Itemised costs" className="quote-items">{terms.lines.map((item, i) =>
      <li key={i}><span>{item.label}</span><strong>{pounds(item.amountPence)} {item.cadence === "ONCE" ? "once" : "per month"}</strong></li>)}
    </ul>
    {quote.feedback && <div className="quote-feedback"><strong>Requested changes</strong><p>{quote.feedback}</p></div>}
  </div>;
}

export function useQuotes<T extends Page>(props: CommonProps, path: string, authorised: (page: T) => boolean, dirty: boolean) {
  const [page, setPage] = useState<T | null>(null);
  const [busy, setBusy] = useState(false);
  const [notice, setNotice] = useState("");
  const [error, setError] = useState<ApiError | null>(null);
  const pending = useRef<AbortController | null>(null);
  const message = useRef<HTMLDivElement>(null);
  const callbacks = useRef(props);
  callbacks.current = props;
  useEffect(() => {
    callbacks.current.onDirty(dirty);
  }, [dirty]);
  useEffect(() => () => {
    pending.current?.abort();
    callbacks.current.onBusy(false);
    callbacks.current.onDirty(false);
  }, []);

  async function run(suffix = "", body?: object, success = "") {
    if (pending.current || props.disabled) return false;
    const attempt = new AbortController();
    pending.current = attempt;
    setBusy(true);
    props.onBusy(true);
    setError(null);
    setNotice("");
    try {
      const result = await api<T>(path + suffix, {
        signal: attempt.signal,
        ...(body ? { method: "POST", body: JSON.stringify(body) } : {}),
      });
      if (attempt.signal.aborted) return false;
      if (!result || !Array.isArray(result.quotes) || result.requestId !== props.requestId || !authorised(result))
        throw new ApiError(401, "Please confirm your account before opening this quote.");
      setPage(result);
      callbacks.current.onChecked?.(result);
      setNotice(success);
      if (success) requestAnimationFrame(() => message.current?.focus());
      return true;
    } catch (problem) {
      if (attempt.signal.aborted) return false;
      const failure = problem instanceof ApiError ? problem : new ApiError(0, "The quote could not be confirmed. Try again.");
      if ([401, 403, 404].includes(failure.status)) setPage(null);
      callbacks.current.onChecked?.(null);
      setError(failure);
      requestAnimationFrame(() => message.current?.focus());
      return false;
    } finally {
      if (!attempt.signal.aborted) {
        pending.current = null;
        setBusy(false);
        props.onBusy(false);
      }
    }
  }
  return { page, busy, dirty, disabled: busy || props.disabled, run, error, notice, message, onExpired: props.onExpired };
}

export function QuotePanel({ state, children, editing = false, discard, reviewRef }: {
  state: ReturnType<typeof useQuotes<Page>>;
  children: ReactNode;
  editing?: boolean;
  discard: () => void;
  reviewRef?: Ref<() => void>;
}) {
  const { page, busy, dirty, disabled, run, error, notice, message, onExpired } = state;
  const current = page?.quotes[0];
  const panel = useRef<HTMLDetailsElement>(null);
  useImperativeHandle(reviewRef, () => () => {
    const details = panel.current;
    if (!details || disabled) return;
    if (!details.open) details.open = true;
    else if (!dirty && !editing) void run();
    const summary = details.querySelector("summary");
    summary?.focus({ preventScroll: true });
    summary?.scrollIntoView({ block: "start", behavior: "instant" });
  });
  return <details className="project-quotes" ref={panel} onToggle={event => {
    if (event.currentTarget.open && !dirty && !editing && !disabled) void run();
  }}>
    <summary>Project quotes{page && current && <span>{describe(current, page.today)}</span>}</summary>
    <div className="quote-panel">
      <div ref={message} tabIndex={-1} className="quote-message">
        {busy && <p role="status">Checking quotes…</p>}
        {error && <p role="alert" className="admin-error">{error.message}</p>}
        {notice && <p role="status" className="admin-notice">{notice}</p>}
      </div>
      {error?.status === 401
        ? <button type="button" className="admin-secondary" onClick={onExpired}>Return to sign-in</button>
        : dirty && error && [403, 404, 409].includes(error.status)
          ? <button type="button" className="admin-secondary quote-refresh" disabled={disabled} onClick={() => {
            if (window.confirm("Discard unsaved quote edits and reload the latest version?")) { discard(); void run(); }
          }}>Discard edits and reload</button>
          : !editing && !dirty && <button type="button" className="admin-secondary quote-refresh" disabled={disabled} onClick={() => void run()}>Reload quotes</button>}
      {page && current && !editing && <Offer quote={current} previous={page.quotes.slice(1).find(item => !!item.publishedAt)} />}
      {page && children}
      {page && page.quotes.length > 1 && !editing && <div className="quote-history">
        <strong>Earlier versions</strong>
        {page.quotes.slice(1).map(quote => <details key={quote.id}>
          <summary>{describe(quote, page.today)}</summary>
          <Offer quote={quote} />
        </details>)}
        {page.quotes.length === 20 && <p>Showing the 20 most recent versions.</p>}
      </div>}
    </div>
  </details>;
}
