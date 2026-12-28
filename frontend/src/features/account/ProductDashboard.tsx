import { useEffect, useId, useState, type FormEvent, type ReactNode } from "react";
import { Link, useNavigate } from "react-router-dom";
import { PasswordField } from "../admin/PasswordField";
import { api, clearCsrf } from "../portfolio/projectApi";

import { workspaceRole, type WorkspaceAccess } from "./useWorkspaceAccess";

const areas = [
  { id: "powers", name: "Overview", route: "/account/dashboard" },
  { id: "docks", name: "Crystal Docks", route: "/account/dashboard/docks" },
  { id: "hub", name: "CrystalHub", route: "/account/dashboard/hub" },
  { id: "billing", name: "Billing", route: "/account/dashboard/billing" },
  { id: "account", name: "Account", route: "/account/dashboard/account" }
] as const;

export type DashboardArea = typeof areas[number]["id"];
type WorkspaceLink = { connected: boolean };
const endpoint = "/api/client/auth/product-link";

export function hasWorkspaceBilling(access: WorkspaceAccess | null) {
  return access?.kind === "client" || (access?.kind === "team" &&
    access.permissions.includes("READ_SUPPORT") && access.permissions.includes("MANAGE_BILLING"));
}

function visibleAreas(member: boolean, access: WorkspaceAccess | null) {
  return areas.filter(item => member || item.id === "powers" || item.id === "account" ||
    item.id === "billing" && hasWorkspaceBilling(access));
}

export function dashboardStart(scope: string, member: boolean, access: WorkspaceAccess | null) {
  try {
    const chosen = localStorage.getItem("crystal_dashboard_start:" + scope);
    return visibleAreas(member, access).find(item => item.id === chosen)?.route;
  } catch { return undefined; }
}

function DashboardPreference({ scope, member, access }: { scope: string; member: boolean; access: WorkspaceAccess | null }) {
  const options = visibleAreas(member, access);
  const id = useId();
  const [status, setStatus] = useState("");
  return <div className="product-dashboard-preference">
    <label htmlFor={id}>Start page on this browser</label>
    <select id={id} defaultValue={options.find(item => item.route === dashboardStart(scope, member, access))?.id ?? "powers"} onChange={event => {
      try {
        localStorage.setItem("crystal_dashboard_start:" + scope, event.currentTarget.value);
        setStatus("Start page saved on this browser.");
      } catch {
        event.currentTarget.value = options.find(item => item.route === dashboardStart(scope, member, access))?.id ?? "powers";
        setStatus("Your browser could not save the start page.");
      }
    }}>
      {options.map(item => <option key={item.id} value={item.id}>{item.name}</option>)}
    </select>
    <small role="status">{status}</small>
  </div>;
}

export function DashboardNavigation({ area, member, access }: { area: DashboardArea; member: boolean; access: WorkspaceAccess | null }) {
  return <nav className="product-dashboard-nav" aria-label="Your dashboard">
    {visibleAreas(member, access).map(item =>
      <Link key={item.id} to={item.route} aria-current={area === item.id ? "page" : undefined}>{item.name}</Link>)}
  </nav>;
}

export function DashboardEntryLinks() {
  return <details className="product-dashboard-entry">
    <summary>Workspace sign-in</summary>
    <p>Use the sign-in for the workspace you’ve been invited to.</p>
    <div className="product-dashboard-nav">
      <Link to="/client">Client workspace</Link>
      <Link to="/team">Staff and administrators</Link>
      <Link to="/admin">Owner studio</Link>
    </div>
  </details>;
}

export function DashboardOverview({ token, access }: { token?: string; access: WorkspaceAccess | null }) {
  return <div className="product-dashboard-overview">
    <section className="product-dashboard-panel" aria-labelledby="dashboard-overview-title">
      <h2 id="dashboard-overview-title">{access ? "Welcome, " + access.displayName : "Your overview"}</h2>
      <p>Open your products and workspaces, and manage your account from here.</p>
      {access?.kind === "client" && <Link className="studio-button" to="/client">Open your client workspace</Link>}
      {access?.kind === "team" && <div className="product-dashboard-workspaces">
        <Link className="studio-button" to="/team">Open team workspace</Link>
        {access.role === "OWNER" && <Link className="studio-button" to="/admin">Open owner studio</Link>}
        {access.permissions.includes("READ_SUPPORT") && <p>
          Your team workspace includes client requests{access.permissions.includes("MANAGE_BILLING") ? " and client billing" : ""}.
        </p>}
      </div>}
      {!token && <p><Link to="/account/dashboard/docks">Sign in to use Crystal Docks</Link></p>}
      {token && <div className="product-dashboard-cards">
        <Link to="/account/dashboard/docks"><strong>Crystal Docks</strong><span>Manage your devices, reports and support access.</span></Link>
        <Link to="/account/dashboard/billing"><strong>Billing</strong><span>Review Docks Premium, payments and household access.</span></Link>
        <Link to="/account/dashboard/account"><strong>Account</strong><span>Manage your linked workspace and Docks data.</span></Link>
      </div>}
    </section>
    {token && !access && <ClientWorkspaceLink token={token} connectedOnly />}
  </div>;
}

export function DashboardWorkspaceBilling({ access }: { access: WorkspaceAccess | null }) {
  if (!hasWorkspaceBilling(access)) return null;
  return access?.kind === "client" ? <div className="product-dashboard-workspaces">
    <p>View payment requests, invoices and monthly support for your projects.</p>
    <Link className="studio-button" to="/client/billing">Open project payments</Link>
  </div> : <div className="product-dashboard-workspaces">
    <p>Handle client billing through client requests in your team workspace.</p>
    <Link className="studio-button" to="/team">Open team workspace</Link>
  </div>;
}

export function DashboardAccount({ token, access, children, preferenceKey }: {
  token?: string; access: WorkspaceAccess | null; children?: ReactNode; preferenceKey?: string;
}) {
  return <div className="product-dashboard-overview">
    <section className="product-dashboard-panel" aria-labelledby="dashboard-account-title">
      <h2 id="dashboard-account-title">Account settings</h2>
      <p>The website’s appearance controls are available from the header.</p>
      {access && <p>{workspaceRole(access)} · {access.displayName}</p>}
      {access?.kind === "client" && <Link to="/client">Manage your profile and preferences in your client workspace</Link>}
      {access?.kind === "team" && <Link to={access.role === "OWNER" ? "/admin" : "/team"}>Manage account security in your workspace</Link>}
      {preferenceKey && <DashboardPreference key={preferenceKey} scope={preferenceKey} member={Boolean(token)} access={access} />}
      {children}
    </section>
    {token && access?.kind !== "team" && <ClientWorkspaceLink token={token} />}
  </div>;
}

function ClientWorkspaceLink({ token, connectedOnly = false }: { token: string; connectedOnly?: boolean }) {
  const navigate = useNavigate();
  const [link, setLink] = useState<WorkspaceLink | null>(null);
  const [refresh, setRefresh] = useState(0);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");

  useEffect(() => {
    const controller = new AbortController();
    void api<WorkspaceLink>(endpoint, {
      headers: { Authorization: "Bearer " + token }, signal: controller.signal,
    }).then(setLink).catch(failure => {
      if (!controller.signal.aborted) setError((failure as Error).message);
    });
    return () => controller.abort();
  }, [token, refresh]);

  async function run(action: () => Promise<void>) {
    if (busy) return;
    setError("");
    setNotice("");
    setBusy(true);
    try { await action(); }
    catch (failure) { setError((failure as Error).message); }
    finally { setBusy(false); }
  }

  function connect(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const form = event.currentTarget;
    const values = new FormData(form);
    void run(async () => {
      const result = await api<WorkspaceLink>(endpoint, {
        method: "POST", headers: { Authorization: "Bearer " + token },
        body: JSON.stringify({ email: values.get("email"), password: values.get("password") }),
      });
      form.reset();
      setLink(result);
      setNotice("Client workspace connected.");
    });
  }

  if (connectedOnly && !link?.connected) return null;
  return <section className="product-dashboard-panel" aria-labelledby="powers-title">
    <h2 id="powers-title">Client workspace</h2>
    <p>See project progress, files and conversations in your client workspace.</p>
    {error && <p role="alert">{error}</p>}
    {notice && <p role="status">{notice}</p>}
    {link?.connected ? <div className="product-dashboard-toolbar">
      <button type="button" className="admin-primary" disabled={busy} onClick={() => void run(async () => {
        await api(endpoint + "/open", { method: "POST", headers: { Authorization: "Bearer " + token } });
        clearCsrf();
        void navigate("/client");
      })}>Open client workspace</button>
      <button type="button" className="admin-secondary" disabled={busy} onClick={() => {
        if (!window.confirm("Disconnect this client workspace from your product dashboard?")) return;
        void run(async () => {
          setLink(await api<WorkspaceLink>(endpoint, { method: "DELETE", headers: { Authorization: "Bearer " + token } }));
          setNotice("Client workspace disconnected.");
        });
      }}>Disconnect workspace</button>
    </div> : link ? <form className="admin-form" onSubmit={connect} aria-busy={busy}>
      <p>Already have a client workspace? Confirm your client sign-in once to connect it to this dashboard.</p>
      <fieldset disabled={busy}>
        <label>Client email address<input name="email" type="email" autoComplete="username" maxLength={254} required /></label>
        <PasswordField label="Client password" name="password" />
        <button className="admin-primary">Connect workspace</button>
      </fieldset>
      <Link to="/contact">Contact Crystal Powers</Link>
    </form> : error ? <button className="admin-secondary" type="button" onClick={() => {
      setError(""); setRefresh(value => value + 1);
    }}>Retry workspace check</button> : <p role="status">Checking your workspace…</p>}
  </section>;
}
