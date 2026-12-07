"use client";

import dynamic from "next/dynamic";

const BrowserSite = dynamic(() => import("../../src/app/browser-site"), {
  ssr: false,
  loading: () => <p role="status">Loading Crystal Powers…</p>,
});

export function SitePreview() {
  return <div id="root"><BrowserSite /></div>;
}
