import { getPublishedProjects } from "../../../server/public-projects";
import { projectResponse, publicDataUnavailable } from "../../../server/public-api";

export async function GET() {
  try {
    return projectResponse(await getPublishedProjects());
  } catch {
    return publicDataUnavailable();
  }
}
