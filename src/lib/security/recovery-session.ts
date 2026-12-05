/*
 * brackt - Collegiate club volleyball tournament hub
 * Copyright (C) 2026 Andrew Chang
 *
 * This program is free software: you can redistribute it and/or modify
 * it under the terms of the GNU General Public License as published by
 * the Free Software Foundation, either version 3 of the License, or
 * (at your option) any later version.
 *
 * This program is distributed in the hope that it will be useful,
 * but WITHOUT ANY WARRANTY; without even the implied warranty of
 * MERCHANTABILITY or FITNESS FOR A PARTICULAR PURPOSE.  See the
 * GNU General Public License for more details.
 *
 * You should have received a copy of the GNU General Public License
 * along with this program.  If not, see <https://www.gnu.org/licenses/>.
 */

import "server-only";

import { createClient as createSupabaseJsClient } from "@supabase/supabase-js";
import { createClient } from "@/lib/supabase/server";
import { bearerTokenFromRequest } from "@/lib/api/bearer-token";
import { forbidden } from "@/lib/api/errors";

type AmrClaim = { method?: string } | string;

function amrIncludesRecovery(amr: AmrClaim[] | undefined): boolean {
  if (!Array.isArray(amr) || amr.length === 0) return false;
  return amr.some((entry) => {
    if (typeof entry === "string") return entry === "recovery";
    return entry?.method === "recovery";
  });
}

function statelessAuthClient() {
  return createSupabaseJsClient(
    process.env.NEXT_PUBLIC_SUPABASE_URL!,
    process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!,
    {
      auth: {
        persistSession: false,
        autoRefreshToken: false,
        detectSessionInUrl: false,
      },
    }
  );
}

/**
 * Password-reset confirmation must only run inside a recovery session issued
 * by the reset email link — not from an ordinary stolen cookie/JWT.
 */
export async function assertPasswordRecoverySession(
  request?: Request
): Promise<void> {
  const bearer = request ? bearerTokenFromRequest(request) : null;
  const { data, error } = bearer
    ? await statelessAuthClient().auth.getClaims(bearer)
    : await (await createClient()).auth.getClaims();

  if (error || !data?.claims) {
    throw forbidden(
      "Password reset requires a valid recovery link. Request a new one."
    );
  }

  const claims = data.claims as { amr?: AmrClaim[] };
  if (!amrIncludesRecovery(claims.amr)) {
    throw forbidden(
      "Password reset requires a recovery link. Open the link from your email, then set a new password."
    );
  }
}
