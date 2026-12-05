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
import { forbidden } from "@/lib/api/errors";

const SAFE_METHODS = new Set(["GET", "HEAD", "OPTIONS"]);

function appOrigin(): string {
  return new URL(resolveAppBaseUrl()).origin;
}

/**
 * Cookie-authenticated API mutations must be same-origin. Bearer (mobile)
 * requests skip this — they are not subject to classic browser CSRF.
 */
export function assertCookieMutationOrigin(
  request: Request,
  transport: "bearer" | "cookie"
): void {
  if (transport !== "cookie") return;
  if (SAFE_METHODS.has(request.method.toUpperCase())) return;

  const secFetchSite = request.headers.get("sec-fetch-site");
  if (secFetchSite === "same-origin" || secFetchSite === "none") return;

  const allowed = appOrigin();
  const origin = request.headers.get("origin");
  if (origin) {
    if (origin === allowed) return;
    throw forbidden("Cross-origin request blocked.");
  }

  const referer = request.headers.get("referer");
  if (referer) {
    try {
      if (new URL(referer).origin === allowed) return;
    } catch {
      // fall through
    }
    throw forbidden("Cross-origin request blocked.");
  }

  // No Origin/Referer/Sec-Fetch-Site — atypical for browsers; reject mutations.
  throw forbidden("Cross-origin request blocked.");
}
