import { getPublishedProject } from "../../../../server/public-projects";
import { projectResponse, publicApiFailure, publicDataUnavailable } from "../../../../server/public-api";

export async function GET(_request: Request, { params }: { params: Promise<{ slug: string }> }) {
  try {
    const project = await getPublishedProject((await params).slug);
    return project ? projectResponse(project) : publicApiFailure(404, "Project not found.");
  } catch {
    return publicDataUnavailable();
  }
}
