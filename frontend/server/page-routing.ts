import { cache } from "react";
import { getPublishedProject } from "./public-projects";
import { getDocksTerms } from "./docks-terms";

type PageDetails = {
  title: string;
  description: string;
  canonicalPath?: string;
  image?: string;
};

const defaultImage = "/renders/liquid-light/hero.png";
const docksPage = {
  title: "Crystal Docks for Windows | Crystal Powers",
  description: "Check your Windows 11 PC, understand what Crystal Docks finds and review supported repairs.",
  canonicalPath: "/projects/docks",
  image: "/renders/docks/overview.png",
};

const publicPages = new Map<string, PageDetails>([
  ["/", {
    title: "Crystal Powers | Websites, apps & digital experiences",
    description: "Independent design and development by James. Distinctive websites, apps and bespoke systems, thoughtfully built around your business.",
  }],
  ["/about", {
    title: "Meet James | Crystal Powers",
    description: "Meet James, founder of Crystal Powers, and explore his independent design and development studio.",
  }],
  ["/services", {
    title: "Websites, apps & bespoke systems | Crystal Powers",
    description: "Explore website packages, application development, custom digital systems and ongoing support from Crystal Powers.",
  }],
  ["/portfolio", {
    title: "Selected projects | Crystal Powers",
    description: "Explore published Crystal Powers projects and the decisions behind their design and development.",
  }],
  ["/support", {
    title: "Support & maintenance | Crystal Powers",
    description: "Help with website updates, fixes, maintenance and the next chapter after launch.",
  }],
  ["/contact", {
    title: "Start a project | Crystal Powers",
    description: "Tell James about your next website, app or digital project. Work directly with the founder of Crystal Powers.",
  }],
  ["/accessibility", {
    title: "Accessibility | Crystal Powers",
    description: "Use the Crystal Powers website with appearance choices, reduced effects, keyboard controls and a way to report access problems.",
  }],
  ["/docks", docksPage],
  ["/projects/docks", docksPage],
  ["/docks/support", {
    title: "Crystal Docks support | Crystal Powers",
    description: "Get help with the Windows app, your account or a Crystal Docks subscription.",
  }],
]);

const privateWorkspaces = new Map<string, PageDetails>([
  ["admin", { title: "Owner studio | Crystal Powers", description: "Private project management." }],
  ["client", { title: "Client workspace | Crystal Powers", description: "Private project progress and conversations." }],
  ["team", { title: "Team workspace | Crystal Powers", description: "Private team communication." }],
]);

const dashboardPages = new Set([
  "/account/dashboard",
  "/account/dashboard/docks",
  "/account/dashboard/hub",
  "/account/dashboard/billing",
  "/account/dashboard/account",
]);

const missingPage = {
  title: "Page not found | Crystal Powers",
  description: "This page is unavailable. Explore the studio, published work or contact James.",
};

const privacyStatus = "/api/site/privacy/status";

async function springPrivacyReady(): Promise<boolean> {
  const port = process.env.CRYSTAL_PREVIEW_API_PORT ?? "18084";
  if (!/^\d{1,5}$/.test(port) || Number(port) < 1024 || Number(port) > 65535) {
    throw new Error("Invalid local API bridge port.");
  }
  const response = await fetch("http://127.0.0.1:" + port + privacyStatus, {
    cache: "no-store",
    redirect: "error",
    signal: AbortSignal.timeout(5000),
  });
  if (response.status !== 200) throw new Error("Unable to check whether privacy information is published.");

  const payload: unknown = await response.json();
  if (!payload || typeof payload !== "object" || !("ready" in payload) || typeof payload.ready !== "boolean") {
    throw new Error("Privacy publication status is invalid.");
  }
  return payload.ready;
}

export function urlPath(segments: string[] | undefined): string {
  return "/" + (segments ?? []).map(encodeURIComponent).join("/");
}

// The cache lasts one render. Metadata and page status use the same publication result.
export const getPageDetails = cache(async (path: string): Promise<PageDetails | null> => {
  const resolvedPath = path === "/home" ? "/" : path;
  const publicPage = publicPages.get(resolvedPath);
  if (publicPage) return { ...publicPage, canonicalPath: publicPage.canonicalPath ?? resolvedPath };

  const parts = path.slice(1).split("/");
  const workspace = privateWorkspaces.get(parts[0]);
  if (workspace && parts.length <= 4 && parts.every(part => part && !part.includes("."))) return workspace;

  if (dashboardPages.has(path)) {
    return { title: "Product dashboard | Crystal Powers", description: "Private product settings and device reports." };
  }
  if (path === "/docks/reports") {
    return { title: "Crystal Docks reports | Crystal Powers", description: "Your private device reports." };
  }
  if (path === "/birthday/mission-vi") {
    return { title: "Mission VI | Crystal Powers", description: "A personal experience." };
  }
  if (path === "/privacy") {
    return await springPrivacyReady()
      ? { title: "Privacy & your data | Crystal Powers", description: "How Crystal Powers handles personal information, contact details and project communications." }
      : null;
  }
  if (path === "/projects/docks/terms") {
    return getDocksTerms()
      ? { title: "Crystal Docks terms | Crystal Powers", description: "Terms for the Crystal Docks website and account." }
      : null;
  }
  if (parts[0] === "portfolio" && parts.length === 2 && parts[1].length <= 120 && /^[a-z0-9]+(?:-[a-z0-9]+)*$/.test(parts[1])) {
    const project = await getPublishedProject(parts[1]);
    if (!project) return null;
    return {
      title: project.content.title + " | Crystal Powers",
      description: project.content.summary,
      image: project.content.coverMediaId
        ? "/api/media/" + encodeURIComponent(project.content.coverMediaId)
        : defaultImage,
    };
  }
  return null;
});

export function pageMetadata(page: PageDetails | null, path: string) {
  const details = page ?? missingPage;
  const publicUrl = new URL(process.env.PUBLIC_URL ?? "http://127.0.0.1:18085");
  const canonical = new URL(page?.canonicalPath ?? path, publicUrl).href;
  const image = new URL(page?.image ?? defaultImage, publicUrl).href;
  return {
    title: details.title,
    description: details.description,
    robots: { index: false, follow: false },
    alternates: { canonical },
    openGraph: { title: details.title, description: details.description, url: canonical, images: [image] },
    twitter: { card: "summary_large_image" as const, title: details.title, description: details.description, images: [image] },
  };
}
