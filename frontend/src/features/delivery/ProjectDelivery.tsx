import { useEffect, useImperativeHandle, useLayoutEffect, useRef, useState, type Ref } from "react";
import { api, ApiError } from "../portfolio/projectApi";
import { DeliveryForm } from "./DeliveryForm";
import { actions, deliveryRecord, impact, type Action, type Delivery, type DeliveryIndex, type Draft, type Entry } from "./deliveryModel";
import "../../styles/pages/project-delivery.css";

type Props = {
  actorScope: string;
  requestId: string;
  permissions?: readonly string[];
  disabled?: boolean;
  onExpired: () => void;
  onDirty?: (dirty: boolean) => void;
  onBusy?: (busy: boolean) => void;
  reviewRef?: Ref<(target: string) => void>;
  onChecked?: (index?: DeliveryIndex[]) => void;
  latestRevision?: number;
};

const date = new Intl.DateTimeFormat("en-GB", { day: "numeric", month: "short", year: "numeric" });
function When({ entry }: { entry: Entry }) {
  return <time dateTime={entry.createdAt}>{date.format(new Date(entry.createdAt))}</time>;
}

export function ProjectDelivery(props: Props) {
  if (props.permissions && !props.permissions.includes("READ_SUPPORT")) return null;
  // Discard a previous viewer's data when the surrounding workspace or grants change.
  return <DeliveryPanel key={[props.actorScope, props.requestId, props.permissions?.join(",")].join("/")} {...props} />;
}

function DeliveryPanel({ actorScope, requestId, permissions, disabled = false, onExpired, onBusy, onDirty, reviewRef, onChecked, latestRevision }: Props) {
  const team = permissions !== undefined;
  const canShare = !!permissions?.includes("REPLY_SUPPORT");
  const canTrack = !!permissions?.includes("UPDATE_TRACKING");
  const canPrice = canShare && !!permissions?.includes("MANAGE_BILLING");
  const path = (team ? "/api/team/support/requests/" : "/api/client/projects/") + encodeURIComponent(requestId) + "/delivery";
  const [record, setRecord] = useState<Delivery | null>(null);
  const [draft, setDraft] = useState<Draft | null>(null);
  const [busy, setBusy] = useState(false);
  const [stale, setStale] = useState(false);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");
  const current = useRef<AbortController | null>(null);
  const summary = useRef<HTMLElement>(null);
  const pendingTarget = useRef<string | null>(null);
  const origin = useRef<HTMLButtonElement | null>(null);
  const activity = useRef({ onBusy, onDirty });
  activity.current = { onBusy, onDirty };
  const newerRecord = !!record && latestRevision !== undefined && latestRevision > record.entries.length;
  const editing = draft !== null;
  useEffect(() => { activity.current.onDirty?.(editing); }, [editing]);
  useEffect(() => () => {
    current.current?.abort();
    activity.current.onBusy?.(false);
    activity.current.onDirty?.(false);
  }, []);

  async function refresh(submission?: Draft) {
    if (current.current || (submission && (disabled || !record?.active || stale || newerRecord))) return;
    const controller = new AbortController();
    current.current = controller;
    setBusy(true);
    activity.current.onBusy?.(true);
    setError("");
    setNotice("");
    try {
      const result = await api<Delivery>(path, {
        signal: controller.signal,
        ...(submission && { method: "POST", body: JSON.stringify({
          submissionKey: submission.key, actorScope, clientId: record!.clientId, expectedRevision: String(record!.entries.length),
          action: submission.action, target: submission.target?.toString(), title: submission.title,
          body: submission.body, previewUrl: submission.previewUrl, price: submission.price, days: submission.days,
        }) }),
      });
      if (controller.signal.aborted) return;
      if (!result || result.actorScope !== actorScope || (!team && "CLIENT:" + result.clientId !== actorScope))
        throw new ApiError(403, "The signed-in account changed. Reopen the project.");
      setRecord(result);
      onChecked?.(result.active ? result.entries.map(({ revision, change: { action, target, title } }) =>
        ({ revision, action, target, title })) : []);
      setDraft(null);
      setStale(false);
      if (submission) {
        setNotice("Saved in the shared delivery record.");
        summary.current?.focus();
      }
    } catch (failure) {
      if (controller.signal.aborted) return;
      const status = failure instanceof ApiError ? failure.status : 0;
      pendingTarget.current = null;
      onChecked?.();
      if ([401, 403, 404].includes(status)) {
        setRecord(null);
        setDraft(null);
        if (status === 401) onExpired();
      }
      setStale(status === 409);
      setError(status === 409 ? "This record changed. Copy any text you want to keep, then refresh before deciding." :
        failure instanceof ApiError ? failure.message : "Couldn’t confirm this update. Please try again.");
    } finally {
      if (current.current === controller) current.current = null;
      if (!controller.signal.aborted) {
        setBusy(false);
        activity.current.onBusy?.(false);
      }
    }
  }

  function focusItem(target: string) {
    const element = summary.current?.closest("details")?.querySelector<HTMLElement>(`[data-review="${target}"]`);
    element?.focus({ preventScroll: true });
    element?.scrollIntoView({ block: "start", behavior: "instant" });
  }
  useImperativeHandle(reviewRef, () => target => {
    const panel = summary.current?.closest("details");
    if (!panel || disabled || busy) return;
    const open = panel.open;
    panel.open = true;
    summary.current?.focus({ preventScroll: true });
    summary.current?.scrollIntoView({ block: "start", behavior: "instant" });
    if (editing) focusItem(target);
    else {
      pendingTarget.current = target;
      if (open) void refresh();
    }
  });
  useLayoutEffect(() => {
    const target = pendingTarget.current;
    pendingTarget.current = null;
    // A delayed response must never take focus back from another task.
    if (target && document.activeElement === summary.current && summary.current?.closest("details")?.open) focusItem(target);
  }, [record]);

  function action(kind: Action, target?: number, context = "") {
    if (!record?.active) return null;
    if (draft && draft.action === kind && draft.target === target) {
      return <DeliveryForm draft={draft} context={context} busy={busy} disabled={disabled} team={team}
        error={error} stale={stale || newerRecord} onChange={value => { setDraft(value); setError(""); }}
        onCancel={() => {
          setDraft(null);
          setError("");
          if (stale || newerRecord) { summary.current?.focus(); setRecord(null); void refresh(); }
          else requestAnimationFrame(() => {
            const source = origin.current;
            (source?.isConnected ? source : summary.current)?.focus();
          });
        }}
        onSubmit={() => void refresh(draft)} />;
    }
    return <button type="button" className="admin-secondary" disabled={disabled || busy || editing || newerRecord}
      onClick={event => {
        origin.current = event.currentTarget;
        setError("");
        setNotice("");
        setDraft({ action: kind, target, key: crypto.randomUUID() });
      }}>{actions[kind]}</button>;
  }

  const { related, find, reviews, steps, requests, requestsFor } = deliveryRecord(record?.entries ?? []);
  function version(entry: Entry, title: string, label: string, archived = false) {
    const { revision, change } = entry;
    const approved = find(revision, "APPROVE");
    const changes = requestsFor(revision);
    const pending = changes.some(item => item.pending);
    const agreed = changes.some(item => item.decision?.change.action === "ACCEPT_CHANGE");
    const context = title + " · " + label;
    return <div className="delivery-version" key={revision}>
      <div className="delivery-line"><strong>{label}</strong><When entry={entry} /></div>
      <p>{change.body}</p>
      {change.previewUrl && /^https:\/\//i.test(change.previewUrl) &&
        <a href={change.previewUrl} target="_blank" rel="noopener noreferrer">Open preview in a new tab ↗</a>}
      {related(revision).filter(e => e.change.action === "FEEDBACK").map(note =>
        <div className="delivery-note" key={note.revision}><strong>Client feedback</strong> · <When entry={note} /><p>{note.change.body}</p></div>)}
      {approved && <p className="delivery-status">Approved · <When entry={approved} /></p>}
      {!approved && !archived && !pending && <p className="delivery-status">
        {agreed ? `Change agreed separately. Approval covers only the work shown in ${label.toLowerCase()}. You can wait for the revised version.`
          : "Ready for client review"}
      </p>}
      {changes.map(({ request, offer, refusal, decision }) => <div key={request.revision} className="delivery-note"
        data-review={offer && !archived ? "change-" + offer.revision : undefined} tabIndex={-1}>
        <strong>Change requested</strong> · <When entry={request} />
        <p>{request.change.body}</p>
        {refusal ? <><strong>Change closed</strong><p>{refusal.change.body}</p></> :
          offer ? <>
            <strong>{impact(offer)}</strong>
            <p>{offer.change.body}</p>
            {decision ? <p className="delivery-status">{decision.change.action === "ACCEPT_CHANGE" ? "Change accepted" : "Change declined"} · <When entry={decision} /></p>
            : <><p>Awaiting the client’s decision</p>
              {!team && !archived && <div className="delivery-actions">
                {action("ACCEPT_CHANGE", offer.revision, context + " · " + impact(offer))}
                {action("DECLINE_CHANGE", offer.revision, context + " · " + impact(offer))}
              </div>}</>}
          </> : <><p>Awaiting price and timing</p>
            {canPrice && !archived && <div className="delivery-actions">
              {action("OFFER_CHANGE", request.revision, context)}
              {action("WITHDRAW_CHANGE", request.revision, context)}
            </div>}</>}
      </div>)}
      {!archived && <div className="delivery-actions">
        {canShare && !pending && action("REVISE", revision, context)}
        {!team && !approved && action("FEEDBACK", revision, context)}
        {!team && !pending && action("REQUEST_CHANGE", revision, context)}
        {!team && !approved && !pending && action("APPROVE", revision, context)}
      </div>}
    </div>;
  }

  return <details className="project-delivery" onToggle={event => {
    if (event.target === event.currentTarget && event.currentTarget.open && !editing) void refresh();
  }}>
    <summary ref={summary}>Delivery and handover</summary>
    <div className="delivery-content" aria-busy={busy}>
      <div className="delivery-line">
        <span role="status">{busy ? (draft ? "Saving update…" : "Loading delivery…") : notice || (record?.active ? "Shared with the project team and client" : "")}</span>
        <button type="button" className="admin-secondary" disabled={disabled || busy || editing} onClick={() => void refresh()}>Refresh delivery</button>
      </div>
      {error && !editing && <p className="delivery-error" role="alert">{error}</p>}
      {newerRecord && <p role="status">{editing ? "A newer record is available. Copy any text you want to keep before refreshing." : "Refresh delivery before making a decision. The project has changed."}</p>}
      {record && !record.active && <p>Delivery updates require an active client account linked to this project.</p>}
      {record && (record.active || record.entries.length > 0) && <>
        <section aria-label="Deliverables" data-review="deliverables" tabIndex={-1}>
          <h3>Deliverables</h3>
          {!reviews.length && <p>{team ? "Share a version for client review." : "The team hasn’t shared any work for review yet."}</p>}
          {reviews.map(({ entry, title, label, history }) => <article className="delivery-item" key={entry.revision}
            data-review={"review-" + entry.revision} tabIndex={-1}>
            <h4>{title}</h4>
            {version(entry, title, label)}
            {!!history.length && <details>
              <summary>Earlier versions ({history.length})</summary>
              {history.map((prior, i) => version(prior, title, "Version " + (i + 1), true))}
            </details>}
          </article>)}
          {canShare && action("SHARE")}
        </section>
        <section aria-label="Handover checklist" data-review="handover" tabIndex={-1}>
          <h3>Handover checklist</h3>
          {!steps.length && <p>No handover items yet.</p>}
          {!!steps.length && <p>{steps.filter(step => step.state === "RECEIVE_STEP").length} of {steps.length} received by the client</p>}
          {steps.map(({ entry, state }) => {
            const delivered = state === "COMPLETE_STEP" || state === "RECEIVE_STEP";
            return <div className="delivery-line delivery-step" key={entry.revision} data-review={"step-" + entry.revision} tabIndex={-1}>
              <div><strong>{entry.change.title}</strong>
                <p>{state === "RECEIVE_STEP" ? "Receipt confirmed" : delivered ? "Delivered · awaiting receipt" : "To deliver"}</p>
              </div>
              {canTrack && action(delivered ? "REOPEN_STEP" : "COMPLETE_STEP", entry.revision, entry.change.title!)}
              {!team && state === "COMPLETE_STEP" && action("RECEIVE_STEP", entry.revision, entry.change.title!)}
            </div>;
          })}
          {canTrack && action("ADD_STEP")}
        </section>
        <section aria-label="Aftercare" data-review="aftercare" tabIndex={-1}>
          <h3>Aftercare</h3>
          {requests.map(request => {
            const reply = find(request.revision, "ACK_AFTERCARE");
            return <div className="delivery-note" key={request.revision}>
              <strong>Aftercare requested</strong> · <When entry={request} /><p>{request.change.body}</p>
              {reply ? <><strong>Team reply</strong> · <When entry={reply} /><p>{reply.change.body}</p></> :
                <><p>Awaiting a reply</p>{canShare && action("ACK_AFTERCARE", request.revision)}</>}
            </div>;
          })}
          {!requests.length && <p>{team ? "No aftercare requests yet." : "Ask about ongoing support without starting a subscription."}</p>}
          {!team && !requests.some(request => !find(request.revision, "ACK_AFTERCARE")) && action("ASK_AFTERCARE")}
        </section>
      </>}
    </div>
  </details>;
}
