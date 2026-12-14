import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";

import { createSubmissionSlot, signPublishedFile } from "./vaultFiles.server";

/** Public by design: students never sign in. Only files of approved resources are ever signed. */
export const getPublishedFileUrl = createServerFn({ method: "POST" })
  .inputValidator((d) =>
    z.object({ id: z.string().uuid(), downloadName: z.string().trim().min(1).max(200).optional() }).parse(d),
  )
  .handler(async ({ data }) => ({ url: await signPublishedFile(data.id, data.downloadName) }));

/** Public by design: guests submit without an account. Grants one PDF upload into the private inbox. */
export const createSubmissionUpload = createServerFn({ method: "POST" }).handler(async () => ({
  slot: await createSubmissionSlot(),
}));
