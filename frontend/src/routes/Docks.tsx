import { useSiteTheme } from "../app/Layout";
import { useEffect, useRef, useState } from "react";
import { Link, useLocation, useNavigate } from "react-router-dom";
import { SectionSlider } from "../components/SectionSlider";
import { useExperience } from "../features/experience/ExperienceContext";
import { PrivacyLink } from "../features/privacy/PrivacyPublication";
import { usePageMetadata } from "../hooks/usePageMetadata";
import { EnquiryForm } from "../features/contact/EnquiryForm";
import { EnquiryProvider } from "../features/contact/EnquiryContext";
import "../styles/pages/docks.css";

const releasePath = "/api/docks/releases/windows-x64";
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

function DocksActionIcon({ action }: { action: "download" | "sign-in" }) {
  return <span className="docks-action-icon" aria-hidden="true">
    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.55" strokeLinecap="round" strokeLinejoin="round" focusable="false">
      {action === "download" ? <>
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

  const [release, setRelease] = useState<Release>({ state: "loading" });
  const [attempt, setAttempt] = useState(0);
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

  return <article className="docks-page" aria-labelledby="docks-product-title">
    <section className="docks-hero">
      <div className="docks-hero-inner docks-width">
        <header className="docks-copy">
          <p className="docks-product-name"><img src="/branding/crystal-powers-liquid-mark.svg" alt="" width={20} height={24} /> Crystal Docks for Windows</p>
          <h1 id="docks-product-title">Know what’s happening on your PC.</h1>
          <p className="docks-lede">Check performance, storage and drive health in one place. See what Windows reports and decide what to do next.</p>
          <div className="docks-actions">
            <Link className="docks-primary" to={{ hash: "#get-docks", search: location.search }} preventScrollReset
              onClick={event => {
                if (event.button === 0 && !event.metaKey && !event.ctrlKey && !event.shiftKey && !event.altKey) {
                  guide.current?.focus({ preventScroll: true });
                  guide.current?.scrollIntoView({ behavior: reducedMotion ? "instant" : "smooth", block: "start" });
                }
              }}>Get Crystal Docks <DocksActionIcon action="download" /></Link>
            <Link className="docks-secondary" to="/account/dashboard/docks">Sign in <DocksActionIcon action="sign-in" /></Link>
          </div>
        </header>
        <DocksPreview />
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
              <li><h3>Install for Windows 11</h3><p>Download the Windows x64 installer when it’s available, then follow the Windows installation prompts.</p></li>
              <li><h3>Sign in to Crystal Docks</h3><p>Open Docks and sign in with your Crystal Powers account. You can also sign in on the website to manage enrolled devices and shared reports.</p></li>
              <li><h3>Check this PC</h3><p>Run a device check, then open your overview. Use Advanced view when you want to see findings, saved checks or installed software.</p></li>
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
              <div><dt>Installed software</dt><dd>Open Advanced view to look through the software Docks found.</dd></div>
            </dl>
          </div> },
        { id: "docks-plans", label: "Free and Premium", icon: <DocksGuideIcon section="docks-plans" />,
          content: <div className="docks-slide docks-slide-plans">
            <h2>Choose the right level of care</h2>
            <div className="docks-plan-grid">
              <div><h3>Free checks</h3><p>Run device checks, review the results and keep a history on your PC.</p></div>
              <div><h3>Premium maintenance</h3><p>Review supported repairs before approving them. Crystal Docks checks your Premium access online when you run a repair.</p></div>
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
              <p className="docks-requirements">The download is open to everyone with Windows 11 (x64). Sign in with your Crystal Powers account to use the app.</p>
              <p className="docks-release" role="status">
                {release.state === "loading" && "Checking download availability…"}
                {release.state === "unlisted" && "The public download is not available yet."}
                {release.state === "error" && "Couldn’t check download availability. Try again in a moment."}
                {release.state === "available" && ("Signed installer · Version " + release.version)}
              </p>
              <div className="docks-actions">
                {release.state === "available" && <a className="docks-primary" href={releasePath + "/" + release.version + "/download"}>Download for Windows <DocksActionIcon action="download" /></a>}
                {release.state === "error" && <button className="docks-secondary" type="button" onClick={() => {
                  setRelease({ state: "loading" });
                  setAttempt(value => value + 1);
                }}>Check again</button>}
                <Link className={release.state === "available" ? "docks-secondary" : "docks-primary"} to="/account/dashboard/docks">Sign in with Crystal Powers <DocksActionIcon action="sign-in" /></Link>
              </div>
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
        <div className="docks-help-links"><Link className="docks-report-link" to="/docks/support">Get Crystal Docks support</Link><Link className="docks-report-link" to="/projects/docks/terms">Read the Crystal Docks terms</Link></div>
      </div>
    </section>
  </article>;
}

const previewViews = {
  Overview: { title: "Device overview", rows: [["Processor and memory", "Review use during a check"], ["Storage", "See space available on this PC"], ["Drive health", "Review warnings reported by Windows"]] },
  Findings: { title: "Check findings", rows: [["What Windows reported", "Read the finding and what it means"], ["Suggested next step", "See which action you can review"]] },
  History: { title: "Check history", rows: [["Saved checks", "Open a previous check on this PC"], ["Compare results", "See what changed between two checks"]] },
  Software: { title: "Installed software", rows: [["Software inventory", "Find installed apps and their versions"], ["Supported maintenance", "Review available actions before you approve them"]] }
} as const;
type PreviewView = keyof typeof previewViews;

function previewSlide(label: PreviewView) {
  const { title, rows } = previewViews[label];
  return {
    id: label,
    label,
    content: <div className="docks-monitor-view">
      <h2>{title}</h2>
      <dl>{rows.map(([name, description]) => <div key={name}><dt>{name}</dt><dd>{description}</dd></div>)}</dl>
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
      <div className="docks-monitor-title"><span className="docks-monitor-mark" aria-hidden="true"><i /><i /><i /></span><span>Crystal Docks</span></div>
      <SectionSlider label="Explore Crystal Docks views" activeId={selected} onChange={setSelected} slides={previewSlides} />
    </div>
    <figcaption>Explore what you’ll see in Crystal Docks.</figcaption>
  </figure>;
}

export function DocksSupport() {
  usePageMetadata("Crystal Docks support | Crystal Powers",
    "Get help with the Windows app, your account or a Crystal Docks subscription.", "/docks/support", preview);
  return <section className="studio-section enquiry-page" aria-labelledby="docks-support-title">
    <h1 id="docks-support-title">Crystal Docks support</h1>
    <p>Get help with the Windows app, your account or a subscription. You can send a request without signing in.</p>
    <p>If you chose to share a diagnostic log or device summary, you can include its support reference. Keep passwords and sign-in codes out of the request.</p>
    <p><Link to="/projects/docks">About Crystal Docks</Link>{" · "}<Link to="/account/dashboard/docks">Manage reports and access</Link></p>
    <EnquiryProvider startingIntent="support"><EnquiryForm docksSupport /></EnquiryProvider>
  </section>;
}
