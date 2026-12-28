import { useEffect, useState } from "react";
import "./screenNotes.css";
import { ModelStage } from "../experience/ModelStage";
import { imageUrl, PublicProject } from "./projectApi";

// Tie observations to the two approved captures. A replacement screenshot needs
// fresh notes, even if the title or slug stays the same.
const notes: Record<string, { x: number; y: number; text: string }[]> = {
  "e1a9a956-e597-4f94-94d5-c9ab06803b71": [
    { x: 75, y: 6, text: "Returning visitors can check a date from the header without reading through the ceremony details again." },
    { x: 53, y: 42, text: "The darkened left side keeps the introduction legible while Clare stays in view on the right." },
    { x: 52, y: 76, text: "Two links sit side by side. Couples can explore wedding ceremonies or go straight to an availability enquiry." }
  ],
  "604af876-f99d-4fb6-9a67-c2d49ec450f3": [
    { x: 65, y: 5, text: "The menu folds away, leaving room for Clare’s name and the peacock mark." },
    { x: 88, y: 27, text: "The occasion and location come first, so a visitor can quickly check the service is local." },
    { x: 86, y: 62, text: "The two actions now stack, giving each a wide touch target. Checking availability still takes one tap." }
  ]
};

function ScreenNotes({ id, alt, phone }: { id: string; alt: string; phone: boolean }) {
  const [open, setOpen] = useState(false);
  const markers = notes[id];
  if (!Object.prototype.hasOwnProperty.call(notes, id)) return null;
  return <details className="screen-notes" onToggle={event => setOpen(event.currentTarget.open)}>
    <summary>Explore the {phone ? "phone" : "desktop"} design decisions</summary>
    {open && <div className="screen-notes-layout" data-phone={phone}>
      <div className="screen-notes-image"><img src={imageUrl(id)} alt={alt} />
        {markers.map((note, i) => <span key={i} aria-hidden="true" style={{ left: note.x + "%", top: note.y + "%" }}>{i + 1}</span>)}
      </div>
      <ol>{markers.map(note => <li key={note.text}>{note.text}</li>)}</ol>
    </div>}
  </details>;
}

export function ProjectDevicePreview({ project, preview = false, privateArea = "admin" }: { project: PublicProject; preview?: boolean; privateArea?: "admin" | "team" }) {
  const { content } = project;
  const [device, setDevice] = useState(content.displayDevice);
  useEffect(() => setDevice(content.displayDevice), [project.id, content.displayDevice]);
  const slot = device === "phone" ? content.screens?.mobile : content.screens?.desktop;
  const mediaId = slot?.mediaId ?? content.coverMediaId;
  const description = slot?.alt ?? content.coverAlt;
  // A legacy cover remains usable in its selected device; new switches need a suitable screenshot.
  const available = (kind: typeof device) => kind === content.displayDevice || (kind === "phone" ? !!content.screens?.mobile : !!content.screens?.desktop || content.displayDevice !== "phone");
  return <div className="project-device-preview">
    <div className="studio-device-tabs" role="group" aria-label="Choose project device">{(["laptop", "monitor", "phone"] as const).map(kind => <button type="button" key={kind} aria-pressed={device === kind} disabled={!available(kind)} onClick={() => setDevice(kind)}>{kind === "phone" ? "Mobile" : kind === "monitor" ? "Desktop" : "Laptop"}</button>)}</div>
    <p className="project-device-note">A real screenshot first. The interactive device view is optional.{!content.screens?.mobile && content.displayDevice !== "phone" ? " A separate mobile screenshot is not available for this project." : ""}</p>
    {!preview && project.slug === "clares-life-celebrations" && slot?.mediaId &&
      <ScreenNotes key={slot.mediaId} id={slot.mediaId} alt={slot.alt} phone={device === "phone"} />}
    <ModelStage model={device} image={mediaId ? imageUrl(mediaId, preview, privateArea) : undefined} imageAlt={description || "Project preview artwork"} title="Explore this project in 3D" className="studio-device-stage" />
  </div>;
}
