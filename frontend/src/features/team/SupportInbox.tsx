import { formatReferenceSize, isReferenceImage } from "../../components/ReferenceFiles";
import { PrivateImagePreview } from "./PrivateImagePreview";
import { ProjectProgress } from "../../components/ProjectProgress";
import { CopyButton } from "../../components/CopyButton";
import { PageFilter } from "../../components/PageFilter";
import { matchesFilter } from "../../lib/matchesFilter";
import { useEffect, useRef, useState, type FormEvent } from "react";
import { useNavigationProtection } from "../../app/NavigationProtection";
import { api, ApiError } from "../portfolio/projectApi";
import { OwnerError } from "../admin/OwnerError";
import { TeamQuotes } from "../quotes/TeamQuotes";
import { ProjectDelivery } from "../delivery/ProjectDelivery";
import { SalesDue, SalesFollowUp } from "../sales/SalesWorkspace";
import { BillingDrafts } from "./BillingDrafts";
import { hasTeamDrafts, type TeamDraftMemory, type SupportDraft } from "./teamDraftMemory";
import { SupportUpdateFeed } from "./SupportUpdateFeed";
import { ClientAccess } from "./ClientAccess";

type RequestSummary = { id: string; clientName: string; clientEmail: string; intent: string; subject: string; state: string; progress: number; nextStep: string; projectScope?: string; assignedMemberId: string | null; notificationState: string; version: number; createdAt: string; updatedAt: string };
type Message = { id: string; author: string; kind: "INTERNAL" | "CLIENT"; body: string; deliveryState: string; createdAt: string; portalVisible: boolean; deliveryStartedAt: string | null };
type Reply = {id:string;author:string;body:string;createdAt:string};
type Event = {id:string;detail:string;customerVisible:boolean;createdAt:string};
type Detail = { actorScope:string;permissions:string[];request: RequestSummary; brief: Record<string, string | null>; attachments: { id: string; filename: string; contentType: string; sizeBytes: number; reviewState: string; reviewNote: string; scanState: string; removedAt: string | null }[]; emailAvailable: boolean; attachmentEmailAvailable: boolean; contactPreference: "PORTAL_ONLY" | "PORTAL_AND_EMAIL" | "UNLINKED" };
type Assignee = { id: string; displayName: string; role: string };
type Props = { actorScope:string;draftMemory:TeamDraftMemory;onDraftPresence:(present:boolean)=>void;permissions: string[]; onExpired: () => void; onBusy: (value: boolean) => void; onDirty: (value: boolean) => void };
const states = ["NEW", "REVIEWING", "QUOTED", "IN_PROGRESS", "WAITING_CLIENT", "COMPLETED", "CLOSED"];
const stateLabel = (state: string) => state.replace(/_/g, " ").toLowerCase();
const deliveryLabel: Record<string, string> = { SAVED: "Saved · not emailed", SENDING: "Email in progress", SENT: "Email accepted", FAILED: "Email outcome unknown · message retained" };
const briefLabels: Record<string, string> = { preferredContactPoint: "Preferred contact", phoneNumber: "Phone", projectInterest: "Project reference", websiteAddress: "Website", packageSelection: "Selected package", maintenanceSelection: "Selected maintenance", selectedAdditions: "Selected additions", otherAdditions: "Other additions", expectedResult: "Expected result", reproductionSteps: "Steps to reproduce", message: "Original message", extraInformation: "Extra information" };

export function SupportInbox(props: Props) {
  const [query, setQuery] = useState("");
  const [requests, setRequests] = useState<RequestSummary[]>([]), [selected, setSelected] = useState(props.draftMemory.support.selected);
  const [expired,setExpired]=useState(false);
  const [filter, setFilter] = useState(""), [loading, setLoading] = useState(true), [error, setError] = useState("");
  const [cursor,setCursor]=useState<string | null>(null),[history,setHistory]=useState<(string | null)[]>([]),[nextCursor,setNextCursor]=useState<string | null>(null);
  const heading=useRef<HTMLHeadingElement>(null),requestRead=useRef<AbortController | null>(null);
  const [busy, setBusy] = useState(false);
  const live = useRef(true), generation = useRef(0), dirty = useRef(false);
  function fail(failure: unknown) {
    if (!live.current) return; setError((failure as Error).message);
    if (failure instanceof ApiError && failure.status === 401)setExpired(true);
    if (failure instanceof ApiError && [403,404].includes(failure.status)){
      setRequests([]);setNextCursor(null);setCursor(null);setHistory([]);setSelected("");
      props.draftMemory.support={selected:"",drafts:{}};props.draftMemory.refunds={};dirty.current=false;props.onDirty(false);props.onDraftPresence(hasTeamDrafts(props.draftMemory));
    }
  }
  async function load(state = filter, before:string | null=cursor, movement:"refresh"|"older"|"newer"|"first"="refresh") {
    const current = ++generation.current;requestRead.current?.abort();const abort=new AbortController();requestRead.current=abort; setLoading(true); setError("");
    const query = new URLSearchParams(); if (state) query.set("state", state); if (before) query.set("before", before);
    try { const result = await api<{items:RequestSummary[];nextCursor:string | null}>(`/api/team/support/requests/page?${query}`,{signal:abort.signal}); if (live.current && current === generation.current) { setRequests(result.items);setNextCursor(result.nextCursor);setCursor(before);if(movement==="older")setHistory(values=>[...values.slice(-99),cursor]);else if(movement==="newer")setHistory(values=>values.slice(0,-1));else if(movement==="first")setHistory([]);if(movement!=="refresh")heading.current?.focus(); } }
    catch (failure) { if (current === generation.current && !(failure instanceof DOMException && failure.name==="AbortError")) fail(failure); } finally { if (live.current && current === generation.current) setLoading(false); }
  }
  useEffect(() => { live.current = true; void load(filter,null,"first"); return () => { live.current = false; generation.current++;requestRead.current?.abort(); }; }, [filter]);
  function leave(action: () => void) { if (busy || (dirty.current && !window.confirm("Discard unsaved request changes?"))) return; for(const [bill,draft] of Object.entries(props.draftMemory.refunds))if(draft.requestId===selected)delete props.draftMemory.refunds[bill];props.onDraftPresence(hasTeamDrafts(props.draftMemory));dirty.current = false; props.onDirty(false); action(); }
  function update(summary: RequestSummary) { setRequests(previous => previous.map(item => item.id === summary.id ? summary : item)); }
  const shownRequests = requests.filter(request => matchesFilter(query, request.clientName, request.clientEmail, request.subject, request.id, request.state));
  return <section className="support-inbox"><header className="support-inbox-heading"><div><p className="studio-eyebrow">CLIENT REQUESTS</p><h2 ref={heading} tabIndex={-1}>Keep every request moving.</h2><p>Review the brief, own the next step and keep the client informed.</p></div><button className="admin-secondary" disabled={busy || loading} onClick={() => void load()}>Refresh inbox</button></header><OwnerError message={error} />{expired && <button className="admin-secondary" disabled={busy} onClick={()=>{if(!dirty.current || window.confirm("Return to team sign-in? Copy unsaved request input first; eligible message, progress and refund proposal drafts stay in this tab; other unsaved form input is discarded."))props.onExpired();}}>Return to team sign-in</button>}
    {props.permissions.includes("UPDATE_TRACKING") && !expired &&
      <SalesDue key={props.actorScope} disabled={busy || loading} onError={fail}
        onOpen={id => {
          if (id !== selected) leave(() => { props.draftMemory.support.selected = id; setSelected(id); });
        }} />}
    <div className="support-inbox-layout"><aside><label htmlFor="support-filter">Show requests</label><select id="support-filter" value={filter} disabled={busy} onChange={event => { const value = event.target.value; leave(() => { props.draftMemory.support.selected="";setSelected("");setCursor(null);setHistory([]); setFilter(value); }); }}><option value="">All states</option>{states.map(state => <option key={state} value={state}>{stateLabel(state)}</option>)}</select>
      <PageFilter label="Find a loaded request" value={query} onChange={setQuery} shown={shownRequests.length} total={requests.length} disabled={busy} loading={loading} /><ul className="support-request-list" tabIndex={0} aria-label="Request choices">{shownRequests.map(request => <li key={request.id}><button disabled={busy} aria-current={selected === request.id ? "page" : undefined} onClick={() => leave(() => {props.draftMemory.support.selected=request.id;setSelected(request.id);})}><strong>{request.clientName}</strong><span>{props.draftMemory.support.drafts[request.id] ? "Retained draft · " : ""}{request.subject}</span><small>{stateLabel(request.state)} · {request.progress}%</small><time dateTime={request.updatedAt}>{new Date(request.updatedAt).toLocaleDateString("en-GB")}</time></button></li>)}</ul>
      {loading && <p role="status">Loading requests…</p>}{!loading && !requests.length && <p>No requests in this view.</p>}<nav className="team-history-nav" aria-label="Support request pages"><button className="admin-secondary" disabled={busy || loading || !history.length} onClick={()=>void load(filter,history[history.length-1],"newer")}>Newer requests</button><button className="admin-secondary" disabled={busy || loading || !nextCursor} onClick={()=>{if(nextCursor)void load(filter,nextCursor,"older");}}>Older requests</button><button className="admin-text-button" disabled={busy || loading || cursor===null} onClick={()=>void load(filter,null,"first")}>Newest requests</button></nav>{selected && !requests.some(request=>request.id===selected) && <p>The open request is outside this sidebar page. Paging keeps its unsaved input here.</p>}
    </aside><div>{selected ? <RequestDetail key={selected} id={selected} inboxExpired={expired} {...props} onUnavailable={()=>void load()} onUpdate={update} onDirty={value => { dirty.current = value; props.onDirty(value); }} onBusy={value => { setBusy(value); props.onBusy(value); }} /> : <div className="support-empty"><h3>Choose a request</h3><p>Client messages and internal notes stay separate. Track the next step here before replying.</p></div>}</div></div>
  </section>;
}

function RequestDetail({ id, inboxExpired, permissions:workspacePermissions, onExpired, onBusy, onDirty, onUpdate, onUnavailable, actorScope, draftMemory, onDraftPresence }: Props & { id: string; inboxExpired:boolean; onUnavailable:()=>void; onUpdate: (summary: RequestSummary) => void }) {
  const [filesToEmail, setFilesToEmail] = useState<string[]>([]);
  const [updateRevision,setUpdateRevision]=useState(0),[historyOpen,setHistoryOpen]=useState(false);
  const [detail, setDetail] = useState<Detail | null>(null), [assignees, setAssignees] = useState<Assignee[]>([]), [reading,setReading]=useState(true);
  const requestRead=useRef<AbortController | null>(null);
  // A request may predate the latest workspace refresh. Both grants must still apply.
  const permissions = workspacePermissions.filter(permission => detail?.permissions.includes(permission));
  const canReply = permissions.includes("REPLY_SUPPORT");
  const canTrack = permissions.includes("UPDATE_TRACKING");
  const verified=useRef(false),recovered=useRef(false);
  const [expired,setExpired]=useState(false);
  const [error, setError] = useState(""), [requestBusy, setBusy] = useState(false), [notice, setNotice] = useState("");
  const [billingDirty, setBillingDirty] = useState(false), [billingBusy, setBillingBusy] = useState(false);
  const [clientAccessDirty, setClientAccessDirty] = useState(false), [clientAccessBusy, setClientAccessBusy] = useState(false);
  const [quoteDirty, setQuoteDirty] = useState(false), [quoteBusy, setQuoteBusy] = useState(false);
  const [deliveryDirty, setDeliveryDirty] = useState(false), [deliveryBusy, setDeliveryBusy] = useState(false);
  const [salesDirty, setSalesDirty] = useState(false), [salesBusy, setSalesBusy] = useState(false);
  const [invoiceRevision, setInvoiceRevision] = useState(0);
  const busy = requestBusy || billingBusy || clientAccessBusy || quoteBusy || deliveryBusy || salesBusy;
  const activity=useRef({onBusy,onDirty});activity.current={onBusy,onDirty};
  // Report the aggregate from current state; child teardown must not reuse an older requestBusy value.
  useEffect(()=>{activity.current.onBusy(busy);},[busy]);
  useEffect(()=>()=>{activity.current.onBusy(false);activity.current.onDirty(false);},[]);
  const [tracking, setTracking] = useState({ state: "NEW", progress: 0, nextStep: "", projectScope: "", assignedMemberId: "" }), [trackingDirty, setTrackingDirty] = useState(false);
  const [body, setBody] = useState(""), [kind, setKind] = useState<"CLIENT" | "INTERNAL">("CLIENT");
  const live = useRef(true), pending = useRef(false), version = useRef(0);
  const messageKey = useRef<{ signature: string; key: string } | null>(null), loadGeneration = useRef(0);
  useEffect(() => {
    if (!detail) return;
    if (!canReply) {
      setBody(""); setKind("CLIENT"); setFilesToEmail([]); messageKey.current = null;
    }
    if (!canTrack) {
      const request = detail.request;
      version.current = request.version;
      setTracking({ state: request.state, progress: request.progress, nextStep: request.nextStep,
        projectScope: request.projectScope ?? "", assignedMemberId: request.assignedMemberId ?? "" });
      setTrackingDirty(false);
    }
  }, [detail, canReply, canTrack]);
  const writeDisabled=busy || reading || expired || inboxExpired || !verified.current;
  const panelDirty = billingDirty || clientAccessDirty || quoteDirty || deliveryDirty || salesDirty;
  const dirty = trackingDirty || !!body.trim() || panelDirty;
  useNavigationProtection(dirty || busy, busy ? "A request change is in progress. Leave before its result is confirmed?" : "Discard unsaved request changes?");
  useEffect(() => { onDirty(panelDirty); }, [panelDirty, onDirty]);
  function fail(failure: unknown) {
    if (!live.current) return; setError((failure as Error).message);
    if (failure instanceof ApiError && failure.status === 401){verified.current=false;setExpired(true);}
    if(failure instanceof ApiError && [403,404].includes(failure.status)){
      delete draftMemory.support.drafts[id];for(const [bill,draft] of Object.entries(draftMemory.refunds))if(draft.requestId===id)delete draftMemory.refunds[bill];
      if(draftMemory.support.selected===id)draftMemory.support.selected="";
      onDraftPresence(hasTeamDrafts(draftMemory));setBody("");messageKey.current=null;setTrackingDirty(false);setTracking({state:"NEW",progress:0,nextStep:"",projectScope:"",assignedMemberId:""});setAssignees([]);setDetail(null);setNotice("");verified.current=false;onDirty(false);onUnavailable();
    }
  }
  function putDraft(value:SupportDraft){
    if(!verified.current || draftMemory.scope!==actorScope)return false;
    if(!value.message?.body.trim() && !value.tracking)delete draftMemory.support.drafts[id];
    else {if(!draftMemory.support.drafts[id] && Object.keys(draftMemory.support.drafts).length>=50){setError("This tab already holds 50 request drafts. Save or discard one before editing another request.");return false;}draftMemory.support.drafts[id]=value;}
    draftMemory.support.selected=id;onDraftPresence(hasTeamDrafts(draftMemory));return true;
  }
  function retained():SupportDraft{return draftMemory.support.drafts[id] || {message:null,tracking:null};}
  function changeMessage(value:string,target:"CLIENT"|"INTERNAL"=kind){
    if (target === "CLIENT" && kind === "INTERNAL" && value.trim() &&
        !window.confirm("Use this private note as a client message? Check it for internal details before saving. Nothing will be shared yet.")) return;
    const previous=retained();const signature=JSON.stringify([target,value.trim()]);
    const submission=previous.message?.submission?.signature===signature ? previous.message.submission : null;
    if(putDraft({...previous,message:value.trim() ? {body:value,kind:target,submission} : null})){setBody(value);setKind(target);messageKey.current=submission;}
  }
  async function load(resetTracking: boolean) {
    if (!live.current) return;
    const current = ++loadGeneration.current;requestRead.current?.abort();const abort=new AbortController();requestRead.current=abort;setReading(true);
    try { const [result,eligible] = await Promise.all([api<Detail>(`/api/team/support/requests/${id}/overview`,{signal:abort.signal}),api<Assignee[]>("/api/team/support/assignees",{signal:abort.signal})]); if (live.current && current === loadGeneration.current) { if(result.actorScope!==actorScope || draftMemory.scope!==actorScope)throw new ApiError(401,"Your account changed. Confirm it again before recovering request drafts.");if (!result.permissions?.includes("READ_SUPPORT")) throw new ApiError(403, "You no longer have access to this request.");
      verified.current=true;setExpired(false);setDetail(result);setAssignees(eligible);setUpdateRevision(value=>value+1);onUpdate(result.request);
      const saved=retained();if(!result.permissions.includes("REPLY_SUPPORT"))saved.message=null;if(!result.permissions.includes("UPDATE_TRACKING"))saved.tracking=null;putDraft(saved);
      if(!recovered.current){recovered.current=true;if(saved.message){setBody(saved.message.body);setKind(saved.message.kind);messageKey.current=saved.message.submission;}if(saved.tracking){const {expectedVersion,...fields}=saved.tracking;version.current=expectedVersion;setTracking({...fields,projectScope:fields.projectScope ?? result.request.projectScope ?? ""});setTrackingDirty(true);setNotice(expectedVersion===result.request.version ? "Request drafts recovered. Review them before saving." : "Progress draft recovered against an earlier version. Review current progress; saving will report a conflict until you deliberately reload or resolve it.");}else{version.current=result.request.version;setTracking({state:result.request.state,progress:result.request.progress,nextStep:result.request.nextStep,projectScope:result.request.projectScope || "",assignedMemberId:result.request.assignedMemberId || ""});}if(saved.message && !saved.tracking)setNotice("Unsent request message recovered. Its retry key was retained; nothing was emailed or shared.");}
      else if(resetTracking){version.current=result.request.version;setTracking({state:result.request.state,progress:result.request.progress,nextStep:result.request.nextStep,projectScope:result.request.projectScope || "",assignedMemberId:result.request.assignedMemberId || ""});setTrackingDirty(false);putDraft({...retained(),tracking:null});} } }
    catch (failure) { if (current === loadGeneration.current)fail(failure); }
    finally {if(live.current && current===loadGeneration.current)setReading(false);}
  }
  useEffect(() => { live.current = true; void load(true); return () => { live.current = false;verified.current=false; loadGeneration.current++;requestRead.current?.abort(); }; }, [id]);
  async function perform(action: () => Promise<void>) { if (pending.current) return; pending.current = true; setBusy(true); activity.current.onBusy(true); setError(""); setNotice(""); try { await action(); } catch (failure) { fail(failure); } finally { pending.current = false; if (live.current) setBusy(false); } }
  async function saveTracking(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();if(writeDisabled || !permissions.includes("UPDATE_TRACKING"))return; await perform(async () => { const result = await api<RequestSummary>(`/api/team/support/requests/${id}`, { method: "PATCH", body: JSON.stringify({ ...tracking, assignedMemberId: tracking.assignedMemberId || null, expectedVersion: version.current }) }); if (live.current) {putDraft({...retained(),tracking:null}); version.current = result.version; setTracking({ state: result.state, progress: result.progress, nextStep: result.nextStep, projectScope: result.projectScope || "", assignedMemberId: result.assignedMemberId || "" }); setTrackingDirty(false); setNotice("Progress saved."); } await load(false); });
  }
  async function saveMessage(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();if(writeDisabled || !permissions.includes("REPLY_SUPPORT"))return; await perform(async () => { const signature = JSON.stringify([kind, body.trim()]); if (!messageKey.current || messageKey.current.signature !== signature) messageKey.current = { signature, key: crypto.randomUUID() }; if(!putDraft({...retained(),message:{body,kind,submission:messageKey.current}}))return;await api<Message>(`/api/team/support/requests/${id}/messages`, { method: "POST", body: JSON.stringify({ kind, body, submissionKey: messageKey.current.key }) }); if (live.current) {putDraft({...retained(),message:null}); setBody(""); messageKey.current = null; setNotice(kind === "INTERNAL" ? "Internal note saved. It has not been sent to the client." : "Client message saved. Review it, then share it to the private portal or send an email if available."); } await load(false); });
  }
  async function send(message: Message) { if(writeDisabled || !canReply)return; if(message.deliveryState!=="SAVED" && !window.confirm("The previous email outcome is unconfirmed. Check the recipient and provider delivery record first. Retrying may send another email. Retry now?"))return; await perform(async () => { await api(`/api/team/support/requests/${id}/messages/${message.id}/send`, { method: "POST" }); if (live.current) setNotice("The email provider accepted the client message. This does not confirm that it was read."); await load(false); }); }
  const selectedFiles = detail?.attachments.filter(file => filesToEmail.includes(file.id)
    && !file.removedAt && file.scanState === "CLEAN" && file.reviewState === "APPROVED") ?? [];
  const selectedBytes = selectedFiles.reduce((total, file) => total + file.sizeBytes, 0);
  const canEmailFiles = !!detail?.attachmentEmailAvailable && permissions.includes("REPLY_SUPPORT");
  const exceedsEmailLimit = selectedFiles.length > 5 || selectedBytes > 15 * 1024 * 1024;

  async function emailFiles() {
    if (writeDisabled || !canEmailFiles || !selectedFiles.length || exceedsEmailLimit) return;
    await perform(async () => {
      const result = await api<{ status: "ACCEPTED" | "UNCONFIRMED" }>(
        "/api/team/support/requests/" + id + "/attachments/email", {
          method: "POST",
          body: JSON.stringify({ files: selectedFiles.map(file => file.id) })
        });
      if (!live.current) return;
      setFilesToEmail([]);
      setNotice(result.status === "ACCEPTED"
        ? "The mail provider accepted the email with the approved files."
        : "The attachment email may already have been sent. Check the enquiry mailbox and request activity before arranging another delivery.");
      await load(false);
    });
  }
  function changeTracking(change: Partial<typeof tracking>) {const fields={...tracking,...change};if(putDraft({...retained(),tracking:{...fields,expectedVersion:version.current}})){setTracking(fields);setTrackingDirty(true);}}
  if (!detail) return <div><OwnerError message={error} /><p role="status">{error ? "This request could not be opened." : "Opening request…"}</p>{error && <button className="admin-secondary" disabled={reading} onClick={() => void load(true)}>Try again</button>}{expired && <button className="admin-secondary" onClick={onExpired}>Return to team sign-in</button>}</div>;
  return <article className="support-request-detail"><header><p className="studio-eyebrow">{detail.request.intent} / {stateLabel(detail.request.state)}</p><h3>{detail.request.subject}</h3><p>{detail.request.clientName} · {detail.request.clientEmail}</p><p className="support-reference">Reference: <code>{detail.request.id}</code></p><CopyButton label="Copy request reference" value={detail.request.id} /><button className="admin-secondary" disabled={busy || reading} onClick={() => { if (!trackingDirty || window.confirm("Reload and discard unsaved progress changes? Your message draft stays here.")) void load(true); }}>Reload request</button></header><ProjectProgress heading="h4" state={detail.request.state} progress={detail.request.progress} nextStep={detail.request.nextStep} projectScope={detail.request.projectScope} showScope label="Saved request progress" /><OwnerError message={error} />{expired && <button className="admin-secondary" disabled={busy} onClick={()=>{if(!dirty || window.confirm("Return to team sign-in? Copy unsaved request input first; eligible messages, progress and refund proposal edits stay in this tab; other form input is discarded."))onExpired();}}>Return to team sign-in</button>}{notice && <p className="admin-notice" role="status">{notice}</p>}
    <details className="support-brief" open><summary>Original enquiry</summary><dl>{Object.entries(briefLabels).map(([field, label]) => detail.brief[field] ? <div key={field}><dt>{label}</dt><dd>{detail.brief[field]}</dd></div> : null)}</dl><p>Team notification: {detail.request.notificationState.toLowerCase()}.</p></details>
    {permissions.includes("UPDATE_TRACKING") && <form className="admin-form support-tracking" onSubmit={event => void saveTracking(event)}><h4>Progress and next step</h4><label htmlFor="support-status">Status</label><select id="support-status" disabled={writeDisabled} value={tracking.state} onChange={event => changeTracking({ state: event.target.value })}>{states.map(state => <option key={state} value={state}>{stateLabel(state)}</option>)}</select><label htmlFor="support-progress">Progress estimate (%)</label><input id="support-progress" type="number" min={0} max={100} required disabled={writeDisabled} value={tracking.progress} onChange={event => changeTracking({ progress: Number(event.target.value) })} /><label htmlFor="support-assignee">Assigned to</label><select id="support-assignee" disabled={writeDisabled} value={tracking.assignedMemberId} onChange={event => changeTracking({ assignedMemberId: event.target.value })}><option value="">Unassigned</option>{assignees.map(member => <option key={member.id} value={member.id}>{member.displayName}</option>)}</select><label htmlFor="support-next-step">Next step for the client</label><textarea id="support-next-step" disabled={writeDisabled} maxLength={1000} value={tracking.nextStep} onChange={event => changeTracking({ nextStep: event.target.value })} /><label htmlFor="support-project-scope">Confirmed project scope</label><textarea id="support-project-scope" disabled={writeDisabled} maxLength={6000} value={tracking.projectScope} aria-describedby="support-project-scope-help" onChange={event=>changeTracking({projectScope:event.target.value})}/><p id="support-project-scope-help">Only enter the scope already agreed with the client. This is shared in their workspace. It does not change issued payment terms.</p><button className="admin-primary" disabled={writeDisabled || !trackingDirty}>Save progress</button><button type="button" className="admin-text-button" disabled={busy || !trackingDirty} onClick={()=>{if(window.confirm("Discard retained progress edits and reload current progress?"))void load(true);}}>Discard progress draft</button></form>}
    {detail.attachments.length > 0 && <section><h4>Reference files</h4>
      <ul className="support-file-list">{detail.attachments.map(file => {
        const href = "/api/team/support/attachments/" + encodeURIComponent(file.id);
        const available = !file.removedAt && file.scanState === "CLEAN"
          && (file.reviewState === "APPROVED" || permissions.includes("REVIEW_UPLOADS"));
        return <li key={file.id}>
          <strong>{file.filename}</strong>
          <span>{file.removedAt ? "Content removed · " : ""}{formatReferenceSize(file.sizeBytes)} · {file.reviewState.toLowerCase()}</span>
          {file.reviewNote && <p>{file.reviewNote}</p>}
          {canEmailFiles && available && file.reviewState === "APPROVED" && <label>
            <input type="checkbox" checked={filesToEmail.includes(file.id)} disabled={writeDisabled}
              onChange={event => {
                const selected = event.target.checked;
                setFilesToEmail(previous => selected ? [...previous, file.id] : previous.filter(id => id !== file.id));
              }} /> Include {file.filename} in email
          </label>}
          {available ? <>
            {isReferenceImage(file.contentType) && <PrivateImagePreview href={href} filename={file.filename} contentType={file.contentType} />}
            <a href={href} className="admin-text-button">Download privately</a>
          </> : <p>Download requires a clean scan and moderation approval.</p>}
        </li>;
      })}</ul>
      {canEmailFiles && selectedFiles.length > 0 && <div>
        <p>{selectedFiles.length} selected · {formatReferenceSize(selectedBytes)}. Sends the originals to the configured enquiry mailbox.</p>
        {exceedsEmailLimit && <p role="status">Choose up to five files with a combined size of 15 MB or less.</p>}
        <button type="button" className="admin-secondary" disabled={writeDisabled || exceedsEmailLimit}
          onClick={() => void emailFiles()}>Email selected attachments</button>
      </div>}
    </section>}
    {permissions.includes("REPLY_SUPPORT") && <form className="admin-form support-update-editor" data-audience={kind} onSubmit={event => void saveMessage(event)}>
      <h4>Write an update</h4>
      <label htmlFor="support-message-kind">Who is this for?</label>
      <select id="support-message-kind" disabled={writeDisabled} value={kind} onChange={event => changeMessage(body,event.target.value as "CLIENT" | "INTERNAL")}>
        <option value="CLIENT">The client</option>
        <option value="INTERNAL">Internal team note</option>
      </select>
      <p id="support-update-visibility" role="status">{kind === "CLIENT"
        ? "Save a draft for review. Sharing it in the client portal and emailing it are separate actions."
        : "Only authorised staff can see this note. It stays out of the client portal and email."}</p>
      <label htmlFor="support-message-body">{kind === "CLIENT" ? "Message for the client" : "Private team note"}</label>
      <textarea id="support-message-body" aria-describedby="support-update-visibility" disabled={writeDisabled} required maxLength={4000} value={body} onChange={event => changeMessage(event.target.value)} />
      <button className="admin-primary" disabled={writeDisabled || !body.trim()}>Save {kind === "CLIENT" ? "client message" : "internal note"}</button>
      <button type="button" className="admin-text-button" disabled={writeDisabled || !body.trim()} onClick={()=>{if(window.confirm("Discard this request’s unsent message?"))changeMessage("");}}>Discard message draft</button>
    </form>}
    {detail.contactPreference === "PORTAL_ONLY" ? <p>This client wants portal-only support updates. Save the client message, then share it to their portal. Refresh to check their latest preference.</p> : !detail.emailAvailable && <p>Company email is not configured yet. Client messages can be saved here.</p>}
    <SupportUpdateFeed<Message> key={`${id}:messages`} request={id} kind="MESSAGES" title="Conversation and notes" revision={updateRevision} disabled={writeDisabled} onExpired={onExpired} render={message=><><div><strong>{message.author}</strong><span>{message.kind === "INTERNAL" ? "Private team note" : "Client message"}</span><time dateTime={message.createdAt}>{new Date(message.createdAt).toLocaleString("en-GB")}</time></div><p>{message.body}</p>{message.kind === "CLIENT" && <><small>{deliveryLabel[message.deliveryState] || message.deliveryState}{message.portalVisible ? " · Shared to client portal" : " · Not shared to portal"}</small>{message.deliveryState === "SENDING" && <p>Refresh to check this email’s status. If it remains unconfirmed for 15 minutes, check the provider delivery record before retrying.</p>}{permissions.includes("REPLY_SUPPORT") && !message.portalVisible && <button className="admin-secondary" disabled={writeDisabled} onClick={() => { if (window.confirm("Share this message with the client in their private portal?")) void perform(async () => { await api(`/api/team/support/requests/${id}/messages/${message.id}/share`, { method: "POST" }); if (live.current) setNotice("Message shared to the private client portal. No email was sent."); await load(false); }); }}>Share to client portal</button>}{permissions.includes("REPLY_SUPPORT") && (["SAVED", "FAILED"].includes(message.deliveryState) || (message.deliveryState === "SENDING" && message.deliveryStartedAt !== null && Date.parse(message.deliveryStartedAt) <= Date.now()-15*60*1000)) && <button className="admin-secondary" disabled={writeDisabled || !detail.emailAvailable} onClick={() => void send(message)}>{message.deliveryState !== "SAVED" ? "Retry email" : "Send email to client"}</button>}</>}</>}/>
    {canTrack && detail.request.intent !== "support" && <SalesFollowUp key={"review:" + actorScope + id} requestId={id}
      disabled={writeDisabled && !salesBusy} onBusy={setSalesBusy} onDirty={setSalesDirty} onError={fail} />}
    {permissions.includes("MANAGE_BILLING") && detail.request.intent !== "support" && <TeamQuotes key={"quotes:" + actorScope + id}
      requestId={id} actorScope={actorScope} subject={detail.request.subject} initialScope={detail.request.projectScope || [
        detail.brief.packageSelection, detail.brief.selectedAdditions?.split("|").join(", "), detail.brief.maintenanceSelection
      ].filter(Boolean).join("\n")}
      disabled={writeDisabled && !quoteBusy} onDirty={setQuoteDirty} onBusy={setQuoteBusy} onExpired={onExpired}
      onInvoiceDrafted={() => setInvoiceRevision(value => value + 1)} />}
    <ProjectDelivery key={id} requestId={id} actorScope={actorScope} permissions={permissions} onExpired={onExpired}
      disabled={writeDisabled && !deliveryBusy} onBusy={setDeliveryBusy} onDirty={setDeliveryDirty} />
    <BillingDrafts invoiceRevision={invoiceRevision} actorScope={actorScope} draftMemory={draftMemory} onDraftPresence={onDraftPresence} requestId={id} canManage={permissions.includes("MANAGE_BILLING")} disabled={writeDisabled} onDirty={setBillingDirty} onBusy={setBillingBusy} onExpired={onExpired} />
    {permissions.includes("MANAGE_CLIENTS") && <ClientAccess requestId={id} disabled={writeDisabled} onDirty={setClientAccessDirty} onBusy={setClientAccessBusy} onExpired={onExpired} />}
    <SupportUpdateFeed<Reply> key={`${id}:replies`} request={id} kind="REPLIES" title="Replies from the client portal" revision={updateRevision} disabled={writeDisabled} onExpired={onExpired} render={reply=><><strong>{reply.author}</strong><time dateTime={reply.createdAt}>{new Date(reply.createdAt).toLocaleString("en-GB")}</time><p>{reply.body}</p></>}/>
    <details onToggle={event=>{if(event.target===event.currentTarget)setHistoryOpen(event.currentTarget.open);}}><summary>Progress history</summary>{historyOpen && <SupportUpdateFeed<Event> key={`${id}:events`} request={id} kind="EVENTS" title="Progress history" revision={updateRevision} disabled={writeDisabled} onExpired={onExpired} render={event=><><time dateTime={event.createdAt}>{new Date(event.createdAt).toLocaleString("en-GB")}</time><p>{event.detail}</p><small>{event.customerVisible ? "Client progress" : "Internal event"}</small></>}/>}</details>
  </article>;
}
