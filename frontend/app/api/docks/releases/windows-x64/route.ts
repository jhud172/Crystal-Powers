import { currentDocksWindowsRelease } from "../../../../../server/docks-release";

export function GET() {
  const release = currentDocksWindowsRelease();
  return Response.json(release ? { version: release.version, sha256: release.sha256 } : {}, {
    headers: { "Cache-Control": "no-store" },
  });
}
