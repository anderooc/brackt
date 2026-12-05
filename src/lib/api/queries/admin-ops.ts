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

import { and, count, desc, eq, ilike, isNull, or, type SQL } from "drizzle-orm";
import type {
  AdminContentFlagContract,
  AdminFlagsListContract,
  AdminUserContract,
  AdminUsersListContract,
} from "@/lib/api/contracts/admin";
import { badRequest, forbidden, notFound } from "@/lib/api/errors";
import { isAdmin, type AppUser } from "@/lib/auth";
import { db } from "@/lib/db";
import { contentFlags, users } from "@/lib/db/schema";
import type { UserRole } from "@/types";

const PAGE_SIZE = 25;
const VALID_ROLES: UserRole[] = ["player", "captain", "organizer", "admin"];

function assertAdmin(user: AppUser) {
  if (!isAdmin(user)) throw forbidden("Administrator access is required.");
}

function mapFlag(row: {
  id: string;
  area: string;
  text: string;
  blockedWord: string;
  resolvedAt: Date | null;
  createdAt: Date;
  userId: string | null;
  userEmail: string | null;
  userName: string | null;
}): AdminContentFlagContract {
  return {
    id: row.id,
    area: row.area,
    text: row.text,
    blockedWord: row.blockedWord,
    resolvedAt: row.resolvedAt?.toISOString() ?? null,
    createdAt: row.createdAt.toISOString(),
    userId: row.userId,
    userEmail: row.userEmail,
    userName: row.userName,
  };
}

function mapUser(row: {
  id: string;
  email: string;
  fullName: string;
  role: UserRole;
  disabledAt: Date | null;
  createdAt: Date;
}): AdminUserContract {
  return {
    id: row.id,
    email: row.email,
    fullName: row.fullName,
    role: row.role,
    disabledAt: row.disabledAt?.toISOString() ?? null,
    createdAt: row.createdAt.toISOString(),
  };
}

export async function listAdminFlagsForViewer(
  actor: AppUser,
  options?: { page?: number; unresolvedOnly?: boolean }
): Promise<AdminFlagsListContract> {
  assertAdmin(actor);
  const page = Math.max(1, options?.page ?? 1);
  const filter = options?.unresolvedOnly
    ? isNull(contentFlags.resolvedAt)
    : undefined;

  const [{ value: total }] = await db
    .select({ value: count() })
    .from(contentFlags)
    .where(filter);

  const totalPages = Math.max(1, Math.ceil(total / PAGE_SIZE));
  const safePage = Math.min(page, totalPages);

  const rows = await db
    .select({
      id: contentFlags.id,
      area: contentFlags.area,
      text: contentFlags.text,
      blockedWord: contentFlags.blockedWord,
      resolvedAt: contentFlags.resolvedAt,
      createdAt: contentFlags.createdAt,
      userId: contentFlags.userId,
      userEmail: users.email,
      userName: users.fullName,
    })
    .from(contentFlags)
    .leftJoin(users, eq(contentFlags.userId, users.id))
    .where(filter)
    .orderBy(desc(contentFlags.createdAt))
    .limit(PAGE_SIZE)
    .offset((safePage - 1) * PAGE_SIZE);

  return {
    flags: rows.map(mapFlag),
    page: safePage,
    pageSize: PAGE_SIZE,
    total,
    totalPages,
  };
}

export async function resolveAdminFlagForViewer(actor: AppUser, flagId: string) {
  assertAdmin(actor);
  const [existing] = await db
    .select({ id: contentFlags.id })
    .from(contentFlags)
    .where(eq(contentFlags.id, flagId))
    .limit(1);
  if (!existing) throw notFound("Flag not found.");
  await db
    .update(contentFlags)
    .set({ resolvedAt: new Date() })
    .where(eq(contentFlags.id, flagId));
  return { success: true as const };
}

export async function deleteAdminFlagForViewer(actor: AppUser, flagId: string) {
  assertAdmin(actor);
  const [existing] = await db
    .select({ id: contentFlags.id })
    .from(contentFlags)
    .where(eq(contentFlags.id, flagId))
    .limit(1);
  if (!existing) throw notFound("Flag not found.");
  await db.delete(contentFlags).where(eq(contentFlags.id, flagId));
  return { success: true as const };
}

export async function listAdminUsersForViewer(
  actor: AppUser,
  options?: { page?: number; q?: string }
): Promise<AdminUsersListContract> {
  assertAdmin(actor);
  const page = Math.max(1, options?.page ?? 1);
  const q = options?.q?.trim();
  const filters: SQL[] = [];
  if (q) {
    const pattern = `%${q}%`;
    filters.push(
      or(ilike(users.email, pattern), ilike(users.fullName, pattern))!
    );
  }
  const where = filters.length > 0 ? and(...filters) : undefined;

  const [{ value: total }] = await db
    .select({ value: count() })
    .from(users)
    .where(where);

  const totalPages = Math.max(1, Math.ceil(total / PAGE_SIZE));
  const safePage = Math.min(page, totalPages);

  const rows = await db
    .select({
      id: users.id,
      email: users.email,
      fullName: users.fullName,
      role: users.role,
      disabledAt: users.disabledAt,
      createdAt: users.createdAt,
    })
    .from(users)
    .where(where)
    .orderBy(desc(users.createdAt))
    .limit(PAGE_SIZE)
    .offset((safePage - 1) * PAGE_SIZE);

  return {
    users: rows.map(mapUser),
    page: safePage,
    pageSize: PAGE_SIZE,
    total,
    totalPages,
  };
}

export async function setAdminUserRoleForViewer(
  actor: AppUser,
  userId: string,
  role: UserRole
) {
  assertAdmin(actor);
  if (!VALID_ROLES.includes(role)) throw badRequest("Invalid role.");

  const [target] = await db
    .select({
      id: users.id,
      email: users.email,
      fullName: users.fullName,
      role: users.role,
      disabledAt: users.disabledAt,
      createdAt: users.createdAt,
    })
    .from(users)
    .where(eq(users.id, userId))
    .limit(1);
  if (!target) throw notFound("User not found.");

  if (userId === actor.id && role !== "admin") {
    const otherAdmins = await db
      .select({ id: users.id })
      .from(users)
      .where(eq(users.role, "admin"))
      .limit(2);
    if (otherAdmins.length <= 1) {
      throw badRequest("You can't demote the only remaining admin.");
    }
  }

  const [updated] = await db
    .update(users)
    .set({
      role,
      adminViaBootstrap: false,
      updatedAt: new Date(),
    })
    .where(eq(users.id, userId))
    .returning({
      id: users.id,
      email: users.email,
      fullName: users.fullName,
      role: users.role,
      disabledAt: users.disabledAt,
      createdAt: users.createdAt,
    });

  return {
    success: true as const,
    user: mapUser(updated),
  };
}
