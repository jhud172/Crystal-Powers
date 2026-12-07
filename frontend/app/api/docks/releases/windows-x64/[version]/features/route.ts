import { getDocksFeaturePolicy, validDocksVersion } from "../../../../../../../server/docks-feature-policy";

const headers = { "Cache-Control": "no-store" };

export async function GET(_request: Request, { params }: { params: Promise<{ version: string }> }) {
  const { version } = await params;
  if (!validDocksVersion(version)) {
    return Response.json({ message: "Enter a valid Windows package version." }, { status: 400, headers });
  }
  try {
    return Response.json(await getDocksFeaturePolicy(version), { headers });
  } catch {
    return Response.json({ message: "Feature policy is temporarily unavailable." }, { status: 503, headers });
  }
}
