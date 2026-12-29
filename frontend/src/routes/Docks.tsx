import { useSiteTheme } from "../app/Layout";
import { useEffect, useRef, useState, type MouseEvent } from "react";
import { Link, useLocation, useNavigate } from "react-router-dom";
import { SectionSlider } from "../components/SectionSlider";
import { useExperience } from "../features/experience/ExperienceContext";
import { PrivacyLink } from "../features/privacy/PrivacyPublication";
import { usePageMetadata } from "../hooks/usePageMetadata";
import "../styles/pages/docks.css";

const releasePath = "/api/docks/releases/windows-x64";
const storeUrl = "https://apps.microsoft.com/detail/9N25MFFM8780";
const preview = "/renders/docks/overview.png";
type Release = { state: "loading" | "unlisted" | "error" } | { state: "available"; version: string; sha256: string };

function readRelease(data: unknown): Release {
  if (!data || typeof data !== "object" || Array.isArray(data)) return { state: "error" };
  if (!("version" in data)) return { state: "unlisted" };
  const { version } = data;
  if (typeof version !== "string" || !/^(0|[1-9][0-9]{0,4})\.(0|[1-9][0-9]{0,4})\.(0|[1-9][0-9]{0,4})\.0$/.test(version))
    return { state: "error" };
  const parts = version.split(".").map(Number);
  if (parts.some(part => part > 65535) || (parts[0] === 0 && parts[1] === 0)) return { state: "error" };
  const sha256 = "sha256" in data ? data.sha256 : undefined;
  if (typeof sha256 !== "string" || !/^[a-f0-9]{64}$/.test(sha256)) return { state: "error" };
  return { state: "available", version, sha256 };
}

function DocksActionIcon({ action }: { action: "download" | "sign-in" | "store" }) {
  return <span className="docks-action-icon" aria-hidden="true">
    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.55" strokeLinecap="round" strokeLinejoin="round" focusable="false">
      {action === "store" ? <path d="M14 4h6v6m0-6L10 14m0-9H5v14h14v-5" /> : action === "download" ? <>
        <path d="M4.5 14.5 7 12h1m11.5 2.5L17 12h-1M4.5 14.5l2.2 4.2h10.6l2.2-4.2h-3.8l-1.3 1.4H9.6l-1.3-1.4H4.5Z" />
        <path className="docks-icon-crystal" d="M12 2.6 16 5.4 12 11.4 8 5.4 12 2.6ZM12 2.8v8.3" />
      </> : <>
        <path d="M5.5 20.5h14V4.5H7.5v16m12-1.3 1.7 1.3" />
        <path className="docks-icon-door-light" d="M14 9.2h2.5m-1.1 3h2.4m-4 3h2.2" />
        <g className="docks-icon-door">
          <path d="M7.5 4.5h9.4v16H7.5" vectorEffect="non-scaling-stroke" />
          <circle cx="14.5" cy="12.5" r=".85" fill="currentColor" stroke="none" />
        </g>
      </>}
    </svg>
  </span>;
}

const guideIds = ["first-check", "device-checks", "docks-plans", "get-docks"] as const;
type GuideId = typeof guideIds[number];

function DocksGuideIcon({ section }: { section: GuideId }) {
  const paths: Record<GuideId, string> = {
    "first-check": "M12 3 19 7v9l-7 5-7-5V7l7-4Zm-3.5 9 2.4 2.4 4.7-5",
    "device-checks": "M3 7h18M3 12h4l2.5-4 3.7 8 2.5-4H21M3 17h18",
    "docks-plans": "m12 3 8 4.5-8 4.5-8-4.5L12 3ZM4 12l8 4.5 8-4.5M4 16.5l8 4.5 8-4.5",
    "get-docks": "m12 3 4 3-4 6-4-6 4-3ZM5 13h4l1.5 2h3l1.5-2h4l-2 6H7l-2-6Z"
  };
  return <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.55" strokeLinecap="round" strokeLinejoin="round" focusable="false">
    <path d={paths[section]} />
  </svg>;
}

export default function Docks() {
  const location = useLocation();
  const navigate = useNavigate();
  const { reducedMotion } = useExperience();
  const guide = useRef<HTMLDivElement>(null);
  const activeId = location.hash.slice(1);
  const initialAnchor = useRef(guideIds.some(id => id === activeId));
  useEffect(() => {
    if (!initialAnchor.current) return;
    const frame = requestAnimationFrame(() => guide.current?.scrollIntoView({ block: "start" }));
    return () => cancelAnimationFrame(frame);
  }, []);

  function selectGuide(id: string) {
    if (id !== activeId) void navigate({ hash: "#" + id, search: location.search }, { preventScrollReset: true });
  }

  function scrollToGuide(event: MouseEvent<HTMLAnchorElement>) {
    if (event.button !== 0 || event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return;
    guide.current?.focus({ preventScroll: true });
    guide.current?.scrollIntoView({ behavior: reducedMotion ? "instant" : "smooth", block: "start" });
  }

  const getDocks = { hash: "#get-docks", search: location.search };
  const plans = { hash: "#docks-plans", search: location.search };
  const [release, setRelease] = useState<Release>({ state: "loading" });
  const [attempt, setAttempt] = useState(0);
  const [termsAvailable, setTermsAvailable] = useState(false);
  usePageMetadata("Crystal Docks for Windows | Crystal Powers",
    "Check your Windows 11 PC, understand what Crystal Docks finds and review supported repairs.", "/projects/docks", preview);

  useEffect(() => {
    const controller = new AbortController();
    const timeout = window.setTimeout(() => {
      setRelease({ state: "error" });
      controller.abort();
    }, 8000);
    void fetch(releasePath, { signal: controller.signal, credentials: "omit", redirect: "error", cache: "no-store" })
      .then(response => {
        if (!response.ok) throw new Error("Release unavailable");
        return response.json() as Promise<unknown>;
      })
      .then(data => {
        if (!controller.signal.aborted) setRelease(readRelease(data));
      })
      .catch(() => {
        if (!controller.signal.aborted) setRelease({ state: "error" });
      })
      .finally(() => window.clearTimeout(timeout));
    return () => {
      window.clearTimeout(timeout);
      controller.abort();
    };
  }, [attempt]);

  useEffect(() => {
    const controller = new AbortController();
    void fetch("/api/site/docks-terms", { signal: controller.signal, credentials: "omit", cache: "no-store", redirect: "error" })
      .then(async response => {
        if (!response.ok) return;
        const terms = await response.json() as { body?: string };
        if (!controller.signal.aborted) setTermsAvailable(typeof terms?.body === "string" && Boolean(terms.body.trim()));
      })
      .catch(() => {
        if (!controller.signal.aborted) setTermsAvailable(false);
      });
    return () => controller.abort();
  }, []);

  return <article className="docks-page" aria-labelledby="docks-product-title">
    <section className="docks-hero">
      <div className="docks-hero-inner docks-width">
        <header className="docks-copy">
          <p className="docks-product-name"><img src="/branding/crystal-powers-liquid-mark.svg" alt="" width={20} height={24} /> Crystal Docks for Windows</p>
          <h1 id="docks-product-title">What’s slowing down your PC?</h1>
          <p className="docks-lede">Run a free check for memory use, storage space and Windows warnings. Compare saved checks to see what’s changed.</p>
          <div className="docks-actions">
            <a className="docks-primary" href={storeUrl} aria-description="Opens Microsoft Store">Get it from Microsoft Store <DocksActionIcon action="store" /></a>
            <Link className="docks-secondary" to={plans} onClick={scrollToGuide} preventScrollReset>Compare Free and Premium</Link>
          </div>
          <div className="docks-hero-note">
            <p>Install on Windows&nbsp;11 (x64), then use a free Crystal Powers account to run checks.</p>
            <Link className="docks-report-link docks-account-link" to="/account/dashboard/docks">Sign in <DocksActionIcon action="sign-in" /></Link>
          </div>
        </header>
        <DocksPreview />
      </div>
    </section>

    <section className="docks-benefits docks-width" aria-labelledby="docks-benefits-title">
      <h2 id="docks-benefits-title">Know what to check next.</h2>
      <div className="docks-benefit-grid">
        <div><DocksGuideIcon section="device-checks" /><h3>PC feels slower?</h3><p>Check processor and memory use and look back at earlier results to see what changed.</p></div>
        <div><DocksGuideIcon section="get-docks" /><h3>Running out of space?</h3><p>Find large folders and see what’s using your storage before deciding what to keep.</p></div>
        <div><DocksGuideIcon section="first-check" /><h3>Something stopped working?</h3><p>Find focused checks for Wi-Fi, Bluetooth, displays, microphones and cameras.</p></div>
      </div>
    </section>

    <div className="docks-guide docks-width" ref={guide} tabIndex={-1}>
      {guideIds.map(id => <span className="docks-guide-anchor" key={id} id={id} aria-hidden="true" />)}
      <SectionSlider label="Explore Crystal Docks" activeId={activeId} onChange={selectGuide} slides={[
        { id: "first-check", label: "First check", icon: <DocksGuideIcon section="first-check" />,
          content: <div className="docks-slide docks-split">
            <div>
              <h2>Run your first check</h2>
              <p className="docks-section-intro">See how your PC is doing and save a baseline to compare with later checks.</p>
            </div>
            <ol className="docks-steps">
              <li><h3>Install for Windows 11</h3><p>Open the Crystal Docks listing in Microsoft Store and choose Get.</p></li>
              <li><h3>Sign in to Crystal Docks</h3><p>Open Docks and sign in or create a Crystal Powers account. Use the nine-digit code from your email, then answer or skip the setup questions.</p></li>
              <li><h3>Check this PC</h3><p>Choose Check my device for quick readings or Run health check to choose what to inspect. Use Advanced view for findings, history and installed software.</p></li>
            </ol>
          </div> },
        { id: "device-checks", label: "What it checks", icon: <DocksGuideIcon section="device-checks" />,
          content: <div className="docks-slide docks-split">
            <div>
              <h2>Know what Windows sees</h2>
              <p className="docks-section-intro">Start with the essentials. Open the details when a result needs a closer look.</p>
            </div>
            <dl className="docks-measurements">
              <div><dt>Processor and memory</dt><dd>See processor activity and memory use when you run a check.</dd></div>
              <div><dt>Storage and drive health</dt><dd>See available space and drive warnings Windows reports.</dd></div>
              <div><dt>Findings and history</dt><dd>Review the findings from a check and compare with earlier results on this PC.</dd></div>
              <div><dt>Installed software and startup</dt><dd>Find the apps Windows reports, see what starts with the PC and review supported maintenance.</dd></div>
              <div><dt>Common problems</dt><dd>Find checks for slowdowns, crashes, Wi-Fi, Bluetooth, displays and call devices. Available readings depend on your PC and Windows permissions.</dd></div>
            </dl>
          </div> },
        { id: "docks-plans", label: "Free and Premium", icon: <DocksGuideIcon section="docks-plans" />,
          content: <div className="docks-slide docks-slide-plans">
            <h2>What’s included?</h2>
            <div className="docks-plan-grid">
              <div>
                <h3>Free diagnostics</h3>
                <p>Run device and health checks, compare results on your PC and find out which folders take up space.</p>
                <Link className="docks-secondary" to={getDocks} onClick={scrollToGuide} preventScrollReset>Get Docks for free <DocksActionIcon action="download" /></Link>
              </div>
              <div>
                <h3>Premium maintenance</h3>
                <p>Review and approve repairs supported by your app version. The first Store release can inspect startup and storage but cannot change them.</p>
                <Link className="docks-primary" to="/account/dashboard/billing">View Premium plans <DocksActionIcon action="sign-in" /></Link>
                <p className="docks-plan-note">Sign in to check current prices and availability for one device or a household of up to five devices.</p>
              </div>
            </div>
            <aside className="docks-privacy">
              <div><h3>Your history stays on your PC</h3><p>You can choose to share device summaries to see them online, or grant support access when you need help.</p></div>
              <PrivacyLink className="docks-report-link" />
            </aside>
          </div> },
        { id: "get-docks", label: "Download and sign in", icon: <DocksGuideIcon section="get-docks" />,
          content: <div className="docks-slide docks-split">
            <div>
              <h2>Get Docks for Windows</h2>
              <p className="docks-section-intro">Install the app to check this PC. If you already use Docks, sign in to manage your devices and reports.</p>
            </div>
            <div className="docks-download">
              <h3>Download for Windows</h3>
              <p className="docks-requirements">Available free from Microsoft Store for Windows 11 (x64). A free Crystal Powers account is required to use the app.</p>
              <div className="docks-actions">
                <a className="docks-primary" href={storeUrl} aria-description="Opens Microsoft Store">Get it from Microsoft Store <DocksActionIcon action="store" /></a>
                {release.state === "available" && <a className="docks-secondary" href={releasePath + "/" + release.version + "/download"}>Download MSIX {release.version} <DocksActionIcon action="download" /></a>}
                {release.state === "error" && <button className="docks-secondary" type="button" onClick={() => {
                  setRelease({ state: "loading" });
                  setAttempt(value => value + 1);
                }}>Retry direct-download check</button>}
                <Link className="docks-secondary" to="/account/dashboard/docks">Sign in with Crystal Powers <DocksActionIcon action="sign-in" /></Link>
              </div>
              <p role="status" className="docks-release">{{
                loading: "Checking for a direct installer…",
                unlisted: "No direct installer is listed. Use Microsoft Store to install Docks.",
                error: "We couldn’t check for a direct installer. You can still use Microsoft Store.",
                available: "A direct installer is also available."
              }[release.state]}</p>
              {release.state === "available" && <details className="docks-integrity">
                <summary>Verify the installer</summary>
                <p>Compare this SHA-256 checksum with the downloaded file before installing.</p>
                <code>{release.sha256}</code>
              </details>}
            </div>
          </div> },
      ]} />
    </div>

    <section className="docks-chapter docks-width docks-split" aria-labelledby="docks-help-title">
      <div><h2 id="docks-help-title">Before you get started.</h2><p className="docks-section-intro">Questions about the app, your account or a subscription?</p></div>
      <div className="docks-help">
        <details><summary>Do I need Premium to run a check?</summary><p>No. Device checks and local check history are available for free. Supported Premium repairs require active Premium access.</p></details>
        <details><summary>Do I have to share my reports?</summary><p>No. You can keep your check history on this PC. Sharing a device summary is optional.</p></details>
        <div className="docks-help-links"><Link className="docks-report-link" to="/docks/support">Get Crystal Docks support</Link>{termsAvailable && <Link className="docks-report-link" to="/projects/docks/terms">Read the Crystal Docks terms</Link>}</div>
      </div>
    </section>

    <section className="docks-close docks-width" aria-labelledby="docks-close-title">
      <div><h2 id="docks-close-title">Get to know this PC.</h2><p>Start with a free device check and save a result you can come back to.</p></div>
      <a className="docks-primary" href={storeUrl} aria-description="Opens Microsoft Store">Get it from Microsoft Store <DocksActionIcon action="store" /></a>
    </section>
  </article>;
}

const previewViews = {
  Overview: { title: "Device overview", rows: [["Drive health", "Windows didn’t provide a reading for this check."]] },
  Findings: { title: "Check findings", rows: [["What Windows reported", "Read the finding and what it means"], ["Suggested next step", "See which action you can review"]] },
  History: { title: "Check history", rows: [["Saved checks", "Open a previous check on this PC"], ["Compare results", "See what changed between two checks"]] },
  Software: { title: "Installed software", rows: [["Software inventory", "Find installed apps and their versions"], ["Supported maintenance", "Review available actions before you approve them"]] }
} as const;
type PreviewView = keyof typeof previewViews;

// These readings are from the approved app capture at /renders/docks/overview.png.
function PreviewReadings() {
  return <dl className="docks-readings">
    <div><dt>Processor use</dt><dd>12%<meter aria-hidden="true" value={12} max={100} /></dd></div>
    <div><dt>Memory use</dt><dd>48%<meter aria-hidden="true" value={48} max={100} /></dd></div>
    <div><dt>Space on C:</dt><dd>184 GB free</dd></div>
  </dl>;
}

function previewSlide(label: PreviewView) {
  const { title, rows } = previewViews[label];
  return {
    id: label,
    label,
    content: <div className="docks-monitor-view">
      <h2>{title}</h2>
      {label === "Overview" && <PreviewReadings />}
      <dl className="docks-preview-details">{rows.map(([name, description]) => <div key={name}><dt>{name}</dt><dd>{description}</dd></div>)}</dl>
    </div>
  };
}

const [overview, ...otherViews] = Object.keys(previewViews) as [PreviewView, ...PreviewView[]];
const previewSlides = [previewSlide(overview), ...otherViews.map(previewSlide)] as const;

function DocksPreview() {
  const [selected, setSelected] = useState<string>(overview);
  const { theme } = useSiteTheme();

  return <figure className="docks-preview" data-preview-theme={theme}>
    <div className="docks-monitor">
      <div className="docks-monitor-title"><img src="/branding/crystal-docks-mark.png" width="22" height="22" alt="" /><span>Crystal Docks</span><span className="docks-preview-label">App preview</span></div>
      <SectionSlider label="Explore Crystal Docks views" activeId={selected} onChange={setSelected} slides={previewSlides} />
    </div>
    <figcaption>Sample results from a saved check. This page can’t scan your PC. <a href={preview} className="docks-report-link">View the app screenshot</a></figcaption>
  </figure>;
}
