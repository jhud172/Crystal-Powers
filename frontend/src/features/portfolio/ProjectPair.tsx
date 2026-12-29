import { ProjectArtwork } from "./ProjectArtwork";
import { imageUrl, type ProjectContent } from "./projectApi";
import "./projectPair.css";

/** Both images are published project media. Never crop a desktop capture into a pretend phone layout. */
export function hasScreenPair(content: ProjectContent) {
  const { desktop, mobile } = content.screens ?? {};
  return !!(desktop?.mediaId && mobile?.mediaId && mobile.mediaId !== desktop.mediaId);
}

export function ProjectPair({ content, eager = false }: { content: ProjectContent; eager?: boolean }) {
  const { desktop, mobile } = content.screens ?? {};
  const image = desktop?.mediaId || content.coverMediaId;
  return <div className="project-pair" data-paired={hasScreenPair(content)}>
    <div className="pair-wide">
      <ProjectArtwork src={image ? imageUrl(image) : undefined} alt={desktop?.alt || content.coverAlt} loading={eager ? "eager" : "lazy"} />
    </div>
    {mobile && hasScreenPair(content) && <div className="pair-phone">
      <ProjectArtwork src={imageUrl(mobile.mediaId)} alt={mobile.alt} loading={eager ? "eager" : "lazy"} />
    </div>}
  </div>;
}
