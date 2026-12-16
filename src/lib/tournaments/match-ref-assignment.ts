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

import { and, eq, inArray } from "drizzle-orm";
import { db } from "@/lib/db";
import { registrations } from "@/lib/db/schema";
import { refTeamConflictsWithMatch } from "@/lib/tournaments/match-ref-assignment-shared";

export {
  filterRefCandidateTeams,
  refTeamConflictsWithMatch,
} from "@/lib/tournaments/match-ref-assignment-shared";

const HOST_REF_ELIGIBLE_STATUSES = ["confirmed", "checked_in"] as const;

export async function isRegisteredTournamentTeam(
  tournamentId: string,
  teamId: string,
  client: typeof db = db
): Promise<boolean> {
  const [row] = await client
    .select({ id: registrations.id })
    .from(registrations)
    .where(
      and(
        eq(registrations.tournamentId, tournamentId),
        eq(registrations.teamId, teamId),
        inArray(registrations.status, [...HOST_REF_ELIGIBLE_STATUSES])
      )
    )
    .limit(1);
  return Boolean(row);
}

/**
 * Validate a host override of the working/ref team.
 * Returns an error message, or null when the assignment is allowed.
 */
export async function validateHostRefAssignment(input: {
  tournamentId: string;
  refTeamId: string | null;
  match: { teamAId: string | null; teamBId: string | null };
  client?: typeof db;
}): Promise<string | null> {
  const { tournamentId, refTeamId, match, client = db } = input;
  if (refTeamId === null) return null;

  if (refTeamConflictsWithMatch(refTeamId, match)) {
    return "Working team can't be one of the playing teams";
  }

  const registered = await isRegisteredTournamentTeam(
    tournamentId,
    refTeamId,
    client
  );
  if (!registered) {
    return "Working team must be registered for this tournament";
  }

  return null;
}
