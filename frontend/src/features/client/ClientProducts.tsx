import { useEffect, useState, type FormEvent } from "react";
import { Link } from "react-router-dom";
import { trustedStripeUrl } from "../../lib/stripeUrl";
import { OwnerError } from "../admin/OwnerError";
import { api, ApiError } from "../portfolio/projectApi";

type Product = { bill: string; title: string; category: string; status: string; ending: boolean; periodEnd: number | null };
type Incident = { id: string; openedAt: string; recoveredAt: string | null; seenAt: string | null };
type Dashboard = {
  products: Product[];
  monthlyPence: number | null;
  terms: string;
  checkoutAvailable: boolean;
  entitled: boolean;
  bill: string | null;
  site: { fixture: string; challenge: string; status: string; verifiedAt: string | null; incidents: Incident[] } | null;
};

const endpoint = "/api/client/products";
const formatMoney = new Intl.NumberFormat("en-GB", { style: "currency", currency: "GBP" });
const formatDate = new Intl.DateTimeFormat("en-GB", { dateStyle: "medium", timeStyle: "short", timeZone: "Europe/London" });
const labels: Record<string, string> = {
  UNVERIFIED: "Awaiting site verification", PENDING: "Awaiting first check", PAUSED: "Checks paused",
  HEALTHY: "Synthetic delivery confirmed", DELIVERY_FAILED: "Synthetic delivery failed",
};

export function ClientProducts({ onExpired }: { onExpired: () => void }) {
  const [data, setData] = useState<Dashboard | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  useEffect(() => {
    const controller = new AbortController();
    void api<Dashboard>(endpoint, { signal: controller.signal }).then(setData).catch((failure: Error) => {
      if (controller.signal.aborted) return;
      if (failure instanceof ApiError && failure.status === 401) onExpired();
      else setError(failure.message);
    });
    return () => controller.abort();
  }, [onExpired]);

  async function action(run?: () => Promise<unknown>) {
    if (busy) return;
    setBusy(true);
    setError("");
    try {
      await run?.();
      setData(await api<Dashboard>(endpoint));
    } catch (failure) {
      if (failure instanceof ApiError && failure.status === 401) onExpired();
      else setError((failure as Error).message);
    } finally {
      setBusy(false);
    }
  }
  function post(path: string, payload: object = {}) {
    return api<{ url?: string }>(path, { method: "POST", body: JSON.stringify(payload) });
  }
  async function stripe(path: string, kind: "checkout" | "portal", payload?: object) {
    const result = await post(path, payload);
    const url = trustedStripeUrl(result.url, kind);
    if (!url) throw new Error("Stripe did not return a usable link.");
    window.location.assign(url);
  }
  function setup(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const fields = new FormData(event.currentTarget);
    void action(() => post(endpoint + "/site", { fixture: fields.get("fixture"), authorised: fields.has("authorised") }));
  }
  const latestTrace = data?.products.find(product => product.bill === data.bill);

  return <section className="admin-studio studio-section">
    <h1>Products &amp; Services</h1>
    <Link to="/client">Back to client workspace</Link>
    <OwnerError message={error} />
    <button className="admin-secondary" disabled={busy} onClick={() => void action()}>Refresh status</button>
    {data && <>
      <h2>Your purchases and subscriptions</h2>
      {data.products.length === 0 ? <p>No confirmed purchases or subscriptions yet.</p> : <ul>
        {data.products.map(product => <li key={product.bill}><strong>{product.title}</strong> · {product.category} · {product.status.replace(/_/g, " ").toLowerCase()}
          {product.ending && product.periodEnd && <> · ends {formatDate.format(product.periodEnd * 1000)}</>}
        </li>)}
      </ul>}
      <h2>EnquiryTrace</h2>
      {data.monthlyPence !== null && !data.checkoutAvailable && <p>Stripe sandbox checkout is unavailable in this preview.</p>}
      {data.checkoutAvailable && data.monthlyPence !== null && (!latestTrace || ["canceled", "incomplete_expired"].includes(latestTrace.status)) && <form className="admin-form" onSubmit={event => {
        event.preventDefault();
        const acceptedTerms = new FormData(event.currentTarget).has("accept");
        void action(() => stripe(endpoint + "/checkout", "checkout", { confirmedPence: data.monthlyPence, acceptedTerms }));
      }}>
        <p>{formatMoney.format(data.monthlyPence / 100)} per month. {data.terms}</p>
        <label><input type="checkbox" name="accept" required /> I accept the monthly sandbox subscription terms.</label>
        <button disabled={busy} className="admin-primary">Continue to Stripe sandbox</button>
      </form>}
      {latestTrace && <button className="admin-secondary" disabled={busy} onClick={() => void action(() =>
        stripe(`/api/client/billing/${latestTrace.bill}/portal`, "portal"))}>Manage or cancel in Stripe</button>}
      {data.entitled && !data.site && <form className="admin-form" onSubmit={setup}>
        <h3>Set up your monitored fixture</h3>
        <label>Fixture identifier<input name="fixture" required pattern="[a-z0-9](?:[a-z0-9]|-){0,47}" maxLength={48} /></label>
        <label><input type="checkbox" name="authorised" required /> I control this fixture and authorise synthetic delivery checks.</label>
        <button disabled={busy} className="admin-primary">Request site verification</button>
      </form>}
      {data.site && <>
        <h3>Monitored fixture</h3>
        <p>{data.site.fixture} · {data.entitled ? labels[data.site.status] : "Checks inactive"}</p>
        {!data.site.verifiedAt && data.entitled && <form className="admin-form" onSubmit={event => {
          event.preventDefault();
          const authorised = new FormData(event.currentTarget).has("authorised");
          void action(() => post(endpoint + "/site/verify", { authorised }));
        }}>
          <p>Serve a 204 response with the following <code>EnquiryTrace-Challenge</code> header at <code>/{data.site.fixture}/.well-known/enquirytrace</code>.</p>
          <p><code>{data.site.challenge}</code></p>
          <label><input type="checkbox" name="authorised" required /> I authorise scheduled synthetic checks on this fixture.</label>
          <button disabled={busy} className="admin-primary">Verify and start checks</button>
        </form>}
        {data.site.verifiedAt && <button className="admin-secondary" disabled={busy} onClick={() =>
          void action(() => post(endpoint + "/site/pause"))}>Pause checks</button>}
        <h3>Alerts and incident history</h3>
        {data.site.incidents.length === 0 ? <p>No delivery incidents recorded.</p> : <ul>{data.site.incidents.map(incident =>
          <li key={incident.id}>{!incident.seenAt && <strong>New alert · </strong>}Failed {formatDate.format(new Date(incident.openedAt))}
            {incident.recoveredAt && <> · recovered {formatDate.format(new Date(incident.recoveredAt))}</>}
            {!incident.seenAt && <button className="admin-text-button" disabled={busy} onClick={() =>
              void action(() => post(endpoint + "/site/alerts/" + incident.id + "/dismiss"))}>Mark as read</button>}
          </li>)}</ul>}
      </>}
    </>}
  </section>;
}
