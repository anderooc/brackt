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

import { eq } from "drizzle-orm";
import { apiHandler } from "@/lib/api/handler";
import { notFound } from "@/lib/api/errors";
import { jsonSuccess } from "@/lib/api/response";
import { db } from "@/lib/db";
import { schools, teams } from "@/lib/db/schema";
import { loadMemberInviteByToken } from "@/lib/invites/member-invites";

interface RouteContext {
  params: Promise<{ token: string }>;
}

export const GET = apiHandler(async (_request: Request, context: RouteContext) => {
  const { token } = await context.params;
  const invite = await loadMemberInviteByToken(token);
  if (!invite) throw notFound("Invite not found.");

  let schoolSlug: string | null = null;
  let teamSlug: string | null = null;
  if (invite.schoolId) {
    const [school] = await db
      .select({ slug: schools.slug })
      .from(schools)
      .where(eq(schools.id, invite.schoolId))
      .limit(1);
    schoolSlug = school?.slug ?? null;
  }
  if (invite.teamId) {
    const [team] = await db
      .select({ slug: teams.slug })
      .from(teams)
      .where(eq(teams.id, invite.teamId))
      .limit(1);
    teamSlug = team?.slug ?? null;
  }

  return jsonSuccess({
    email: invite.email,
    status: invite.status,
    isExpired: invite.isExpired,
    role: invite.role,
    title: invite.title,
    jerseyNumber: invite.jerseyNumber,
    expiresAt: invite.expiresAt.toISOString(),
    school: invite.schoolName
      ? { name: invite.schoolName, slug: schoolSlug }
      : null,
    team: invite.teamName ? { name: invite.teamName, slug: teamSlug } : null,
  });
});
