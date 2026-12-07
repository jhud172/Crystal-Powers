import { useEffect, useState, type FormEvent, type ReactNode } from "react";
import { Link, useNavigate } from "react-router-dom";
import { PasswordField } from "../admin/PasswordField";
import { api, clearCsrf } from "../portfolio/projectApi";

import { workspaceRole, type WorkspaceAccess } from "./useWorkspaceAccess";

const areas = [
  { id: "powers", name: "Overview", route: "/account/dashboard" },
  { id: "docks", name: "Crystal Docks", route: "/account/dashboard/docks" },
  { id: "billing", name: "Billing", route: "/account/dashboard/billing" },
  { id: "account", name: "Account", route: "/account/dashboard/account" }
] as const;

export type DashboardArea = typeof areas[number]["id"] | "hub";
type WorkspaceLink = { connected: boolean; products?: readonly { id: string }[] };
type DashboardProduct = {
  id: "docks" | "powers"; name: string; role: string; description: string;
  route?: string; action?: string; ownerStudio?: boolean; linkedClient?: boolean;
};

function dashboardProducts(member: boolean, access: WorkspaceAccess | null, link: WorkspaceLink | null): DashboardProduct[] {
  const products: DashboardProduct[] = [];
  // Older servers omit products. The existing verified Docks session remains the fallback.
  if (member && (!Array.isArray(link?.products) || link.products.some(product => product?.id === "docks"))) {
    products.push({ id: "docks", name: "Crystal Docks", role: "Product account",
      description: "Manage your devices, reports and support access.", route: "/account/dashboard/docks", action: "Open Docks" });
  }
  if (access) {
    products.push({ id: "powers", name: "Crystal Powers", role: workspaceRole(access) + " workspace",
      description: access.kind === "client" ? "Follow your projects, files and conversations with Crystal Powers."
        : "Open your team workspace with your current role and permissions.",
      route: access.kind === "client" ? "/client" : "/team",
      action: access.kind === "client" ? "Open client workspace" : "Open team workspace",
      ownerStudio: access.kind === "team" && access.role === "OWNER" });
  } else if (member && link?.connected) {
    products.push({ id: "powers", name: "Crystal Powers", role: "Connected client workspace", description: "", linkedClient: true });
  }
  return products;
}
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
  const [error, setError] = useState(false);
  return <label className="product-dashboard-preference">Start page on this browser
    <select defaultValue={options.find(item => item.route === dashboardStart(scope, member, access))?.id ?? "powers"} onChange={event => {
      try {
        localStorage.setItem("crystal_dashboard_start:" + scope, event.currentTarget.value);
        setError(false);
      } catch { setError(true); }
    }}>
      {options.map(item => <option key={item.id} value={item.id}>{item.name}</option>)}
    </select>
    {error && <small role="status">Your browser could not save the start page.</small>}
  </label>;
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
  const productLink = useProductLink(token);
  const products = dashboardProducts(Boolean(token), access, productLink.link);
  return <div className="product-dashboard-overview">
    <section className="product-dashboard-panel" aria-labelledby="dashboard-overview-title">
      <h2 id="dashboard-overview-title">{access ? "Welcome, " + access.displayName : "Your overview"}</h2>
      <p>Open your products and workspaces, and manage your account from here.</p>
      <nav className="product-dashboard-products" aria-labelledby="dashboard-products-title">
        <h3 id="dashboard-products-title">Your products</h3>
        <ul className="product-dashboard-product-list">
          {products.map(product => <li key={product.id} className="product-dashboard-product" data-product-id={product.id}>
            {product.linkedClient && token ? <ClientWorkspacePanel token={token} resource={productLink} compact /> : <>
              <p className="product-dashboard-product-role">{product.role}</p>
              <h4>{product.name}</h4>
              <p>{product.description}</p>
              <div className="product-dashboard-product-actions">
                {product.route && <Link className="studio-button" to={product.route}>{product.action}</Link>}
                {product.ownerStudio && <Link to="/admin">Open owner studio</Link>}
              </div>
            </>}
          </li>)}
        </ul>
      </nav>
      {token && productLink.link && products.length === 0 && <p role="status">No connected products are available. Check your connections in account settings.</p>}
      {!token && <p><Link to="/account/dashboard/docks">Sign in to use Crystal Docks</Link></p>}
      {token && productLink.error && <p role="status">Your connected products could not be checked. <button className="admin-secondary" type="button" onClick={productLink.retry}>Check products again</button></p>}
      {token && !access && !productLink.link && !productLink.error && <p role="status">Checking your connected products…</p>}
      <div className="product-dashboard-account-links" aria-label="Dashboard management">
        {(token || hasWorkspaceBilling(access)) && <Link to="/account/dashboard/billing">Billing</Link>}
        <Link to="/account/dashboard/account">Account settings</Link>
      </div>
    </section>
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

function useProductLink(token?: string) {
  const [result, setResult] = useState<{ token: string; value: WorkspaceLink } | null>(null);
  const [refresh, setRefresh] = useState(0);
  const [failure, setFailure] = useState<{ token: string; message: string } | null>(null);
  const link = result && result.token === token ? result.value : null;
  const error = failure && failure.token === token ? failure.message : "";
  function setLink(value: WorkspaceLink) { if (token) setResult({ token, value }); }
  function setError(message: string) { setFailure(token && message ? { token, message } : null); }
  function retry() { setError(""); setRefresh(value => value + 1); }
  useEffect(() => {
    if (!token) return;
    const controller = new AbortController();
    void api<WorkspaceLink>(endpoint, {
      headers: { Authorization: "Bearer " + token }, signal: controller.signal,
    }).then(value => { if (!controller.signal.aborted) setResult({ token, value }); }).catch(failure => {
      if (!controller.signal.aborted) setFailure({ token, message: (failure as Error).message });
    });
    return () => controller.abort();
  }, [token, refresh]);
  return { link, error, setLink, setError, retry };
}

type ProductLinkResource = ReturnType<typeof useProductLink>;
function ClientWorkspaceLink({ token }: { token: string }) {
  const resource = useProductLink(token);
  return <ClientWorkspacePanel token={token} resource={resource} />;
}

function ClientWorkspacePanel({ token, resource, compact = false }: {
  token: string; resource: ProductLinkResource; compact?: boolean;
}) {
  const navigate = useNavigate();
  const { link, error, setLink, setError } = resource;
  const [busy, setBusy] = useState(false);
  const [notice, setNotice] = useState("");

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

  return <section className={compact ? "product-dashboard-product-content" : "product-dashboard-panel"} aria-labelledby="powers-title">
    {compact ? <><p className="product-dashboard-product-role">Connected client workspace</p><h4 id="powers-title">Crystal Powers</h4></>
      : <h2 id="powers-title">Client workspace</h2>}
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
      resource.retry();
    }}>Retry workspace check</button> : <p role="status">Checking your workspace…</p>}
  </section>;
}
