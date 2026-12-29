import { useState, type Ref } from "react";
import type { SharedQuote } from "../delivery/clientReviews";
import { expired, pounds, QuotePanel, useQuotes, type CommonProps, type Page } from "./QuotePanel";

type ClientProps = CommonProps & { clientId: string; workspaceId: string; reviewRef: Ref<() => void>; snapshot?: SharedQuote | null; today?: string };
type ClientPage = Page & { clientId: string; workspaceId: string };

export function ClientQuotes(props: ClientProps) {
  return <ClientPanel key={props.clientId + props.workspaceId + props.requestId} {...props} />;
}

function ClientPanel(props: ClientProps) {
  const [feedback, setFeedback] = useState<string | null>(null);
  const state = useQuotes<ClientPage>(props, "/api/client/projects/" + encodeURIComponent(props.requestId) + "/quotes",
    data => data.clientId === props.clientId && data.workspaceId === props.workspaceId, feedback !== null);
  const { page, disabled, run } = state;
  const quote = page?.quotes[0];
  const stale = !!page && props.snapshot !== undefined &&
    (props.snapshot?.revision !== quote?.revision || props.snapshot?.state !== quote?.state ||
      (quote?.state === "PUBLISHED" && !!props.today && props.today > quote.terms.expiresOn && !expired(quote, page.today)));

  async function decide(decision: "ACCEPTED" | "CHANGES_REQUESTED") {
    if (!quote || disabled || stale) return;
    const { oneOffPence, monthlyPence } = quote.terms;
    const price = [oneOffPence && pounds(oneOffPence) + " once", monthlyPence && pounds(monthlyPence) + " per month"].filter(Boolean).join(" and ");
    const accept = decision === "ACCEPTED";
    if (accept && !window.confirm("Accept version " + quote.revision + " for " + price + "? This confirms the scope and costs. No payment will be taken.")) return;
    if (await run("/" + quote.id + "/decision", {
      clientId: props.clientId, workspaceId: props.workspaceId, revision: quote.revision,
      decision, feedback: feedback?.trim() || "",
    }, accept ? "Quote accepted. No payment was taken." : "Your change request is with James.")) setFeedback(null);
  }

  return <QuotePanel state={state} reviewRef={props.reviewRef} discard={() => setFeedback(null)}>
    {stale && <p role="status">{feedback !== null ? "The quote changed. Copy any feedback you want to keep, cancel the request and reload the quote." : "This quote has changed. Reload quotes to review the current version."}</p>}
    {!quote && !stale && <p>When James shares a quote, you’ll find the scope, costs and milestones here.</p>}
    {quote && page && expired(quote, page.today) && <p>This quote has expired. Ask James for an updated version in the conversation.</p>}
    {quote?.state === "CHANGES_REQUESTED" && <p>James will review your changes before you can accept a new version.</p>}
    {quote?.state === "WITHDRAWN" && <p>This version can no longer be accepted.</p>}
    {quote?.state === "ACCEPTED" && <p>You’ve agreed to this version. Payments are handled separately in billing.</p>}
    {quote && page && quote.state === "PUBLISHED" && !expired(quote, page.today) && (feedback === null ? !stale && <>
      <p>Accepting confirms the work and costs above. No payment is taken and no subscription starts.</p>
      <div className="quote-actions">
        <button type="button" className="admin-primary" disabled={disabled} onClick={() => void decide("ACCEPTED")}>Accept version {quote.revision}</button>
        <button type="button" className="admin-secondary" disabled={disabled} onClick={() => setFeedback("")}>Request quote changes</button>
      </div>
    </> : <form className="admin-form quote-form" onSubmit={event => { event.preventDefault(); void decide("CHANGES_REQUESTED"); }}>
      <label>What should change in version {quote.revision}?<textarea autoFocus required maxLength={2000} value={feedback} disabled={disabled} onChange={event => setFeedback(event.target.value)} /></label>
      <p>Once you request changes, this version closes for acceptance.</p>
      <div className="quote-actions">
        <button type="submit" className="admin-primary" disabled={disabled || stale || !feedback.trim()}>Submit change request</button>
        <button type="button" className="admin-secondary" disabled={disabled} onClick={() => {
          if (!feedback.trim() || window.confirm("Discard your unsent quote feedback?")) setFeedback(null);
        }}>Cancel request</button>
      </div>
    </form>)}
  </QuotePanel>;
}
