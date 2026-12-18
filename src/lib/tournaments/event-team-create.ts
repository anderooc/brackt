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

import { and, eq } from "drizzle-orm";
import type { AppUser } from "@/lib/auth";
import { flagBlockedContent } from "@/lib/admin/content-flags";
import { db } from "@/lib/db";
import { teams, tournaments } from "@/lib/db/schema";
import {
  canHostManageOwnSchoolTeamsInDraft,
  canRegisterTeams,
  resolveIsTournamentOrganizer,
} from "@/lib/tournaments/permissions";
import {
  registerTeamsAtomically,
  type RegistrationPlacementResult,
} from "@/lib/tournaments/registrations";
import {
  OperationConflictError,
  OperationValidationError,
} from "@/lib/tournaments/competition-operation-rules";
import { slugify, uniqueSlug } from "@/lib/utils/slug";

const TEAM_NAME_MAX = 80;
const UNIVERSITY_MAX = 120;

export type CreateEventTeamInput = {
  tournamentId: string;
  name: string;
  university: string;
  operationId: string;
  actor: AppUser;
};

export type CreateEventTeamResult = RegistrationPlacementResult & {
  teamId: string;
  teamName: string;
};

export async function createEventTeamAndRegisterForHost(
  input: CreateEventTeamInput
): Promise<CreateEventTeamResult> {
  const name = input.name.trim();
  if (!name) {
    throw new OperationValidationError("Enter a team name.");
  }
  if (name.length > TEAM_NAME_MAX) {
    throw new OperationValidationError(
      `Team name must be ${TEAM_NAME_MAX} characters or fewer.`
    );
  }

  const university = input.university.trim();
  if (!university) {
    throw new OperationValidationError("Enter a university or program label.");
  }
  if (university.length > UNIVERSITY_MAX) {
    throw new OperationValidationError(
      `University label must be ${UNIVERSITY_MAX} characters or fewer.`
    );
  }

  const [tournament] = await db
    .select()
    .from(tournaments)
    .where(eq(tournaments.id, input.tournamentId))
    .limit(1);
  if (!tournament) {
    throw new OperationValidationError("Tournament not found.");
  }

  if (!(await resolveIsTournamentOrganizer(tournament, input.actor))) {
    throw new OperationValidationError(
      "Only the tournament host can create event teams."
    );
  }

  const hostDraft = canHostManageOwnSchoolTeamsInDraft(tournament);
  if (!canRegisterTeams(tournament) && !hostDraft) {
    throw new OperationValidationError(
      "Registration is not open for this tournament."
    );
  }

  const contentError = await flagBlockedContent(input.actor.id, [
    { area: "team.name", text: name },
    { area: "team.university", text: university },
  ]);
  if (contentError) {
    throw new OperationValidationError(contentError);
  }

  const [existing] = await db
    .select({ id: teams.id })
    .from(teams)
    .where(
      and(
        eq(teams.name, name),
        eq(teams.university, university),
        eq(teams.gender, tournament.gender)
      )
    )
    .limit(1);
  if (existing) {
    throw new OperationValidationError(
      "A team with this name, university, and gender already exists."
    );
  }

  const base = slugify(`${name} ${university}`, "team");
  const existingSlugs = await db.select({ slug: teams.slug }).from(teams);
  const slug = uniqueSlug(
    base,
    existingSlugs.map((row) => row.slug)
  );

  const [team] = await db
    .insert(teams)
    .values({
      name,
      slug,
      university,
      schoolId: null,
      eventTournamentId: tournament.id,
      gender: tournament.gender,
      region: tournament.region,
      verificationStatus: "verified",
      verifiedAt: new Date(),
    })
    .returning({ id: teams.id, name: teams.name });

  if (!team) {
    throw new OperationValidationError("Could not create the event team.");
  }

  try {
    const placement = await registerTeamsAtomically({
      tournamentId: tournament.id,
      teamIds: [team.id],
      actor: input.actor,
      operationId: input.operationId,
    });
    return {
      ...placement,
      teamId: team.id,
      teamName: team.name,
    };
  } catch (error) {
    // Roll back the orphaned event team if registration fails.
    await db.delete(teams).where(eq(teams.id, team.id));
    throw error;
  }
}

export function isEventTeamCreateClientError(
  error: unknown
): error is OperationConflictError | OperationValidationError {
  return (
    error instanceof OperationConflictError ||
    error instanceof OperationValidationError
  );
}
