import { CopyButton } from "../components/CopyButton";
import { useCallback, useEffect, useRef, useState } from "react";
import type { FormEvent } from "react";
import { Link, useLocation, useNavigate, useParams } from "react-router-dom";
import { dashboardStart, DashboardAccount, DashboardEntryLinks, DashboardNavigation, DashboardOverview, DashboardWorkspaceBilling, hasWorkspaceBilling, type DashboardArea } from "../features/account/ProductDashboard";
import { signOutWorkspace, useWorkspaceAccess, workspaceRole } from "../features/account/useWorkspaceAccess";
import { api } from "../features/portfolio/projectApi";
import { ProductSignIn, type SignInMethods } from "../features/account/ProductSignIn";
import { DocksConfirm, DocksWorkspaceNav, type DocksConfirmation, type DocksView } from "../features/account/DocksWorkspace";
import "../styles/pages/product-dashboard.css";

type Summary = { deviceId: string; deviceLabel: string; checkedAt: string; cpuPercent: number | null; memoryPercent: number | null };
type Reports = { enabled: boolean; reports: Summary[] };
type EnrolledDevice = { id: string; installationId: string; label: string; enrolledAt: string };
const planLabels = {
  SINGLE_MONTHLY: "One device, monthly",
  SINGLE_ANNUAL: "One device, annual",
  HOUSEHOLD_MONTHLY: "Household, monthly",
  HOUSEHOLD_ANNUAL: "Household, annual",
};
type Plan = keyof typeof planLabels;
const pounds = new Intl.NumberFormat("en-GB", { style: "currency", currency: "GBP" });
type Subscription = { plan: Plan; state: string; paidUntilEpoch: number | null };
type SessionResponse = { accessToken: string; expiresAt: string; accountId?: string };
type Session = { accessToken: string; expiresAt: number; pending: AbortController; preferenceKey?: string };
type AccountRequest = <T>(path: string, method?: string, value?: unknown) => Promise<T>;

class SessionEnded extends Error {}
class Unauthorised extends Error {}

// Product sessions live only in this dashboard. Keep it open while the user reads help.
function ProductHelpLink({ to, label, className, signedIn = true }: {
  to: string; label: string; className?: string; signedIn?: boolean;
}) {
  if (!signedIn) return <Link className={className} to={to}>{label}</Link>;
  return <a className={className} href={to} target="_blank" rel="noopener noreferrer"
    aria-label={label + " (opens in a new tab)"}>{label} <span aria-hidden="true">↗</span></a>;
}

function deviceName(device: EnrolledDevice) {
  return `${device.label} · ${device.installationId.slice(0, 8).toUpperCase()}`;
}

const accountPurpose: Record<DashboardArea, string> = {
  powers: "Open your products, workspaces and account settings.",
  docks: "Manage the PCs connected to Crystal Docks, review shared reports and control support access.",
  billing: "Check available Docks Premium prices or manage an existing subscription. Signing in won’t start a payment.",
  account: "Manage your account preferences, workspace connections and product data.",
  hub: "CrystalHub is still in development. Sign in to view your other products.",
};

async function request<T>(path: string, method = "GET", value?: unknown, token?: string,
    browserCookies = false, signal?: AbortSignal): Promise<T> {
  const headers = new Headers();
  if (value !== undefined) headers.set("Content-Type", "application/json");
  if (token) headers.set("Authorization", `Bearer ${token}`);
  const response = await fetch(`/api/docks/${path}`, {
    method, headers, body: value === undefined ? undefined : JSON.stringify(value),
    cache: "no-store", credentials: browserCookies ? "same-origin" : "omit", redirect: "error", signal,
  });
  if (response.status === 401) throw new Unauthorised("The sign-in code is invalid or expired. Request a new code.");
  const body = response.status === 204 ? null : await response.json().catch(() => null);
  if (!response.ok) {
    throw new Error(body?.message || "Crystal Docks could not complete the request.");
  }
  return body as T;
}

export default function DocksReports() {
  const location = useLocation();
  const navigate = useNavigate();
  const { product: name } = useParams();
  const area: DashboardArea = name === "docks" || name === "billing" || name === "account" || name === "hub" ? name : "powers";
  const workspace = useWorkspaceAccess();
  const requestedView = new URLSearchParams(location.search).get("view");
  const docksView: DocksView = area === "billing" ? "billing" : requestedView === "reports" || requestedView === "support" ? requestedView : "devices";
  const [session, setSession] = useState<Session | null>(null);
  const activeSession = useRef<Session | null>(null);
  const [view, setView] = useState<Reports | null>(null);
  const [devices, setDevices] = useState<EnrolledDevice[] | null>(null);
  const [deviceLoad, setDeviceLoad] = useState<"loading" | "ready" | "failed">("loading");
  const [deviceRefresh, setDeviceRefresh] = useState(0);
  const [reportLoad, setReportLoad] = useState<"loading" | "ready" | "failed">("loading");
  const [confirmation, setConfirmation] = useState<DocksConfirmation | null>(null);
  useEffect(() => setConfirmation(null), [location.pathname, location.search]);
  const [supportRevision, setSupportRevision] = useState(0);
  const [busy, setBusy] = useState(false);
  const [notice, setNotice] = useState("");
  const [error, setError] = useState("");
  const reportsHeading = useRef<HTMLHeadingElement>(null);
  const devicesHeading = useRef<HTMLHeadingElement>(null);
  const pageHeading = useRef<HTMLHeadingElement>(null);
  const [signInMethods, setSignInMethods] = useState<SignInMethods | null>(null);
  const [signInCheck, setSignInCheck] = useState(0);
  const googleEnabled = signInMethods?.google === true;
  const [desktopCode, setDesktopCode] = useState("");
  const handledGoogle = useRef(false);
  const [checkoutReturn, setCheckoutReturn] = useState(() => new URLSearchParams(window.location.search).get("checkout"));

  useEffect(() => {
    const url = new URL(window.location.href);
    if (!url.searchParams.has("checkout")) return;
    url.searchParams.delete("checkout");
    window.history.replaceState(window.history.state, "", url);
  }, []);

  const clearSession = useCallback(() => {
    activeSession.current?.pending.abort();
    activeSession.current = null;
    setSession(null);
    setDesktopCode("");
    setView(null);
    setDevices(null);
    setDeviceLoad("loading");
    setReportLoad("loading");
    setConfirmation(null);
    setSupportRevision(0);
  }, []);

  const expireSession = useCallback((current: Session) => {
    if (activeSession.current !== current) return;
    clearSession();
    setNotice("");
    setError("Your Crystal Powers session ended. Sign in again to open your products.");
    pageHeading.current?.focus();
  }, [clearSession]);

  const requestForSession = useCallback(async <T,>(current: Session | null, path: string, method?: string, value?: unknown) => {
    if (!current || activeSession.current !== current) throw new SessionEnded();
    try {
      if (current.expiresAt <= Date.now()) throw new Unauthorised();
      const result = await request<T>(path, method, value, current.accessToken, false, current.pending.signal);
      if (activeSession.current !== current) throw new SessionEnded();
      if (current.expiresAt <= Date.now()) throw new Unauthorised();
      return result;
    } catch (failure) {
      if (failure instanceof Unauthorised) expireSession(current);
      if (activeSession.current !== current) throw new SessionEnded();
      throw failure;
    }
  }, [expireSession]);

  const accountRequest: AccountRequest = useCallback(
    (path, method, value) => requestForSession(session, path, method, value), [requestForSession, session]);

  const openSession = useCallback(async (response: SessionResponse) => {
    const expiresAt = Date.parse(response?.expiresAt);
    if (!response?.accessToken || !Number.isFinite(expiresAt) || expiresAt <= Date.now())
      throw new Error("Crystal Powers did not return a valid sign-in session.");
    const current = { accessToken: response.accessToken, expiresAt, pending: new AbortController(),
      preferenceKey: typeof response.accountId === "string" && /^[0-9a-f-]{36}$/i.test(response.accountId) ? "product-" + response.accountId : undefined };
    activeSession.current = current;
    setSession(current);
    void requestForSession<Reports>(current, "reports").then(result => {
      setView(result);
      setReportLoad("ready");
    }).catch(failure => {
      if (!(failure instanceof SessionEnded)) setReportLoad("failed");
    });
  }, [requestForSession]);

  useEffect(() => {
    if (!session) return;
    const current = session;
    let timer: number;
    function checkExpiry() {
      window.clearTimeout(timer);
      const remaining = current.expiresAt - Date.now();
      if (remaining <= 0) expireSession(current);
      else timer = window.setTimeout(checkExpiry, Math.min(remaining, 2_147_483_647));
    }
    checkExpiry();
    document.addEventListener("visibilitychange", checkExpiry);
    return () => {
      window.clearTimeout(timer);
      document.removeEventListener("visibilitychange", checkExpiry);
    };
  }, [expireSession, session]);

  useEffect(() => {
    const controller = new AbortController();
    let current = true;
    const timer = window.setTimeout(() => controller.abort(), 8000);
    const check = async (method: string) => {
      const result = await request<{ enabled: boolean }>("auth/" + method, "GET", undefined, undefined, false, controller.signal);
      if (typeof result?.enabled !== "boolean") throw new Error("Invalid sign-in response.");
      return result;
    };
    void Promise.allSettled([check("email"), check("google")]).then(([email, google]) => {
      if (!current) return;
      setSignInMethods({
        email: email.status === "fulfilled" && email.value?.enabled === true,
        google: google.status === "fulfilled" && google.value?.enabled === true,
        checkFailed: email.status === "rejected" || google.status === "rejected"
      });
    }).finally(() => window.clearTimeout(timer));
    return () => { current = false; controller.abort(); window.clearTimeout(timer); };
  }, [signInCheck]);

  useEffect(() => {
    if (handledGoogle.current) return;
    const url = new URL(window.location.href);
    const outcome = url.searchParams.get("google");
    if (outcome !== "ready" && outcome !== "failed") return;
    handledGoogle.current = true;
    url.searchParams.delete("google");
    window.history.replaceState(window.history.state, "", url);
    if (outcome === "failed") {
      setError("Google sign-in did not finish. Try signing in again.");
      return;
    }
    setBusy(true);
    void request<SessionResponse>("auth/google/exchange", "POST", undefined, undefined, true)
      .then(openSession).catch(failure => {
        if (!(failure instanceof SessionEnded))
          setError(activeSession.current ? "Could not load reports. Select Refresh reports to try again."
            : "Google sign-in expired or could not be completed. Try signing in again.");
      })
      .finally(() => setBusy(false));
  }, [openSession]);

  async function run(action: () => Promise<void>) {
    if (busy) return;
    setBusy(true);
    setError("");
    setNotice("");
    try { await action(); }
    catch (failure) {
      if (!(failure instanceof SessionEnded)) setError(failure instanceof Error ? failure.message : "Something went wrong.");
    }
    finally { setBusy(false); }
  }

  async function sendSignInCode(email: string, signal: AbortSignal) {
    await request("auth/email/request", "POST", { email }, undefined, false, signal);
  }

  async function verifySignInCode(email: string, code: string, signal: AbortSignal) {
    setError("");
    setNotice("");
    const response = await api<SessionResponse>("/api/docks/auth/browser/exchange", {
      method: "POST", body: JSON.stringify({ email, code }), signal
    });
    signal.throwIfAborted();
    await openSession(response);
  }

  function signOut() {
    void run(async () => {
      let failed = false;
      const noteFailure = () => { failed = true; };
      if (workspace.access) await signOutWorkspace(workspace.access).catch(noteFailure);
      if (session) await request("auth/sign-out", "POST", undefined, session.accessToken).catch(noteFailure);
      clearSession();
      workspace.refresh();
      if (failed) setNotice("One of your server sessions could not be confirmed as signed out.");
    });
  }

  function deleteAccount() {
    if (!window.confirm("Permanently delete your Crystal Powers product sign-in and uploaded Docks data? Any linked client workspace will be disconnected.")) return;
    void run(async () => {
      await accountRequest("account", "DELETE");
      clearSession();
      setNotice("Your product sign-in and uploaded Docks data have been deleted.");
    });
  }

  async function startGoogle(signal: AbortSignal) {
    const result = await request<{ url: string }>("auth/google/start", "POST", undefined, undefined, true, signal);
    const destination = new URL(result.url);
    if (destination.origin !== "https://accounts.google.com" || destination.pathname !== "/o/oauth2/v2/auth"
        || destination.username || destination.password)
      throw new Error("Crystal Powers could not verify the Google sign-in page.");
    signal.throwIfAborted();
    window.location.assign(destination.href);
  }

  useEffect(() => {
    if (!desktopCode) return;
    const expiry = window.setTimeout(() => setDesktopCode(""), 120_000);
    return () => window.clearTimeout(expiry);
  }, [desktopCode]);

  function getDesktopCode() {
    void run(async () => {
      setDesktopCode("");
      const result = await accountRequest<{ code: string }>("auth/google/desktop-code", "POST");
      if (!/^[A-Za-z0-9_-]{43}$/.test(result.code)) throw new Error("Crystal Docks did not return a Windows code.");
      setDesktopCode(result.code);
    });
  }

  function disable() {
    void run(async () => {
      await accountRequest("reports/preference", "PUT", { enabled: false });
      setView({ enabled: false, reports: [] });
      setNotice("Sharing is off and your uploaded reports have been deleted.");
    });
  }

  function clearReports() {
    void run(async () => {
      await accountRequest("reports", "DELETE");
      setView(previous => previous && { ...previous, reports: [] });
      setNotice("Uploaded summaries deleted. You can still share new checks from the Windows app.");
    });
  }

  function removeSummary(report: Summary) {
    void run(async () => {
      const query = new URLSearchParams({ checkedAt: report.checkedAt });
      await accountRequest(`reports/devices/${encodeURIComponent(report.deviceId)}?${query}`, "DELETE");
      setView(previous => previous && {
        ...previous,
        reports: previous.reports.filter(item => item.deviceId !== report.deviceId),
      });
      setNotice("Device summary deleted. Any current summary support access has ended.");
      reportsHeading.current?.focus();
    });
  }

  useEffect(() => {
    if (!session || area !== "docks" || docksView !== "devices" || busy) return;
    let current = true;
    setDeviceLoad("loading");
    void accountRequest<EnrolledDevice[]>("devices").then(result => {
      if (!Array.isArray(result)) throw new Error("Unexpected device list.");
      if (!current) return;
      setDevices(result);
      setDeviceLoad("ready");
    }).catch(failure => {
      if (current && !(failure instanceof SessionEnded)) setDeviceLoad("failed");
    });
    return () => { current = false; };
  }, [session, area, docksView, busy, deviceRefresh, accountRequest]);

  function refreshReports() {
    if (busy) return;
    setReportLoad("loading");
    void run(async () => {
      try {
        setView(await accountRequest<Reports>("reports"));
        setReportLoad("ready");
      } catch (failure) {
        if (!(failure instanceof SessionEnded)) setReportLoad("failed");
      }
    });
  }

  function removeDevice(device: EnrolledDevice) {
    void run(async () => {
      await accountRequest(`devices/${encodeURIComponent(device.id)}`, "DELETE");
      setDevices(previous => previous?.filter(item => item.id !== device.id) ?? null);
      setView(previous => previous && { ...previous, reports: previous.reports.filter(report => report.deviceId !== device.id) });
      setSupportRevision(previous => previous + 1);
      setNotice("Device removed. You can now use any Premium place it freed on another computer.");
      devicesHeading.current?.focus();
    });
  }

  function downloadSummary({ deviceLabel, checkedAt, cpuPercent, memoryPercent }: Summary) {
    const content = JSON.stringify({ deviceLabel, checkedAt, cpuPercent, memoryPercent }, null, 2) + "\n";
    const url = URL.createObjectURL(new Blob([content], { type: "application/json" }));
    const link = document.createElement("a");
    link.href = url;
    link.download = "crystal-docks-summary.json";
    document.body.append(link);
    link.click();
    link.remove();
    window.setTimeout(() => URL.revokeObjectURL(url), 1000);
    setError("");
    setNotice("Device summary download started.");
  }

  useEffect(() => { if (session) pageHeading.current?.focus({ preventScroll: true }); }, [session]);

  const preferenceKey = session?.preferenceKey ?? workspace.access?.preferenceKey;
  const openedStart = useRef<string | undefined>(undefined);
  useEffect(() => {
    if (!preferenceKey) { openedStart.current = undefined; return; }
    if (openedStart.current === preferenceKey) return;
    openedStart.current = preferenceKey;
    if (area !== "powers" || location.search || location.hash) return;
    const start = dashboardStart(preferenceKey, Boolean(session), workspace.access);
    if (start && start !== "/account/dashboard") void navigate(start, { replace: true });
  }, [preferenceKey, area, location.search, location.hash, session, workspace.access, navigate]);

  const access = workspace.access;
  const signedIn = Boolean(session || access);
  const workspaceBilling = hasWorkspaceBilling(access);
  const productSignIn = !session && (!access || area === "docks" || area === "billing" && !workspaceBilling);
  const privacy = session && <details>
        <summary>Account privacy</summary>
        <section className="admin-form" aria-label="Delete product sign-in">
          <p>Delete your Crystal Powers product sign-in, enrolled devices and uploaded Docks data. This disconnects any client workspace. Client projects, saved checks on Windows and past billing records are kept.</p>
          <p>To remove saved Windows checks too, use Clear saved checks in Advanced view before deleting your product sign-in.</p>
          <p>Sign in again if your session is older than ten minutes. If you have a subscription, arrange cancellation in Stripe and wait for the paid period to end.</p>
          <button className="admin-secondary" type="button" disabled={busy} onClick={deleteAccount}>Delete product sign-in</button>
        </section>
      </details>;

  return <section className="studio-section admin-studio product-dashboard" data-signin={!signedIn} aria-labelledby="docks-reports-title" aria-busy={busy}>
    <header className="product-dashboard-heading">
      <h1 id="docks-reports-title" ref={pageHeading} tabIndex={-1}>{signedIn ? "Your Crystal Powers dashboard" : "Sign in to Crystal Powers"}</h1>
      {signedIn && <p className="product-dashboard-role">{access ? workspaceRole(access) : "Member"}</p>}
      {!signedIn && <p>{accountPurpose[area]}</p>}
    </header>
    {workspace.unavailable && <p role="status">Some workspaces could not be checked. <button type="button" className="admin-secondary" onClick={workspace.refresh}>Check again</button></p>}
    {error && <p role="alert">{error}</p>}
    {notice && <p role="status">{notice}</p>}
    {checkoutReturn === "returned" && <p role="status">{session
      ? "Stripe can take a moment to confirm a payment. Check your status under Premium."
      : "You’ve returned from Stripe. Check your subscription status in your original Crystal Docks tab, or sign in here."}</p>}
    {checkoutReturn === "cancelled" && <p role="status">You left Stripe checkout. {session
      ? "You can start again under Premium."
      : "Return to your original Crystal Docks tab or sign in here to choose a plan again."}</p>}
    {signedIn && <div className="product-dashboard-toolbar">
      <DashboardNavigation area={area} member={Boolean(session)} access={access} />
      <button className="admin-secondary" type="button" disabled={busy} onClick={signOut}>Sign out</button>
    </div>}
    {signedIn && area === "powers" && <DashboardOverview token={session?.accessToken} access={access} />}
    {signedIn && area === "account" && <DashboardAccount token={session?.accessToken} access={access} preferenceKey={preferenceKey}>{privacy}</DashboardAccount>}
    {signedIn && area === "hub" && <section className="product-dashboard-panel">
      <h2>CrystalHub</h2><p>Under construction.</p>
      <Link to="/account/dashboard">Return to your dashboard</Link>
    </section>}
    {session && area === "docks" && <DocksWorkspaceNav active={docksView} />}
    {area === "billing" && (session || workspaceBilling) && <section className="docks-workspace-panel">
      <h2>Billing and subscriptions</h2>
      <DashboardWorkspaceBilling access={access} />
      {session && <>
        <p>Manage your Crystal Docks Premium subscription and household access.</p>
        <PremiumBilling accountRequest={accountRequest} onCheckout={checkoutReturn ? () => setCheckoutReturn(null) : undefined} />
        <Household accountRequest={accountRequest} />
      </>}
    </section>}
    {session && area === "docks" && docksView === "devices" && <section className="docks-workspace-panel" aria-labelledby="docks-devices-heading">
      <div className="docks-workspace-heading">
        <div><h2 id="docks-devices-heading" ref={devicesHeading} tabIndex={-1}>Your devices</h2>
          <p>Manage the PCs connected to your Crystal Powers account.</p></div>
        <button className="admin-secondary" type="button" disabled={busy || deviceLoad === "loading"} onClick={() => setDeviceRefresh(value => value + 1)}>Refresh devices</button>
      </div>
      {deviceLoad === "loading" && <p role="status">Loading enrolled devices…</p>}
      {deviceLoad === "failed" && <p role="alert">Couldn’t load your devices. Use Refresh devices to try again.</p>}
      {deviceLoad === "ready" && devices?.length === 0 && <div className="docks-workspace-state">
        <p>No PCs are enrolled. Open Crystal Docks on a Windows PC and sign in to connect it, then refresh your devices here.</p>
        <ProductHelpLink to="/projects/docks#get-docks" label="See Windows download options" />
      </div>}
      {devices && devices.length > 0 && <ul className="docks-workspace-list" aria-label="Enrolled devices">{devices.map(device => <li key={device.id}>
        <div><h3>{device.label}</h3>
          <p>Device reference <code>{device.installationId.slice(0, 8).toUpperCase()}</code></p>
          <p>Enrolled <time dateTime={device.enrolledAt}>{new Date(device.enrolledAt).toLocaleDateString("en-GB")}</time></p>
          {reportLoad === "ready" && view?.reports.some(report => report.deviceId === device.id) &&
            <Link className="docks-device-report" to="/account/dashboard/docks?view=reports">Review shared summaries</Link>}</div>
        <button className="admin-secondary" type="button" disabled={busy || deviceLoad !== "ready"}
          aria-label={"Remove " + deviceName(device)} onClick={() => setConfirmation({
            title: "Remove " + device.label + "?",
            text: "This frees any Premium place it uses and deletes its uploaded summary and log. Saved checks stay on the PC.",
            label: "Remove device", action: () => removeDevice(device)
          })}>Remove device</button>
      </li>)}</ul>}
      {googleEnabled && <details className="docks-workspace-disclosure">
        <summary>Connect the Windows app</summary>
        <p>Use a one-time code to sign in to Crystal Docks on your own PC.</p>
        <button className="admin-secondary" type="button" disabled={busy} onClick={getDesktopCode}>Get a Windows sign-in code</button>
        {desktopCode && <div className="docks-workspace-copy">
          <label>Windows sign-in code<input readOnly autoComplete="off" value={desktopCode} aria-describedby="docks-code-help"
            onFocus={event => event.currentTarget.select()} /></label>
          <CopyButton value={desktopCode} label="Copy Windows sign-in code" />
          <small id="docks-code-help">Use it within two minutes. Keep it private.</small>
        </div>}
      </details>}
    </section>}
    {session && area === "docks" && docksView === "reports" && <section className="docks-workspace-panel" aria-labelledby="docks-reports-heading">
      <div className="docks-workspace-heading">
        <div><h2 id="docks-reports-heading" ref={reportsHeading} tabIndex={-1}>Shared device summaries</h2>
          <p>Summaries stay here for 30 days after the check. Full check history stays on your PC.</p></div>
        <button className="admin-secondary" type="button" disabled={busy || reportLoad === "loading"} onClick={refreshReports}>Refresh reports</button>
      </div>
      {reportLoad === "loading" && <p role="status">Loading shared summaries…</p>}
      {reportLoad === "failed" && <p role="alert">Couldn’t load your summaries. Use Refresh reports to try again.</p>}
      {reportLoad === "ready" && view && view.reports.length === 0 && <p className="docks-workspace-state">
        {view.enabled ? "No summaries shared yet. You can share one from the Windows app." : "Report sharing is off. You can turn it on in the Windows app."}
      </p>}
      {view && view.reports.length > 0 && <ul className="docks-workspace-list" aria-label="Shared device summaries">{view.reports.map(report => <li key={report.deviceId}>
        <div><h3>{report.deviceLabel}</h3>
          <p>Checked <time dateTime={report.checkedAt}>{new Date(report.checkedAt).toLocaleString("en-GB")}</time></p>
          <dl className="docks-workspace-metrics">
            <div><dt>CPU</dt><dd>{report.cpuPercent === null ? "Unavailable" : report.cpuPercent + "%"}</dd></div>
            <div><dt>Memory</dt><dd>{report.memoryPercent === null ? "Unavailable" : report.memoryPercent + "%"}</dd></div>
          </dl></div>
        <div className="docks-workspace-actions">
          <button className="admin-secondary" type="button" aria-label={"Download summary for " + report.deviceLabel}
            onClick={() => downloadSummary(report)}>Download JSON</button>
          <button className="admin-secondary" type="button" disabled={busy || reportLoad !== "ready"}
            aria-label={"Delete summary for " + report.deviceLabel} onClick={() => setConfirmation({
              title: "Delete this summary?", text: "This removes the uploaded summary and ends any current access support has to your summaries. The saved check stays on the PC.",
              label: "Delete summary", action: () => removeSummary(report)
            })}>Delete summary</button>
        </div>
      </li>)}</ul>}
      {view?.enabled && <details className="docks-workspace-disclosure"><summary>Manage report sharing</summary>
        <div className="docks-workspace-actions">
          {view.reports.length > 0 && <button className="admin-secondary" type="button" disabled={busy || reportLoad !== "ready"}
            onClick={() => setConfirmation({ title: "Delete all uploaded summaries?", text: "Report sharing stays on. Any current summary support access ends.", label: "Delete summaries", action: clearReports })}>Delete uploaded summaries</button>}
          <button className="admin-secondary" type="button" disabled={busy || reportLoad !== "ready"}
            onClick={() => setConfirmation({ title: "Turn off report sharing?", text: "Your uploaded summaries will be deleted and support access will end. Saved checks stay on your PC.", label: "Turn off sharing", action: disable })}>
            Turn off sharing and delete reports
          </button>
        </div>
      </details>}
      <ResearchPreference accountRequest={accountRequest} />
    </section>}
    {session && area === "docks" && docksView === "support" && <section className="docks-workspace-panel" aria-labelledby="docks-support-heading">
      <div className="docks-workspace-heading">
        <div><h2 id="docks-support-heading">Support and shared access</h2><p>Review what support can see, check recent access and end it when you need to.</p></div>
        <ProductHelpLink className="admin-secondary" to="/docks/support" label="Contact Docks support" />
      </div>
      <ReportSupport key={"reports-" + supportRevision} accountRequest={accountRequest}
        canGrant={reportLoad === "ready" && Boolean(view?.enabled && view.reports.length)} changingReports={busy} />
      <ReportSupport key={"log-" + supportRevision} accountRequest={accountRequest} forLog />
    </section>}
    {confirmation && <DocksConfirm confirmation={confirmation} onDismiss={() => setConfirmation(null)} />}
    {productSignIn && <div className="product-signin-layout">
      <ProductSignIn methods={signInMethods} checkingSession={workspace.checking} completingGoogle={busy}
        onRetry={() => { setSignInMethods(null); setSignInCheck(value => value + 1); }}
        onSend={sendSignInCode} onVerify={verifySignInCode} onGoogle={startGoogle} />
      {!signedIn && <aside className="product-signin-context" aria-label="Account help">
        <img src="/branding/crystal-powers-liquid-mark.svg" width={56} height={66} alt="" />
        <h2>One Crystal Powers account</h2>
        <p>Use the same sign-in method here and in the Windows app to find your devices and subscriptions.</p>
        {(area === "docks" || area === "billing") && <Link className="product-signin-route"
          to={area === "billing" ? "/projects/docks#docks-plans" : "/projects/docks#get-docks"}>
          {area === "billing" ? "Compare Free and Premium" : "Get the Windows app"}
        </Link>}
        <DashboardEntryLinks />
      </aside>}
    </div>}
    <div className="product-dashboard-help">
      <ProductHelpLink signedIn={Boolean(session)} to="/projects/docks" label="About Crystal Docks" />
      <ProductHelpLink signedIn={Boolean(session)} to="/docks/support" label="Get Crystal Docks support" />
    </div>
  </section>;
}

function ResearchPreference({ accountRequest }: { accountRequest: AccountRequest }) {
  const [enabled, setEnabled] = useState(false);
  const [busy, setBusy] = useState(false);
  const [notice, setNotice] = useState("");
  const [error, setError] = useState("");

  useEffect(() => {
    let live = true;
    void accountRequest<{ enabled: boolean }>("research").then(result => {
      if (live) setEnabled(result.enabled === true);
    }).catch(() => { /* Keep the reports usable independently of research. */ });
    return () => { live = false; };
  }, [accountRequest]);

  async function withdraw() {
    if (busy || !window.confirm("Turn off research and delete your current contribution?")) return;
    setBusy(true);
    setError("");
    try {
      const result = await accountRequest<{ enabled: boolean }>("research/preference", "PUT", { enabled: false });
      setEnabled(result.enabled);
      setNotice(result.enabled ? "" : "Research is off and your contribution was removed.");
    } catch (failure) {
      setError(failure instanceof Error ? failure.message : "Could not change research settings.");
    } finally { setBusy(false); }
  }

  if (!enabled && !notice && !error) return null;
  return <section className="admin-form" aria-labelledby="docks-research-preference">
    <h2 id="docks-research-preference">Diagnostic research</h2>
    {enabled && <button className="admin-secondary" type="button" disabled={busy}
      onClick={() => void withdraw()}>Turn off research and delete contribution</button>}
    {notice && <p role="status">{notice}</p>}
    {error && <p role="alert">{error}</p>}
  </section>;
}

type SupportGrant = { reference: string; expiresAt: string };
type SupportState = { grant: SupportGrant | null; activity: { action: string; recordedAt: string }[] };
const supportLabels: Record<string, string> = {
  GRANTED: "Support access allowed",
  REVOKED: "Support access ended",
  VIEWED: "Support opened your summaries",
};

function ReportSupport({ accountRequest, canGrant = false, changingReports = false, forLog = false }: {
  accountRequest: AccountRequest; canGrant?: boolean; changingReports?: boolean; forLog?: boolean;
}) {
  const [state, setState] = useState<SupportState | null>(null);
  const [checking, setChecking] = useState(true);
  const [confirmation, setConfirmation] = useState<DocksConfirmation | null>(null);
  const [busy, setBusy] = useState(false);
  const [notice, setNotice] = useState("");
  const [error, setError] = useState("");
  const endpoint = forLog ? "diagnostic-log" : "reports/support-access";
  const heading = forLog ? "docks-log-support" : "docks-report-support";

  useEffect(() => {
    if (changingReports) return;
    let current = true;
    void accountRequest<SupportState>(endpoint).then(result => {
      if (current) setState(result);
    }).catch(() => { if (current) setError("Could not check support access. Use Refresh to try again."); })
      .finally(() => { if (current) setChecking(false); });
    return () => { current = false; };
  }, [accountRequest, changingReports, endpoint]);

  useEffect(() => {
    if (!state?.grant) return;
    const delay = Math.max(0, Date.parse(state.grant.expiresAt) - Date.now());
    const timer = window.setTimeout(() => setState(previous => previous && { ...previous, grant: null }), delay);
    return () => window.clearTimeout(timer);
  }, [state?.grant]);

  async function change(method = "GET") {
    if (busy || changingReports) return;
    setBusy(true);
    setError("");
    setNotice("");
    try {
      if (method === "POST") {
        const grant = await accountRequest<SupportGrant>(endpoint, method);
        setState(previous => ({ grant, activity: previous?.activity ?? [] }));
        setNotice("Support access is active.");
      } else if (method === "DELETE") {
        await accountRequest(endpoint, method);
        setState(previous => previous && { ...previous, grant: null });
        setNotice(forLog ? "The diagnostic log was deleted and support access ended." : "Support access ended.");
      }
      setState(await accountRequest<SupportState>(endpoint));
    } catch (failure) {
      setError(failure instanceof Error ? failure.message : "Could not confirm support access.");
    } finally { setBusy(false); }
  }

  const activity = Array.isArray(state?.activity) ? state.activity : [];
  return <section className="docks-workspace-subpanel" aria-labelledby={heading} aria-busy={busy || checking}>
    <h2 id={heading}>{forLog ? "Diagnostic log for support" : "Support access"}</h2>
    <p>{forLog ? "Choose Reports and logs in the Windows app to review and share one check for up to an hour."
      : "Give Crystal Powers support up to an hour to view your uploaded summaries."}</p>
    {checking && <p role="status">Checking access…</p>}
    {state?.grant ? <>
      <p>Share this reference with support before {new Date(state.grant.expiresAt).toLocaleString("en-GB")}.</p>
      <label>{forLog ? "Diagnostic log reference" : "Support reference"}<input readOnly
        className={forLog ? "docks-log-reference" : undefined} value={state.grant.reference}
        onFocus={event => event.currentTarget.select()} /></label>
      <div className="docks-workspace-actions">
        <CopyButton value={state.grant.reference} label={forLog ? "Copy diagnostic log reference" : "Copy support reference"} />
        <button className="admin-secondary" type="button" disabled={busy || changingReports} onClick={() => {
          if (forLog) setConfirmation({ title: "Delete the shared diagnostic log?", text: "The uploaded log is removed and support access ends. The local check stays on your PC.", label: "Delete log", action: () => void change("DELETE") });
          else void change("DELETE");
        }}>{forLog ? "Delete log and end access" : "End support access"}</button>
      </div>
    </> : state && <p className="docks-workspace-state">{forLog ? "No diagnostic log is currently shared." : "Support doesn’t currently have access to your summaries."}</p>}
    {!forLog && canGrant && state && !state.grant && <button className="admin-secondary" type="button" disabled={busy || changingReports}
      onClick={() => setConfirmation({ title: "Allow support for one hour?", text: "Crystal Powers support can view the summaries currently shared with your account. You can end access sooner from this page.", label: "Allow support", action: () => void change("POST") })}>Allow support for one hour</button>}
    {confirmation && <DocksConfirm confirmation={confirmation} onDismiss={() => setConfirmation(null)} />}
    <button className="admin-secondary" type="button" disabled={busy || changingReports || checking}
      onClick={() => void change()}>{forLog ? "Refresh diagnostic log activity" : "Refresh support activity"}</button>
    {notice && <p role="status">{notice}</p>}
    {error && <p role="alert">{error}</p>}
    {activity.length > 0 && <ul aria-label={forLog ? "Recent diagnostic log activity" : "Recent support activity"}>{activity.map((item, index) =>
      <li key={item.recordedAt + index}>{forLog && item.action === "VIEWED" ? "Support opened your diagnostic log" : supportLabels[item.action] ?? "Support activity"} ·{" "}
        <time dateTime={item.recordedAt}>{new Date(item.recordedAt).toLocaleString("en-GB")}</time></li>)}</ul>}
  </section>;
}

function validPrice(amount: number | undefined): amount is number {
  return typeof amount === "number" && Number.isSafeInteger(amount) && amount > 0;
}

function PlanCost({ plan, prices }: { plan: Plan; prices: Partial<Record<Plan, number>> }) {
  const amount = prices[plan];
  if (!validPrice(amount)) return <p role="alert">The renewal price isn’t available. Check subscription status before continuing.</p>;

  const annual = plan.endsWith("_ANNUAL");
  const household = plan.startsWith("HOUSEHOLD_");
  const monthly = household ? prices.HOUSEHOLD_MONTHLY : prices.SINGLE_MONTHLY;
  return <div role="status" aria-atomic="true" className="docks-plan-cost">
    <strong>{pounds.format(amount / 100)} per {annual ? "year" : "month"}</strong>
    <span>{household ? "Up to five devices" : "One device"}</span>
    {annual && validPrice(monthly) && <span>Twelve monthly payments would total {pounds.format(monthly * 12 / 100)}.</span>}
  </div>;
}

function PremiumBilling({ accountRequest, onCheckout }: { accountRequest: AccountRequest; onCheckout?: () => void }) {
  const [plans, setPlans] = useState<Plan[]>([]);
  const [pricePence, setPricePence] = useState<Partial<Record<Plan, number>>>({});
  const [subscription, setSubscription] = useState<Subscription | null>(null);
  const [testMode, setTestMode] = useState(true);
  const [canManage, setCanManage] = useState(false);
  const [plan, setPlan] = useState<Plan | "">("");
  const [link, setLink] = useState("");
  const [portalLink, setPortalLink] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [checking, setChecking] = useState(true);
  const [refresh, setRefresh] = useState(0);
  const [loadFailed, setLoadFailed] = useState(false);

  useEffect(() => {
    let current = true;
    void accountRequest<{
      plans?: string[]; testMode?: boolean; subscription?: Subscription | null; canManage?: boolean;
      pricePence?: Partial<Record<Plan, number>>;
    }>(
      "billing/plans",
    ).then(result => {
      if (!current) return;
      if (typeof result?.testMode !== "boolean") throw new Error("Unexpected billing response.");
      setLoadFailed(false);
      const available = (result.plans ?? []).filter((item): item is Plan =>
        Object.prototype.hasOwnProperty.call(planLabels, item));
      setPlans(available);
      setPricePence(result.pricePence ?? {});
      setTestMode(result.testMode);
      setCanManage(result.canManage === true);
      setPlan(previous => previous && available.includes(previous) ? previous : (available[0] ?? ""));
      setSubscription(result.subscription ?? null);
    }).catch(() => {
      if (current) setLoadFailed(true);
    }).finally(() => {
      if (current) setChecking(false);
    });
    return () => { current = false; };
  }, [accountRequest, refresh]);

  async function prepare(event: FormEvent) {
    event.preventDefault();
    if (!plan || busy || checking || loadFailed || (!testMode && !validPrice(pricePence[plan]))) return;
    setBusy(true);
    setLink("");
    setError("");
    try {
      const result = await accountRequest<{ url: string; testMode: boolean }>("billing/checkout", "POST", { plan });
      const url = new URL(result.url);
      if (result.testMode !== testMode || url.origin !== "https://checkout.stripe.com" || url.username || url.password)
        throw new Error("Stripe did not return a valid checkout.");
      setLink(url.href);
      onCheckout?.();
    } catch (failure) {
      setError(failure instanceof Error ? failure.message : "Checkout is currently unavailable.");
    } finally { setBusy(false); }
  }

  async function manage() {
    if (busy || !canManage) return;
    setBusy(true);
    setError("");
    setPortalLink("");
    try {
      const result = await accountRequest<{ url: string; testMode: boolean }>("billing/portal", "POST");
      const url = new URL(result.url);
      if (result.testMode !== testMode || url.origin !== "https://billing.stripe.com" || url.username || url.password)
        throw new Error("Stripe did not return a valid subscription management link.");
      setPortalLink(url.href);
    } catch (failure) {
      setError(failure instanceof Error ? failure.message : "Subscription management is currently unavailable.");
    } finally { setBusy(false); }
  }

  function refreshStatus() {
    setChecking(true);
    setError("");
    setLink("");
    setPortalLink("");
    setRefresh(value => value + 1);
  }

  if (plans.length === 0 && !subscription) return <section className="docks-workspace-subpanel" aria-label="Premium subscription">
    <h3>Premium subscription</h3>
    {loadFailed && !checking
      ? <p role="alert">Couldn’t check subscription availability. Try again.</p>
      : <p role="status">{checking ? "Checking subscription availability…" : "No Docks subscription or plans are currently available."}</p>}
    <button className="admin-secondary" type="button" disabled={checking} onClick={refreshStatus}>Check subscription status</button>
  </section>;
  const canPrepare = plans.length > 0 && (!subscription
    || subscription.state === "canceled" || subscription.state === "incomplete_expired");
  const title = testMode ? "Premium test checkout" : "Premium subscription";
  return <section className="admin-form docks-workspace-subpanel" aria-label={title} aria-busy={busy}>
    <h3>{title}</h3>
    <p>{testMode ? "Use Stripe test card details. This sandbox does not charge money."
      : "Choose one device or a household of up to five devices. Stripe confirms the total, any applicable tax and renewal terms before you pay."}</p>
    {subscription && <p>
      <strong>{planLabels[subscription.plan]}</strong> · {subscription.state === "payment_review" ? "Payment under review" : subscription.state.replace(/_/g, " ")}
      {subscription.paidUntilEpoch !== null && <> · Paid through {new Date(subscription.paidUntilEpoch * 1000).toLocaleDateString("en-GB")}</>}
    </p>}
    {subscription?.state === "payment_review" && <p>Manage your subscription or contact support for help with the payment.</p>}
    <button type="button" className="admin-secondary" disabled={busy || checking} onClick={refreshStatus}>Check subscription status</button>
    {loadFailed && !checking && <p role="alert">Couldn’t refresh your billing status. The details shown are from the last successful check.</p>}
    {canPrepare && !loadFailed && <form className="docks-plan-choice" onSubmit={prepare}>
      <label>{testMode ? "Choose a test plan" : "Choose a Premium plan"}<select value={plan} disabled={busy} onChange={event => {
        setPlan(event.target.value as Plan); setLink("");
      }}>{plans.map(item => {
        const amount = pricePence[item];
        const label = !testMode && validPrice(amount)
          ? planLabels[item] + " · " + pounds.format(amount / 100) : planLabels[item];
        return <option key={item} value={item}>{label}</option>;
      })}</select></label>
      {!testMode && plan && <PlanCost plan={plan} prices={pricePence} />}
      <button className="admin-secondary" disabled={busy || checking || !plan || (!testMode && !validPrice(pricePence[plan]))}>{testMode ? "Prepare test checkout" : "Prepare checkout"}</button>
    </form>}
    {error && <p role="alert">{error}</p>}
    {link && <a className="studio-button" href={link} target="_blank" rel="noopener noreferrer">
      {testMode ? "Open Stripe test checkout" : "Open Stripe checkout"} (opens in a new tab) <span aria-hidden="true">↗</span>
    </a>}
    {canManage && !loadFailed && <button type="button" className="admin-secondary" disabled={busy || checking} onClick={() => void manage()}>
      {testMode ? "Manage test subscription" : "Manage subscription"}
    </button>}
    {portalLink && <a className="studio-button" href={portalLink} target="_blank" rel="noopener noreferrer">
      {testMode ? "Open Stripe test portal" : "Open Stripe subscription management"} (opens in a new tab) <span aria-hidden="true">↗</span>
    </a>}
  </section>;
}

type HouseholdInvitation = { id: string; email: string | null; sentByYou: boolean; accepted: boolean; active: boolean };
type HouseholdView = { available: boolean; canInvite: boolean; invitations: HouseholdInvitation[] };

function Household({ accountRequest }: { accountRequest: AccountRequest }) {
  const [view, setView] = useState<HouseholdView | null>(null);
  const [email, setEmail] = useState("");
  const [busy, setBusy] = useState(false);
  const [notice, setNotice] = useState("");
  const [error, setError] = useState("");

  useEffect(() => {
    let current = true;
    void accountRequest<HouseholdView>("household").then(result => {
      if (current) setView(result);
    }).catch(() => { if (current) setError("Could not load household access."); });
    return () => { current = false; };
  }, [accountRequest]);

  async function change(path?: string, method = "POST", body?: unknown, message = "") {
    if (busy) return;
    setBusy(true);
    setError("");
    setNotice("");
    try {
      if (path) await accountRequest(path, method, body);
      if (body) setEmail("");
      setView(await accountRequest<HouseholdView>("household"));
      setNotice(message);
    } catch (failure) {
      setError(failure instanceof Error ? failure.message : "Household access is currently unavailable.");
    } finally { setBusy(false); }
  }

  if (!view?.available) return error ? <div className="docks-workspace-subpanel">
    <p role="alert">{error}</p><button type="button" className="admin-secondary" disabled={busy} onClick={() => void change()}>Retry household check</button>
  </div> : null;
  return <section className="admin-form docks-workspace-subpanel" aria-labelledby="docks-household-title">
    <h3 id="docks-household-title">Household plan</h3>
    <p>Share up to five device seats. Each adult keeps control of their devices and reports.</p>
    {view.canInvite && <form onSubmit={event => {
      event.preventDefault();
      void change("household/invitations", "POST", { email: email.trim() },
        "Invitation created. Ask the other adult to sign in here using that email address.");
    }}>
      <label>Adult’s email address<input type="email" value={email} maxLength={254} required
        aria-describedby="docks-household-invite-note" onChange={event => setEmail(event.target.value)} /></label>
      <p id="docks-household-invite-note">The other adult will see your sign-in email with the invitation.</p>
      <button className="admin-secondary" disabled={busy}>Create invitation</button>
    </form>}
    {view.invitations.length === 0 ? <p>No household invitations or memberships.</p> :
      <ul>{view.invitations.map(invite => {
        const path = `household/invitations/${encodeURIComponent(invite.id)}`;
        const remove = invite.sentByYou ? (invite.accepted ? "Remove member" : "Cancel invitation")
          : (invite.accepted ? "Leave household" : "Decline invitation");
        return <li key={invite.id}>
          <p>{invite.sentByYou ? invite.email : invite.email ? "Household from " + invite.email : "Household invitation"} · {
            !invite.active ? "Plan inactive" : invite.accepted ? "Accepted" : "Awaiting acceptance"
          }</p>
          {!invite.sentByYou && !invite.accepted && invite.active &&
            <button type="button" className="admin-secondary" disabled={busy}
              onClick={() => void change(path + "/accept", "POST", undefined, "You joined the household.")}>Accept invitation</button>}
          <button type="button" className="admin-secondary" disabled={busy} onClick={() => {
            if (invite.accepted && !window.confirm("Remove access to this household plan?")) return;
            void change(path, "DELETE", undefined, "Household access updated.");
          }}>{remove}</button>
        </li>;
      })}</ul>}
    <button type="button" className="admin-secondary" disabled={busy}
      onClick={() => void change(undefined, "GET", undefined, "Household invitations refreshed.")}>Refresh invitations</button>
    {notice && <p role="status">{notice}</p>}
    {error && <p role="alert">{error}</p>}
  </section>;
}
