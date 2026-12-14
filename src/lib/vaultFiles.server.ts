// Server-only: hands out short-lived links to single files. The buckets themselves stay closed to the public.
import { supabaseAdmin } from "@/integrations/supabase/client.server";

import { canOpenPublicly } from "./vaultFiles";

/** Signed links are built against the server's backend address; the browser must use the public one. */
function toBrowserUrl(signedUrl: string): string {
  const publicBase = import.meta.env["VITE_SUPABASE_URL"] as string | undefined;
  if (!publicBase) return signedUrl;
  const u = new URL(signedUrl);
  return `${publicBase.replace(/\/+$/, "")}${u.pathname}${u.search}`;
}

export async function signPublishedFile(id: string, downloadName: string | undefined): Promise<string | null> {
  const { data: row, error } = await supabaseAdmin
    .from("resources")
    .select("status, file_bucket, file_path")
    .eq("id", id)
    .maybeSingle();
  if (error) {
    console.error("signPublishedFile lookup failed", error.message);
    return null;
  }
  if (!row || !canOpenPublicly(row) || !row.file_path) return null;
  const { data, error: signError } = await supabaseAdmin.storage
    .from("resources")
    .createSignedUrl(row.file_path, 3600, downloadName ? { download: downloadName } : undefined);
  if (signError || !data) {
    console.error("signPublishedFile signing failed", signError?.message);
    return null;
  }
  return toBrowserUrl(data.signedUrl);
}

/** One upload slot in the submissions inbox, at a path the server picks. The bucket only accepts PDFs up to its size limit. */
export async function createSubmissionSlot(): Promise<{ path: string; token: string } | null> {
  const path = `${crypto.randomUUID()}.pdf`;
  const { data, error } = await supabaseAdmin.storage.from("submissions").createSignedUploadUrl(path);
  if (error || !data) {
    console.error("createSubmissionSlot failed", error?.message);
    return null;
  }
  return { path: data.path, token: data.token };
}
