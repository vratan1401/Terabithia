import { createServerClient } from "@supabase/ssr";
import { createClient as createAdminClient } from "@supabase/supabase-js";
import { cookies } from "next/headers";
import { cache } from "react";

/** Supabase client for Server Components, Server Actions and Route Handlers (acts as the logged-in user, RLS applies). */
export async function createClient() {
  const cookieStore = await cookies();
  return createServerClient(
    process.env.NEXT_PUBLIC_SUPABASE_URL!,
    process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!,
    {
      cookies: {
        getAll() {
          return cookieStore.getAll();
        },
        setAll(cookiesToSet) {
          try {
            cookiesToSet.forEach(({ name, value, options }) =>
              cookieStore.set(name, value, options),
            );
          } catch {
            // Called from a Server Component; middleware refreshes the session instead.
          }
        },
      },
    },
  );
}

export type AuthUser = { id: string; is_anonymous: boolean };

/**
 * Who's signed in, checked once per request. `getClaims()` verifies the session JWT locally
 * (asymmetric signing keys), so there's no round-trip to the Auth server on every page.
 */
export const getAuthUser = cache(async (): Promise<AuthUser | null> => {
  const supabase = await createClient();
  const { data, error } = await supabase.auth.getClaims();
  if (error || !data?.claims?.sub) return null;
  return { id: data.claims.sub, is_anonymous: Boolean(data.claims.is_anonymous) };
});

/** Returns the logged-in user or throws. Use at the top of Server Actions. */
export async function requireUser() {
  const [supabase, user] = await Promise.all([createClient(), getAuthUser()]);
  if (!user) throw new Error("Not logged in");
  return { supabase, user };
}

/** Service-role client. BYPASSES RLS. Server-only, used by the backup job. */
export function createServiceClient() {
  return createAdminClient(
    process.env.NEXT_PUBLIC_SUPABASE_URL!,
    process.env.SUPABASE_SERVICE_ROLE_KEY!,
    { auth: { persistSession: false } },
  );
}
