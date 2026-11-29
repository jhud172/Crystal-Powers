import { useEffect, useState } from "react";
import { CopyButton } from "./CopyButton";

const imageTypes = ["image/jpeg", "image/png", "image/gif", "image/webp"];
const videoTypes = ["video/mp4", "video/webm", "video/quicktime"];
export const referenceTypes = [...imageTypes, ...videoTypes];

export function isReferenceImage(type: string) { return imageTypes.includes(type); }

export function formatReferenceSize(bytes: number) {
  return bytes >= 1024 * 1024 ? (bytes / (1024 * 1024)).toFixed(1) + " MB"
    : bytes >= 1024 ? Math.ceil(bytes / 1024) + " KB" : bytes + " B";
}

export function ReferenceFiles({ files, identity, onRemove }: {
  files: File[];
  identity: (file: File) => string | number;
  onRemove?: (file: File) => void;
}) {
  return <ul className="reference-files" aria-label="Reference files">
    {files.map(file => <li key={identity(file)}>
      <LocalPreview file={file} />
      <div className="reference-file-details">
        <strong>{file.name}</strong>
        <small>{formatReferenceSize(file.size)} · {file.type.split("/")[1].toUpperCase()}</small>
        {onRemove && <button type="button" className="studio-text-link"
          onClick={() => onRemove(file)} aria-label={"Remove " + file.name}>Remove</button>}
      </div>
    </li>)}
  </ul>;
}

function LocalPreview({ file }: { file: File }) {
  const [url, setUrl] = useState("");
  const [failed, setFailed] = useState(false);
  const image = isReferenceImage(file.type);
  useEffect(() => {
    if (!image && !videoTypes.includes(file.type)) return;
    const objectUrl = URL.createObjectURL(file);
    setUrl(objectUrl);
    return () => URL.revokeObjectURL(objectUrl);
  }, [file, image]);

  return <div className="reference-file-media">
    {failed || !url ? <span>{failed ? "Preview unavailable" : "Reference file"}</span>
      : image ? <img src={url} alt={"Preview of " + file.name} loading="lazy" decoding="async" onError={() => setFailed(true)} />
      : <video src={url} controls preload="none" aria-label={"Preview of " + file.name} onError={() => setFailed(true)} />}
  </div>;
}

export function CopyableReference({ value, label = "Request reference" }: { value: string; label?: string }) {
  return <div className="enquiry-request-reference">
    <p>{label} <code>{value}</code></p>
    <CopyButton value={value} label="Copy request reference" />
  </div>;
}
