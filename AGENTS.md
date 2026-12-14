<!-- LOVABLE:BEGIN -->
> [!IMPORTANT]
> This project is connected to [Lovable](https://lovable.dev). Avoid rewriting
> published git history — force pushing, or rebasing/amending/squashing commits
> that are already pushed — as it rewrites history on Lovable's side and the
> user will likely lose their project history.
>
> Commits you push to the connected branch sync back to Lovable and show up in
> the editor, so keep the branch in a working state.

## What Lovable manages

Rules outside this block are the project's own. Change the pieces below in
Lovable, not by hand. With the [Lovable MCP](https://mcp.lovable.dev)
connected, `send_message` asks Lovable to do it; otherwise ask the user to
use the editor.

- **Database.** Do not add or edit `supabase/migrations/` or `drizzle/`.
  Ask Lovable to change the schema.
- **Generated files.** Do not edit a file whose header says it is automatically
  generated.
- **AI gateway.** Keep model calls on Lovable's gateway, and keep
  `LOVABLE_API_KEY` out of browser code.
- **Connectors.** Lovable provides native connectors. `list_connectors` shows
  which are enabled; `get_connector_setup_url` only returns the dashboard link. When a
  connector is enabled, calls go through the connector gateway and need
  `LOVABLE_API_KEY`. When Lovable does not provide one, users can bring their
  own key and store it in Secrets.
- **Secrets.** Lovable manages them. Do not put secret values in the repo.
<!-- LOVABLE:END -->

## Project rules

- All reads and writes of subjects, resources, files and settings go through `src/lib/vaultStore.ts`; routes and components never call the backend client for data directly. Why: one place holds the access and validation rules.
- Moderator access = `admin` row in `user_roles`, granted by a trigger when a confirmed account's email is in `moderator_allowlist`. Add moderators by inserting into that table. Why: no client-side role checks or hardcoded emails in code.
- PDFs live in private buckets that only moderators can read or write through storage policies. The public gets single-file access from `src/lib/vaultFiles.functions.ts`: a signed download link only for an approved resource's file, and a signed upload slot (server-chosen path) for a guest submission. Never add an anon or non-moderator policy on `storage.objects`. Why: no caller may list, read or write other people's files.
- All other data access runs with the publishable client under row-level security. Guest submissions insert `status = 'pending'` without `.select()`; approval copies the PDF from `submissions` to `resources`. Why: guests cannot read pending rows or the inbox bucket.
- App images are CDN pointers in `src/assets/*.asset.json`; components use semantic tokens from `src/styles.css` (gold = `primary`, cyan-teal = `teal`). Why: keeps the repo light and the palette in one file.
- A subject's branches live in `subjects.branches` (array of branch keys from `BRANCHES`); `subjects.branch` is deprecated and unused. Why: shared subjects appear under several branches without duplicate rows.
- Every download button opens `AdGateModal`; the file is fetched during the wait and delivered synchronously from the final click via `src/lib/vaultDownloads.ts`. Why: phones drop downloads started after an `await`.
