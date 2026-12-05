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

import { resolveAppBaseUrl } from "@/lib/metadata";

/** Deep link used by the native app after a recovery email. */
export const MOBILE_PASSWORD_RESET_REDIRECT = "brackt://reset-password";

function webResetRedirectBase(): string {
  return `${resolveAppBaseUrl()}/auth/callback`;
}

/** Canonical web redirect passed to Supabase for password recovery emails. */
export function webPasswordResetRedirectTo(): string {
  return `${webResetRedirectBase()}?next=/reset-password`;
}

/**
 * Only allow password-reset emails to bounce users back to our web callback
 * or the native brackt deep link — never an attacker-controlled origin.
 */
export function isAllowedPasswordResetRedirect(redirectTo: string): boolean {
  const trimmed = redirectTo.trim();
  if (!trimmed) return false;

  if (trimmed === MOBILE_PASSWORD_RESET_REDIRECT) return true;

  let url: URL;
  try {
    url = new URL(trimmed);
  } catch {
    return false;
  }

  if (url.protocol === "brackt:") {
    return url.hostname === "reset-password" && url.pathname === "";
  }

  if (url.protocol !== "http:" && url.protocol !== "https:") return false;

  let allowed: URL;
  try {
    allowed = new URL(webResetRedirectBase());
  } catch {
    return false;
  }

  if (url.origin !== allowed.origin) return false;
  if (url.pathname !== allowed.pathname) return false;

  return url.searchParams.get("next") === "/reset-password";
}
