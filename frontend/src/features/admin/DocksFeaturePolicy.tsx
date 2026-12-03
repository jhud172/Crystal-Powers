import { useEffect, useRef, useState } from "react";
import { api, ApiError } from "../portfolio/projectApi";
import { OwnerError } from "./OwnerError";
import "../../styles/pages/docks-feature-policy.css";

type Feature = { id: number; title: string; group: string; description: string; enabled: boolean; experimental: boolean };
type Snapshot = { version: string; revision: number; features: Feature[] };
type Filter = "all" | "experimental" | "off";
const endpoint = "/api/admin/docks/feature-policy/";

export function DocksFeaturePolicy({ listedVersion, onSessionExpired }: {
  listedVersion: string | null; onSessionExpired: () => void;
}) {
  const [version, setVersion] = useState(listedVersion ?? "1.0.0.0");
  const [target, setTarget] = useState(version);
  const [attempt, setAttempt] = useState(0);
  const [snapshot, setSnapshot] = useState<Snapshot | null>(null);
  const [draft, setDraft] = useState<Feature[]>([]);
  const [filter, setFilter] = useState<Filter>("all");
  const [search, setSearch] = useState("");
  const [saving, setSaving] = useState(false);
  const [message, setMessage] = useState("");
  const [error, setError] = useState("");
  const sessionExpired = useRef(onSessionExpired);
  sessionExpired.current = onSessionExpired;
  const dirty = draft.filter((row, index) => {
    const original = snapshot?.features[index];
    return original && (row.enabled !== original.enabled || row.experimental !== original.experimental);
  }).length;
  const keyword = search.trim().toLocaleLowerCase("en-GB");
  const matches = draft.filter(row => (filter === "all" || (filter === "experimental" ? row.experimental : !row.enabled))
    && (!keyword || (row.id + " " + row.title + " " + row.group + " " + row.description).toLocaleLowerCase("en-GB").includes(keyword)));

  useEffect(() => {
    const controller = new AbortController();
    setSnapshot(null);
    setDraft([]);
    setMessage("");
    setError("");
    void api<Snapshot>(endpoint + encodeURIComponent(target), { signal: controller.signal }).then(result => {
      if (controller.signal.aborted) return;
      setSnapshot(result);
      setDraft(result.features);
    }).catch(failure => {
      if (controller.signal.aborted) return;
      if (failure instanceof ApiError && failure.status === 401) sessionExpired.current();
      setError(failure instanceof Error ? failure.message : "Could not load feature controls.");
    });
    return () => controller.abort();
  }, [target, attempt]);

  async function save() {
    if (!snapshot || !dirty || saving) return;
    setSaving(true);
    setError("");
    setMessage("");
    try {
      const result = await api<Snapshot>(endpoint + encodeURIComponent(snapshot.version), {
        method: "PUT",
        body: JSON.stringify({ revision: snapshot.revision, features: draft.map(({ id, enabled, experimental }) => ({ id, enabled, experimental })) })
      });
      setSnapshot(result);
      setDraft(result.features);
      setMessage("Feature controls saved for " + result.version + ".");
    } catch (failure) {
      if (failure instanceof ApiError && failure.status === 401) sessionExpired.current();
      setError(failure instanceof Error ? failure.message : "Could not save feature controls.");
    } finally { setSaving(false); }
  }

  function change(id: number, field: "enabled" | "experimental", value: boolean) {
    setDraft(rows => rows.map(row => row.id === id ? { ...row, [field]: value } : row));
    setMessage("");
  }

  return <section className="docks-policy" aria-labelledby="docks-policy-heading">
    <header>
      <h3 id="docks-policy-heading">Windows feature controls</h3>
      <p>Choose the exact package version. Enabled controls availability. Experimental shows a caution in Docks. Each version starts with its own defaults.</p>
    </header>
    <form className="docks-policy-version" onSubmit={event => {
      event.preventDefault();
      if (!dirty && !saving) {
        setTarget(version.trim());
        setAttempt(value => value + 1);
      }
    }}>
      <label>Windows package version<input value={version} onChange={event => setVersion(event.target.value)}
        pattern="[0-9]{1,5}[.][0-9]{1,5}[.][0-9]{1,5}[.]0" maxLength={23} required placeholder="1.0.0.0" /></label>
      <button type="submit" className="admin-secondary" disabled={!!dirty || saving}>Load version</button>
    </form>
    <OwnerError message={error} />
    {message && <p role="status">{message}</p>}
    {!snapshot && !error && <p role="status">Loading feature controls…</p>}
    {snapshot && <>
      <div className="docks-policy-summary">
        <strong>Version {snapshot.version}</strong>
        <span>{draft.filter(row => row.enabled).length} enabled</span>
        <span>{draft.filter(row => row.experimental).length} experimental</span>
      </div>
      <div className="docks-policy-filter">
        <label>Search features<input type="search" placeholder="Find by name, group or feature number" value={search} onChange={event => setSearch(event.target.value)} /></label>
        <label>Show<select value={filter} onChange={event => setFilter(event.target.value as Filter)}>
          <option value="all">All features</option><option value="experimental">Experimental</option><option value="off">Disabled</option>
        </select></label>
      </div>
      <div className="docks-policy-save">
        <span role="status">{dirty ? `${dirty} ${dirty === 1 ? "feature has" : "features have"} unsaved changes` : `${matches.length} of ${draft.length} features`}</span>
        <button type="button" className="admin-secondary" disabled={!dirty || saving} onClick={() => { setDraft(snapshot.features); setError(""); }}>Discard changes</button>
        <button type="button" disabled={!dirty || saving} onClick={() => void save()}>{saving ? "Saving…" : "Save feature controls"}</button>
      </div>
      {!matches.length && <p role="status">No matching features.</p>}
      <ul className="docks-policy-list">
        {matches.map(row => <li key={row.id} data-off={!row.enabled}>
          <div>
            <small>{row.group} · Feature {row.id}</small>
            <strong>{row.title}</strong>
            <p>{row.description}</p>
          </div>
          <div className="docks-policy-switches">
            <label><input type="checkbox" role="switch" aria-label={row.title + " enabled"} checked={row.enabled} disabled={saving}
              onChange={event => change(row.id, "enabled", event.target.checked)} /><span className="docks-policy-track" aria-hidden="true"/><span>Enabled</span></label>
            <label data-experimental><input type="checkbox" role="switch" aria-label={row.title + " experimental"} checked={row.experimental} disabled={saving}
              onChange={event => change(row.id, "experimental", event.target.checked)} /><span className="docks-policy-track" aria-hidden="true"/><span>Experimental</span></label>
          </div>
        </li>)}
      </ul>
    </>}
  </section>;
}
