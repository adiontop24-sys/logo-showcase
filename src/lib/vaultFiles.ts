// File access rules shared by the browser and the server.

/** A stored PDF may be handed to the public only when it belongs to an approved resource in the published bucket. */
export function canOpenPublicly(row: { status: string; file_bucket: string; file_path: string | null } | null): boolean {
  return Boolean(row && row.status === "approved" && row.file_bucket === "resources" && row.file_path);
}
