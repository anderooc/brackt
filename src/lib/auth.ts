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

import { cache } from "react";
import { createClient } from "@/lib/supabase/server";
import { db } from "@/lib/db";
import { users } from "@/lib/db/schema";
import { eq } from "drizzle-orm";

/**
 * Comma-separated list of emails that should be auto-promoted to the
 * "admin" role on login. Lower-cased for case-insensitive comparison.
 * Empty when the env var is unset.
 */
function adminBootstrapEmails(): Set<string> {
  const raw = process.env.ADMIN_EMAILS ?? "";
  return new Set(
    raw
      .split(",")
      .map((s) => s.trim().toLowerCase())
      .filter(Boolean)
  );
}

export const getCurrentAuthProfile = cache(async function getCurrentAuthProfile() {
  const supabase = await createClient();
  const {
    data: { user: authUser },
  } = await supabase.auth.getUser();

  if (!authUser) return null;

  return {
    email: authUser.email ?? "",
    fullName:
      (authUser.user_metadata?.full_name as string | undefined) ??
      authUser.email?.split("@")[0] ??
      "User",
  };
});

/**
 * The subset of a Supabase auth user this module needs. Declared structurally
 * so callers can pass a user resolved from a cookie session or from a bearer
 * token without the two paths diverging.
 */
export interface AuthIdentity {
  id: string;
  email?: string | null;
  user_metadata?: Record<string, unknown> | null;
}

/**
 * Maps a Supabase auth identity onto the application `users` row, applying
 * admin bootstrap and healing a missing row. Shared by every transport so the
 * web session and the mobile API always agree on who the caller is.
 */
export async function resolveAppUser(authUser: AuthIdentity) {
  const bootstrapAdmins = adminBootstrapEmails();
  const email = (authUser.email ?? "").toLowerCase();
  const shouldBeAdmin = email.length > 0 && bootstrapAdmins.has(email);

  const [dbUser] = await db
    .select()
    .from(users)
    .where(eq(users.authId, authUser.id))
    .limit(1);

  if (dbUser) {
    // Bootstrap list is authoritative for emails it contains: promote when
    // listed, and demote bootstrap-granted admins when removed from the list.
    // Manually promoted admins (adminViaBootstrap=false) are left alone.
    if (shouldBeAdmin && dbUser.role !== "admin") {
      const [promoted] = await db
        .update(users)
        .set({
          role: "admin",
          adminViaBootstrap: true,
          updatedAt: new Date(),
        })
        .where(eq(users.id, dbUser.id))
        .returning();
      return (
        promoted ?? {
          ...dbUser,
          role: "admin" as const,
          adminViaBootstrap: true,
        }
      );
    }
    if (
      !shouldBeAdmin &&
      dbUser.role === "admin" &&
      dbUser.adminViaBootstrap
    ) {
      const [demoted] = await db
        .update(users)
        .set({
          role: "player",
          adminViaBootstrap: false,
          updatedAt: new Date(),
        })
        .where(eq(users.id, dbUser.id))
        .returning();
      return (
        demoted ?? {
          ...dbUser,
          role: "player" as const,
          adminViaBootstrap: false,
        }
      );
    }
    return dbUser;
  }

  // Auth user exists but no DB row (signup succeeded in Supabase Auth
  // but the DB insert failed, e.g. due to a connection issue at the time).
  // Auto-create the missing row so the app doesn't redirect-loop.
  const meta = authUser.user_metadata ?? {};
  const university = (meta.university as string)?.trim() || null;
  const accountEmail = authUser.email ?? "";
  const [newUser] = await db
    .insert(users)
    .values({
      authId: authUser.id,
      email: accountEmail,
      fullName: (meta.full_name as string) || authUser.email?.split("@")[0] || "User",
      university,
      displayEmail: accountEmail || null,
      displaySchool: university,
      role: shouldBeAdmin ? "admin" : "player",
      adminViaBootstrap: shouldBeAdmin,
    })
    .onConflictDoNothing({ target: users.authId })
    .returning();

  return newUser ?? null;
}

/** The application user row, as every transport resolves it. */
export type AppUser = NonNullable<Awaited<ReturnType<typeof resolveAppUser>>>;

/**
 * De-duplicates the auth-user + DB lookup within a single server request.
 * Layouts, pages, and components that all call getCurrentUser() share one
 * result instead of each triggering their own round-trips to Supabase Auth
 * and the database.
 */
export const getCurrentUser = cache(async () => {
  const supabase = await createClient();
  const {
    data: { user: authUser },
  } = await supabase.auth.getUser();

  if (!authUser) return null;

  const user = await resolveAppUser(authUser);
  if (user?.disabledAt) {
    await supabase.auth.signOut();
    return null;
  }
  return user;
});

export async function requireUser() {
  const user = await getCurrentUser();
  if (!user) {
    throw new Error("Unauthorized");
  }
  if (user.disabledAt) {
    throw new Error("This account has been disabled.");
  }
  return user;
}

export function isAdmin(user: { role: string } | null | undefined): boolean {
  return user?.role === "admin";
}

export async function requireAdmin() {
  const user = await requireUser();
  if (!isAdmin(user)) {
    throw new Error("Forbidden");
  }
  return user;
}
