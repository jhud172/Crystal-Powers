import { publicApiFailure, publicDataUnavailable } from "../../../../server/public-api";
import { getPublishedMediaKey, readPublishedImage } from "../../../../server/public-media";

export async function GET(_request: Request, { params }: { params: Promise<{ id: string }> }) {
  const id = (await params).id.toLowerCase();
  if (!/^[a-f0-9]{8}(?:-[a-f0-9]{4}){3}-[a-f0-9]{12}$/.test(id)) {
    return publicApiFailure(400, "Check the request reference, filters and input values, then try again.");
  }
  const key = await getPublishedMediaKey(id).catch(() => undefined);
  if (key === undefined) return publicDataUnavailable();
  if (!key) return publicApiFailure(404, "Image not found.");
  try {
    const image = await readPublishedImage(key);
    if (!image) return publicApiFailure(404, "Image not found.");
    return new Response(image, { headers: {
      "Content-Type": "image/jpeg",
      "Content-Disposition": 'inline; filename="project-image.jpg"',
      "Cache-Control": "no-store",
    } });
  } catch {
    return publicApiFailure(503, "Image storage is temporarily unavailable. Please try again.");
  }
}
