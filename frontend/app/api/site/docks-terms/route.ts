import { getDocksTerms } from "../../../../server/docks-terms";
import { privateCacheControl } from "../../../../server/public-api";

export function GET() {
  const body = getDocksTerms();
  return body ? Response.json({ body }, { headers: { "Cache-Control": "no-store" } })
    : new Response(null, { status: 404, headers: { "Cache-Control": privateCacheControl } });
}
