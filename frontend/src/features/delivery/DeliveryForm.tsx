import { useEffect, useRef, type FormEvent } from "react";
import { actions, type Action, type Draft } from "./deliveryModel";

const prompts: Partial<Record<Action, string>> = {
  SHARE: "What should the client review?",
  REVISE: "What changed and what should the client review?",
  FEEDBACK: "What would you like the team to check?",
  REQUEST_CHANGE: "What would you like to add or change?",
  OFFER_CHANGE: "What the revised scope includes",
  WITHDRAW_CHANGE: "Why this change can’t proceed",
  ASK_AFTERCARE: "What help would you like after handover?",
  ACK_AFTERCARE: "Reply to the client about the next step",
};
const hints: Partial<Record<Action, string>> = {
  APPROVE: "This records your approval of this version only. Review the work before confirming.",
  FEEDBACK: "Feedback leaves the version open for review.",
  REQUEST_CHANGE: "You can review the price and timing before deciding. This request doesn’t authorise any extra work.",
  ACCEPT_CHANGE: "I agree to this change, its price and the revised schedule. Any billing is handled separately.",
  DECLINE_CHANGE: "This closes the proposal. The agreed scope stays the same.",
  ASK_AFTERCARE: "This starts a conversation. It won’t start a subscription or take payment.",
  COMPLETE_STEP: "Confirm that you’ve provided this item. The client can then confirm receipt.",
  RECEIVE_STEP: "Confirm that you’ve received and can access this item.",
  REOPEN_STEP: "The item will need to be delivered and acknowledged again.",
};

type Props = {
  draft: Draft; context: string; busy: boolean; disabled: boolean; team: boolean;
  error: string; stale: boolean; onChange: (draft: Draft) => void; onCancel: () => void; onSubmit: () => void;
};
export function DeliveryForm({ draft, context, busy, disabled, team, error, stale, onChange, onCancel, onSubmit }: Props) {
  const heading = useRef<HTMLHeadingElement>(null);
  const action = draft.action;
  const title = action === "SHARE" || action === "ADD_STEP";
  const version = action === "SHARE" || action === "REVISE";
  const price = action === "OFFER_CHANGE";
  const prompt = prompts[action];
  const hint = hints[action];
  useEffect(() => { heading.current?.focus(); }, []);
  const update = (field: keyof Draft, value: string) => onChange({ ...draft, [field]: value, key: crypto.randomUUID() });

  function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!busy && !disabled && !stale) onSubmit();
  }

  return <form className="delivery-form admin-form" onSubmit={submit} aria-label={actions[action]}>
    <h5 tabIndex={-1} ref={heading}>{actions[action]}</h5>
    {context && <strong>{context}</strong>}
    {hint && <p>{hint}</p>}
    {team && <p>This update will be visible to the client. Leave out passwords and private notes.</p>}
    <fieldset disabled={disabled || busy || stale}>
      {title && <label>{action === "SHARE" ? "Deliverable name" : "Handover item"}
        <input required maxLength={120} pattern=".*\S.*" value={draft.title ?? ""} onChange={e => update("title", e.target.value)} />
      </label>}
      {prompt && <label>{prompt}
        <textarea required maxLength={2000} rows={4} value={draft.body ?? ""} onChange={e => {
          e.target.setCustomValidity(e.target.value.trim() ? "" : "Enter a message.");
          update("body", e.target.value);
        }} />
      </label>}
      {version && <label>HTTPS preview link (optional)
        <input type="url" maxLength={1000} pattern="https://.+" placeholder="https://" value={draft.previewUrl ?? ""} onChange={e => update("previewUrl", e.target.value)} />
      </label>}
      {price && <>
        <p>Enter both changes. Use 0 for no change and a minus sign for a saving or earlier delivery.</p>
        <div className="delivery-terms">
          <label>Price change (£)<input required type="text" maxLength={11} pattern="-?[0-9]{1,7}([.][0-9]{1,2})?"
            title="Use pounds with up to two decimal places" value={draft.price ?? ""} onChange={e => update("price", e.target.value)} /></label>
          <label>Change in calendar days<input required type="text" maxLength={5} pattern="-?[0-9]{1,4}"
            title="Use whole days" value={draft.days ?? ""} onChange={e => update("days", e.target.value)} /></label>
        </div>
      </>}
    </fieldset>
    {error && <p className="delivery-error" role="alert">{error}</p>}
    <div className="delivery-actions">
      {!stale && <button type="submit" className="admin-primary" disabled={disabled || busy}>{busy ? "Saving…" :
        action === "APPROVE" ? "Confirm approval" : action === "ACCEPT_CHANGE" ? "Confirm acceptance" :
        action === "DECLINE_CHANGE" ? "Confirm decline" : actions[action]}</button>}
      <button type="button" className="admin-secondary" disabled={busy} onClick={onCancel}>{stale ? "Discard and refresh" : "Cancel"}</button>
    </div>
  </form>;
}
