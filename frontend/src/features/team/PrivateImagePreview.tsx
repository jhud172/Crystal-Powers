import { useEffect, useState } from "react";

export function PrivateImagePreview({ href, filename, contentType }: {
  href: string; filename: string; contentType: string;
}) {
  const [opened, setOpened] = useState(false);
  const [url, setUrl] = useState("");
  const [failed, setFailed] = useState(false);

  useEffect(() => {
    if (!opened) return;
    const controller = new AbortController();
    let objectUrl = "";
    async function load() {
      try {
        const response = await fetch(href, { signal: controller.signal, cache: "no-store" });
        if (!response.ok || response.headers.get("Content-Type") !== "application/octet-stream") throw new Error();
        const blob = await response.blob();
        if (controller.signal.aborted) return;
        objectUrl = URL.createObjectURL(blob.slice(0, blob.size, contentType));
        setUrl(objectUrl);
      } catch {
        if (!controller.signal.aborted) setFailed(true);
      }
    }
    void load();
    return () => {
      controller.abort();
      if (objectUrl) URL.revokeObjectURL(objectUrl);
    };
  }, [opened, href, contentType]);

  return <div>
    <button className="admin-secondary" type="button" aria-expanded={opened} onClick={() => {
      setUrl(""); setFailed(false); setOpened(value => !value);
    }}>{opened ? "Hide image preview" : "Preview image"}</button>
    {opened && <div className="reference-file-media reference-private-preview">
      {failed ? <span role="status">Preview unavailable. You can try downloading the file privately.</span>
        : url ? <img src={url} alt={"Preview of " + filename} onError={() => setFailed(true)} />
        : <span role="status">Loading private preview…</span>}
    </div>}
  </div>;
}
