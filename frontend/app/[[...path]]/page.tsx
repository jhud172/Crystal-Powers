import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { getPageDetails, pageMetadata, urlPath } from "../../server/page-routing";
import { SitePreview } from "./site-preview";

type PageProps = { params: Promise<{ path?: string[] }> };

// Publication and authorisation remain request-time checks during the migration.
export const dynamic = "force-dynamic";

export async function generateMetadata({ params }: PageProps): Promise<Metadata> {
  const path = urlPath((await params).path);
  return pageMetadata(await getPageDetails(path), path);
}

export default async function SitePage({ params }: PageProps) {
  const path = urlPath((await params).path);
  if (!await getPageDetails(path)) notFound();
  return <SitePreview />;
}
