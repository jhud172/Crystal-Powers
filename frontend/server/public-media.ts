import { open } from "node:fs/promises";
import { resolve } from "node:path";
import type { ProjectContent } from "../src/features/portfolio/projectApi";
import { database } from "./database";

const maxImageBytes = 5_000_000;

export async function getPublishedMediaKey(id: string): Promise<string | null> {
  const result = await database().query<{ storage_key: string; payload: string }>([
    "SELECT m.storage_key, r.payload",
    "FROM public.project_media m JOIN public.project p ON p.id = m.project_id",
    "JOIN public.project_revision r ON r.project_id = p.id AND r.version = p.published_version",
    "WHERE p.archived = FALSE AND m.id = $1",
  ].join(" "), [id]);
  const row = result.rows[0];
  if (!row) return null;
  const content: ProjectContent = JSON.parse(row.payload);
  const referenced = [content.coverMediaId, content.screens?.desktop?.mediaId,
    content.screens?.mobile?.mediaId, ...content.gallery.map(image => image.mediaId)];
  return referenced.some(candidate => candidate?.toLowerCase() === id) ? row.storage_key : null;
}

async function localImage(key: string): Promise<Uint8Array<ArrayBuffer> | null> {
  const directory = process.env.MEDIA_DIRECTORY;
  if (!directory) throw new Error("Configure a local media directory.");
  const file = await open(resolve(directory, key), "r").catch((error: NodeJS.ErrnoException) => {
    if (error.code === "ENOENT") return null;
    throw error;
  });
  if (!file) return null;
  try {
    const stat = await file.stat();
    if (!stat.isFile()) return null;
    if (stat.size > maxImageBytes) throw new Error("Stored image exceeds its size limit.");
    const data = new Uint8Array(stat.size + 1);
    const { bytesRead } = await file.read({ buffer: data, length: data.length });
    if (bytesRead !== stat.size) throw new Error("Stored image changed during read.");
    return data.subarray(0, bytesRead);
  } finally {
    await file.close();
  }
}

export async function readPublishedImage(key: string): Promise<Uint8Array<ArrayBuffer> | null> {
  if (!/^[a-f0-9-]{36}\.jpg$/.test(key)) throw new Error("Invalid storage key.");
  if (process.env.MEDIA_PROVIDER === "local") return localImage(key);
  const origin = process.env.SUPABASE_URL ?? "";
  const bucket = process.env.SUPABASE_MEDIA_BUCKET ?? "project-media";
  const token = process.env.SUPABASE_SERVICE_ROLE_KEY;
  if ((process.env.MEDIA_PROVIDER ?? "supabase") !== "supabase"
      || !/^https:\/\/[a-z0-9-]+\.supabase\.co$/.test(origin) || !/^[a-z0-9-]+$/.test(bucket) || !token) {
    throw new Error("Configure private media storage.");
  }
  const response = await fetch(origin + "/storage/v1/object/authenticated/" + bucket + "/" + key, {
    headers: { Authorization: "Bearer " + token, apikey: token },
    cache: "no-store",
    redirect: "error",
    signal: AbortSignal.timeout(20_000),
  });
  if (response.status !== 200 || !response.body) {
    await response.body?.cancel();
    if (response.status === 404) return null;
    throw new Error("Image storage did not return the requested object.");
  }
  const stream = response.body.getReader();
  const chunks: Uint8Array[] = [];
  let size = 0;
  try {
    for (;;) {
      const { value, done } = await stream.read();
      if (done) break;
      size += value.byteLength;
      if (size > maxImageBytes) throw new Error("Stored image exceeds its size limit.");
      chunks.push(value);
    }
  } finally {
    await stream.cancel();
  }
  const data = new Uint8Array(size);
  let offset = 0;
  for (const chunk of chunks) {
    data.set(chunk, offset);
    offset += chunk.byteLength;
  }
  return data;
}
