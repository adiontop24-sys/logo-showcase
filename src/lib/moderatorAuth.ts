// Hidden moderator access. The crest's five-tap entry maps a typed alias to the
// moderator's Supabase account and signs in with the typed password, so Supabase
// Auth + RLS still guard every write. No password – and no secret – lives here.
import { supabase } from "@/integrations/supabase/client";

/** Typed aliases resolve to the moderator's Supabase email. Matched case-insensitively. */
const MODERATOR_ALIASES: Record<string, string> = {
  kat: "adiontop24@gmail.com",
};

/** Resolves the typed name to a Supabase email: the "kat" alias, or any raw email. */
export function resolveModeratorEmail(name: string): string | null {
  const trimmed = name.trim();
  const alias = MODERATOR_ALIASES[trimmed.toLowerCase()];
  if (alias) return alias;
  return trimmed.includes("@") ? trimmed : null;
}

/** The signed-in moderator's email, or null when there is no admin session. */
export async function moderatorSessionEmail(): Promise<string | null> {
  const { data, error } = await supabase.auth.getSession();
  if (error) return null;
  const user = data.session?.user;
  if (!user) return null;
  const { data: isAdmin, error: roleError } = await supabase.rpc("has_role", {
    _user_id: user.id,
    _role: "admin",
  });
  return !roleError && isAdmin === true ? (user.email ?? "moderator") : null;
}

/** Signs in to Supabase Auth as the moderator mapped from the typed name. */
export async function signInModerator(name: string, password: string): Promise<void> {
  const email = resolveModeratorEmail(name);
  if (!email) throw new Error("That name isn't recognised.");
  const { error } = await supabase.auth.signInWithPassword({ email, password });
  // Preserve Supabase's exact message for confirmation, account, or password errors.
  if (error) throw new Error(error.message);

  const { data: sessionData } = await supabase.auth.getSession();
  const user = sessionData.session?.user;
  const { data: isAdmin, error: roleError } = user
    ? await supabase.rpc("has_role", { _user_id: user.id, _role: "admin" })
    : { data: false, error: null };
  if (roleError || isAdmin !== true) {
    await supabase.auth.signOut();
    throw new Error(roleError?.message ?? "This account does not have moderator access.");
  }
}

export async function signOutModerator(): Promise<void> {
  const { error } = await supabase.auth.signOut();
  if (error) throw new Error(error.message);
}
