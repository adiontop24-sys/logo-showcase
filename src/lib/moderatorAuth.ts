// Hidden moderator access. The crest's five-tap entry maps a typed alias to the
// moderator's Supabase account and signs in with the typed password, so Supabase
// Auth + RLS still guard every write. No password – and no secret – lives here.
import { supabase } from "@/integrations/supabase/client";

/** Typed aliases resolve to the moderator's Supabase email. Matched case-insensitively. */
const MODERATOR_ALIASES: Record<string, string> = {
  kat: "adityanegi076@gmail.com",
};

/** Marks the browser as having unlocked the moderator panel. */
const FLAG_KEY = "gbp.moderator";

/** Resolves the typed name to a Supabase email: the "kat" alias, or any raw email. */
export function resolveModeratorEmail(name: string): string | null {
  const trimmed = name.trim();
  const alias = MODERATOR_ALIASES[trimmed.toLowerCase()];
  if (alias) return alias;
  return trimmed.includes("@") ? trimmed : null;
}

export function hasModeratorFlag(): boolean {
  try {
    return window.localStorage.getItem(FLAG_KEY) === "1";
  } catch {
    return false;
  }
}

export function markModeratorSession(): void {
  try {
    window.localStorage.setItem(FLAG_KEY, "1");
  } catch {
    /* storage blocked: the Supabase session still carries the login */
  }
}

export function clearModeratorSession(): void {
  try {
    window.localStorage.removeItem(FLAG_KEY);
  } catch {
    /* storage blocked: nothing to clear */
  }
}

/** The signed-in moderator's email, or null when there is no admin session. */
export async function moderatorSessionEmail(): Promise<string | null> {
  const { data } = await supabase.auth.getSession();
  const user = data.session?.user;
  if (!user) return null;
  const { data: isAdmin } = await supabase.rpc("has_role", { _user_id: user.id, _role: "admin" });
  return isAdmin === true ? (user.email ?? "moderator") : null;
}

/** Signs in to Supabase Auth as the moderator mapped from the typed name. */
export async function signInModerator(name: string, password: string): Promise<void> {
  const email = resolveModeratorEmail(name);
  if (!email) throw new Error("That name isn't recognised.");
  const { error } = await supabase.auth.signInWithPassword({ email, password });
  // Surface Supabase's own message so unconfirmed emails / missing users / wrong
  // passwords are distinguishable instead of a generic failure.
  if (error) throw new Error(error.message);
  markModeratorSession();
}

export async function signOutModerator(): Promise<void> {
  clearModeratorSession();
  await supabase.auth.signOut();
}
