export const privateCacheControl = "no-cache, no-store, max-age=0, must-revalidate";

export function publicApiFailure(status: number, message: string) {
  return Response.json({ success: false, message }, { status, headers: { "Cache-Control": privateCacheControl } });
}

export function publicDataUnavailable() {
  return publicApiFailure(503, "The data store is temporarily unavailable. Your unsaved edits are still in this tab.");
}

export function projectResponse(project: unknown) {
  return Response.json(project, { headers: { "Cache-Control": "max-age=30, must-revalidate" } });
}
