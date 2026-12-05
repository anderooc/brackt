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
import { jsonSuccess } from "@/lib/api/response";
import { acceptMemberInvite } from "@/lib/invites/member-invites";

interface RouteContext {
  params: Promise<{ token: string }>;
}

export const POST = apiHandler(async (request: Request, context: RouteContext) => {
  const { user } = await requireViewer(request);
  const { token } = await context.params;
  const result = await acceptMemberInvite({
    token,
    userId: user.id,
    userEmail: user.email,
  });
  if ("error" in result) throw badRequest(result.error);

  const redirectTo = result.redirectTo;
  const schoolMatch = redirectTo.match(/^\/schools\/([^/]+)/);
  const teamMatch = redirectTo.match(/^\/teams\/([^/]+)/);

  return jsonSuccess({
    success: true as const,
    redirectTo,
    schoolSlug: schoolMatch?.[1] ?? null,
    teamSlug: teamMatch?.[1] ?? null,
  });
});
