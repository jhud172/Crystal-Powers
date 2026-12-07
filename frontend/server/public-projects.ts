import type { ProjectContent, PublicProject } from "../src/features/portfolio/projectApi";
import { database } from "./database";

type StoredProject = Omit<PublicProject, "content"> & { payload: string };
type Image = ProjectContent["gallery"][number];

const published = [
  'SELECT p.id, p.slug, p.featured, p.sort_order AS "sortOrder", r.payload',
  "FROM public.project p",
  "JOIN public.project_revision r ON r.project_id = p.id AND r.version = p.published_version",
  "WHERE p.archived = FALSE",
].join(" ");

function image(value: Image): Image {
  return { mediaId: value.mediaId, alt: value.alt };
}

function project({ payload, ...row }: StoredProject): PublicProject {
  const value: ProjectContent = JSON.parse(payload);
  // Match the public DTO projection, including historical revisions without screen slots.
  const { title, category, summary, overview, approach, outcome, liveUrl, technologies,
    displayDevice, coverMediaId, coverAlt, gallery, screens } = value;
  return {
    ...row,
    content: {
      title, category, summary, overview, approach, outcome, liveUrl, technologies, displayDevice,
      coverMediaId: coverMediaId ?? null, coverAlt, gallery: gallery.map(image),
      screens: screens ? {
        desktop: screens.desktop ? image(screens.desktop) : null,
        mobile: screens.mobile ? image(screens.mobile) : null,
      } : null,
    },
  };
}

export async function getPublishedProjects(): Promise<PublicProject[]> {
  const result = await database().query<StoredProject>(published + " ORDER BY p.sort_order, p.created_at DESC");
  return result.rows.map(project);
}

export async function getPublishedProject(slug: string): Promise<PublicProject | null> {
  if (slug.length > 120) return null;
  const result = await database().query<StoredProject>(published + " AND p.slug = $1", [slug]);
  return result.rows[0] ? project(result.rows[0]) : null;
}
