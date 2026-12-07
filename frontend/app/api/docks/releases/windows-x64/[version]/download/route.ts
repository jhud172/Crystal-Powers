import { currentDocksWindowsRelease } from "../../../../../../../server/docks-release";

export async function GET(_request: Request, context: { params: Promise<{ version: string }> }) {
  const { version } = await context.params;
  const release = currentDocksWindowsRelease();
  const headers = new Headers({ "Cache-Control": "no-store" });
  if (release?.version !== version) return new Response(null, { status: 404, headers });

  headers.set("Location", release.asset);
  return new Response(null, { status: 302, headers });
}
