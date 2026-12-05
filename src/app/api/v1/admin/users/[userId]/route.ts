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

import { requireViewer } from "@/lib/api/auth";
import { badRequest } from "@/lib/api/errors";
import { apiHandler } from "@/lib/api/handler";
import { setAdminUserRoleForViewer } from "@/lib/api/queries/admin-ops";
import { jsonSuccess } from "@/lib/api/response";
import type { UserRole } from "@/types";

interface RouteContext {
  params: Promise<{ userId: string }>;
}

const VALID_ROLES: UserRole[] = ["player", "captain", "organizer", "admin"];

export const PATCH = apiHandler(async (request: Request, context: RouteContext) => {
  const { user } = await requireViewer(request);
  const { userId } = await context.params;
  const body = (await request.json().catch(() => null)) as Record<
    string,
    unknown
  > | null;
  if (!body || typeof body.role !== "string") {
    throw badRequest("role is required.");
  }
  if (!VALID_ROLES.includes(body.role as UserRole)) {
    throw badRequest("Invalid role.");
  }
  return jsonSuccess(
    await setAdminUserRoleForViewer(user, userId, body.role as UserRole)
  );
});
