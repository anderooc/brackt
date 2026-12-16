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

import { and, asc, eq, inArray, or, sql } from "drizzle-orm";
import { db } from "@/lib/db";
import {
  registrations,
  schoolMembers,
  teamMembers,
  teams,
  tournamentRosterMembers,
  tournamentStaff,
  tournaments,
  users,
} from "@/lib/db/schema";
import { teamRosterOrderBy } from "@/lib/roster/sort-roster";
import { isTournamentArchived } from "@/lib/tournament-status";
import {
  OperationConflictError,
  OperationValidationError,
} from "@/lib/tournaments/competition-operation-rules";
export {
  MIN_CONFIRMED_TOURNAMENT_ROSTER_SIZE,
  type ClubMemberForEventRoster,
  type SchoolMemberForEventRoster,
  type TournamentRosterMember,
} from "@/lib/tournaments/tournament-roster-shared";
import {
  MIN_CONFIRMED_TOURNAMENT_ROSTER_SIZE,
  type ClubMemberForEventRoster,
  type SchoolMemberForEventRoster,
  type TournamentRosterMember,
} from "@/lib/tournaments/tournament-roster-shared";

type DbClient = typeof db;
type TournamentRow = typeof tournaments.$inferSelect;
type RegistrationRow = typeof registrations.$inferSelect;

async function findTournamentRosterClaim(
  client: DbClient,
  tournamentId: string,
  userId: string
): Promise<{ registrationId: string; teamId: string; teamName: string } | null> {
  const [row] = await client
    .select({
      registrationId: tournamentRosterMembers.registrationId,
      teamId: tournamentRosterMembers.teamId,
      teamName: teams.name,
    })
    .from(tournamentRosterMembers)
    .innerJoin(teams, eq(tournamentRosterMembers.teamId, teams.id))
    .where(
      and(
        eq(tournamentRosterMembers.tournamentId, tournamentId),
        eq(tournamentRosterMembers.userId, userId)
      )
    )
    .limit(1);
  return row ?? null;
}

/** Copy the club roster onto a new registration (idempotent). Skips players already on another team for this event. */
export async function seedTournamentRosterFromClub(
  registrationId: string,
  tournamentId: string,
  teamId: string,
  client: DbClient = db
): Promise<number> {
  const clubMembers = await client
    .select({
      userId: teamMembers.userId,
      role: teamMembers.role,
      jerseyNumber: teamMembers.jerseyNumber,
    })
    .from(teamMembers)
    .where(eq(teamMembers.teamId, teamId));

  if (clubMembers.length === 0) return 0;

  const claimed = await client
    .select({ userId: tournamentRosterMembers.userId })
    .from(tournamentRosterMembers)
    .where(eq(tournamentRosterMembers.tournamentId, tournamentId));
  const claimedIds = new Set(claimed.map((row) => row.userId));
  const toInsert = clubMembers.filter((member) => !claimedIds.has(member.userId));
  if (toInsert.length === 0) return 0;

  await client
    .insert(tournamentRosterMembers)
    .values(
      toInsert.map((member) => ({
        registrationId,
        tournamentId,
        teamId,
        userId: member.userId,
        role: member.role,
        jerseyNumber: member.jerseyNumber,
      }))
    )
    .onConflictDoNothing();

  return toInsert.length;
}

export async function listTournamentRosterMembers(
  registrationId: string,
  client: DbClient = db
): Promise<TournamentRosterMember[]> {
  const [registration] = await client
    .select({
      id: registrations.id,
      teamId: registrations.teamId,
    })
    .from(registrations)
    .where(eq(registrations.id, registrationId))
    .limit(1);
  if (!registration) return [];

  const [rosterRows, clubRows] = await Promise.all([
    client
      .select({
        userId: tournamentRosterMembers.userId,
        role: tournamentRosterMembers.role,
        jerseyNumber: tournamentRosterMembers.jerseyNumber,
        fullName: users.fullName,
      })
      .from(tournamentRosterMembers)
      .innerJoin(users, eq(tournamentRosterMembers.userId, users.id))
      .where(eq(tournamentRosterMembers.registrationId, registrationId))
      .orderBy(
        ...teamRosterOrderBy(
          tournamentRosterMembers.role,
          tournamentRosterMembers.jerseyNumber,
          users.fullName
        )
      ),
    client
      .select({ userId: teamMembers.userId })
      .from(teamMembers)
      .where(eq(teamMembers.teamId, registration.teamId)),
  ]);

  const clubUserIds = new Set(clubRows.map((row) => row.userId));

  return rosterRows.map((row) => ({
    userId: row.userId,
    fullName: row.fullName,
    role: row.role,
    jerseyNumber: row.jerseyNumber,
    onClubRoster: clubUserIds.has(row.userId),
  }));
}

function tournamentRosterEditable(tournament: Pick<TournamentRow, "date" | "status">) {
  if (isTournamentArchived(tournament.date)) return false;
  return (
    tournament.status === "draft" ||
    tournament.status === "registration_open" ||
    tournament.status === "registration_closed"
  );
}

async function actorCanEditTournamentRoster(
  client: DbClient,
  tournament: TournamentRow,
  registration: RegistrationRow,
  actorUserId: string
): Promise<boolean> {
  const [actor] = await client
    .select({ role: users.role, disabledAt: users.disabledAt })
    .from(users)
    .where(eq(users.id, actorUserId))
    .limit(1);
  if (!actor || actor.disabledAt != null) return false;
  if (actor.role === "admin" || tournament.organizerId === actorUserId) {
    return true;
  }

  const [team] = await client
    .select({ schoolId: teams.schoolId })
    .from(teams)
    .where(eq(teams.id, registration.teamId))
    .limit(1);
  if (!team) return false;

  if (
    tournament.hostSchoolId &&
    team.schoolId === tournament.hostSchoolId
  ) {
    const [officer] = await client
      .select({ id: schoolMembers.id })
      .from(schoolMembers)
      .where(
        and(
          eq(schoolMembers.schoolId, tournament.hostSchoolId),
          eq(schoolMembers.userId, actorUserId),
          or(
            eq(schoolMembers.role, "president"),
            eq(schoolMembers.role, "officer")
          )
        )
      )
      .limit(1);
    if (officer) return true;
  }

  if (team.schoolId) {
    const [schoolOfficer] = await client
      .select({ id: schoolMembers.id })
      .from(schoolMembers)
      .where(
        and(
          eq(schoolMembers.schoolId, team.schoolId),
          eq(schoolMembers.userId, actorUserId),
          or(
            eq(schoolMembers.role, "president"),
            eq(schoolMembers.role, "officer")
          )
        )
      )
      .limit(1);
    if (schoolOfficer) return true;
  }

  const [captain] = await client
    .select({ id: teamMembers.id })
    .from(teamMembers)
    .where(
      and(
        eq(teamMembers.teamId, registration.teamId),
        eq(teamMembers.userId, actorUserId),
        eq(teamMembers.role, "captain")
      )
    )
    .limit(1);
  return captain != null;
}

/**
 * Hosts (organizer, co-host, host-school officers, admin) may confirm a roster
 * with fewer than {@link MIN_CONFIRMED_TOURNAMENT_ROSTER_SIZE} players.
 */
export async function actorCanConfirmShortTournamentRoster(
  client: DbClient,
  tournament: Pick<TournamentRow, "id" | "organizerId" | "hostSchoolId">,
  actorUserId: string
): Promise<boolean> {
  const [actor] = await client
    .select({ role: users.role, disabledAt: users.disabledAt })
    .from(users)
    .where(eq(users.id, actorUserId))
    .limit(1);
  if (!actor || actor.disabledAt != null) return false;
  if (actor.role === "admin" || tournament.organizerId === actorUserId) {
    return true;
  }

  const [staff] = await client
    .select({ role: tournamentStaff.role })
    .from(tournamentStaff)
    .where(
      and(
        eq(tournamentStaff.tournamentId, tournament.id),
        eq(tournamentStaff.userId, actorUserId),
        eq(tournamentStaff.role, "co_host")
      )
    )
    .limit(1);
  if (staff) return true;

  if (!tournament.hostSchoolId) return false;
  const [officer] = await client
    .select({ id: schoolMembers.id })
    .from(schoolMembers)
    .where(
      and(
        eq(schoolMembers.schoolId, tournament.hostSchoolId),
        eq(schoolMembers.userId, actorUserId),
        or(
          eq(schoolMembers.role, "president"),
          eq(schoolMembers.role, "officer")
        )
      )
    )
    .limit(1);
  return officer != null;
}

async function clearRosterConfirmation(
  client: DbClient,
  registrationId: string
): Promise<void> {
  await client
    .update(registrations)
    .set({
      rosterConfirmedAt: null,
      rosterConfirmedByUserId: null,
    })
    .where(eq(registrations.id, registrationId));
}

export async function addTournamentRosterMember(input: {
  registrationId: string;
  userId: string;
  actorUserId: string;
  role?: "captain" | "player";
  jerseyNumber?: number | null;
}): Promise<void> {
  await db.transaction(async (tx) => {
    const client = tx as unknown as DbClient;
    const [registration] = await client
      .select()
      .from(registrations)
      .where(eq(registrations.id, input.registrationId))
      .limit(1);
    if (!registration) {
      throw new OperationValidationError("Registration not found.");
    }

    const [tournament] = await client
      .select()
      .from(tournaments)
      .where(eq(tournaments.id, registration.tournamentId))
      .limit(1);
    if (!tournament) {
      throw new OperationValidationError("Tournament not found.");
    }
    if (!tournamentRosterEditable(tournament)) {
      throw new OperationValidationError(
        "This event roster can no longer be edited."
      );
    }
    if (
      !(await actorCanEditTournamentRoster(
        client,
        tournament,
        registration,
        input.actorUserId
      ))
    ) {
      throw new OperationValidationError(
        "Only the captain, school officers, or host can edit this event roster."
      );
    }

    const [clubMember] = await client
      .select({
        role: teamMembers.role,
        jerseyNumber: teamMembers.jerseyNumber,
      })
      .from(teamMembers)
      .where(
        and(
          eq(teamMembers.teamId, registration.teamId),
          eq(teamMembers.userId, input.userId)
        )
      )
      .limit(1);
    if (!clubMember) {
      throw new OperationValidationError(
        "Player must be on the club team before they can be added to the event roster."
      );
    }

    const existingClaim = await findTournamentRosterClaim(
      client,
      registration.tournamentId,
      input.userId
    );
    if (existingClaim) {
      if (existingClaim.registrationId === registration.id) {
        throw new OperationConflictError(
          "That player is already on the event roster."
        );
      }
      throw new OperationConflictError(
        `${existingClaim.teamName} already has this player for this tournament. Remove them there or use Move.`
      );
    }

    try {
      await client.insert(tournamentRosterMembers).values({
        registrationId: registration.id,
        tournamentId: registration.tournamentId,
        teamId: registration.teamId,
        userId: input.userId,
        role: input.role ?? clubMember.role,
        jerseyNumber:
          input.jerseyNumber === undefined
            ? clubMember.jerseyNumber
            : input.jerseyNumber,
      });
    } catch (error) {
      if (
        typeof error === "object" &&
        error !== null &&
        "code" in error &&
        (error as { code: string }).code === "23505"
      ) {
        throw new OperationConflictError(
          "That player is already on an event roster for this tournament."
        );
      }
      throw error;
    }

    await clearRosterConfirmation(client, registration.id);
  });
}

/** Move a player from another team's event roster onto this one (same tournament). */
export async function moveTournamentRosterMember(input: {
  toRegistrationId: string;
  userId: string;
  actorUserId: string;
}): Promise<void> {
  await db.transaction(async (tx) => {
    const client = tx as unknown as DbClient;
    const [toRegistration] = await client
      .select()
      .from(registrations)
      .where(eq(registrations.id, input.toRegistrationId))
      .limit(1);
    if (!toRegistration) {
      throw new OperationValidationError("Registration not found.");
    }

    const [tournament] = await client
      .select()
      .from(tournaments)
      .where(eq(tournaments.id, toRegistration.tournamentId))
      .limit(1);
    if (!tournament) {
      throw new OperationValidationError("Tournament not found.");
    }
    if (!tournamentRosterEditable(tournament)) {
      throw new OperationValidationError(
        "This event roster can no longer be edited."
      );
    }
    if (
      !(await actorCanEditTournamentRoster(
        client,
        tournament,
        toRegistration,
        input.actorUserId
      ))
    ) {
      throw new OperationValidationError(
        "Only the captain, school officers, or host can edit this event roster."
      );
    }

    const claim = await findTournamentRosterClaim(
      client,
      toRegistration.tournamentId,
      input.userId
    );
    if (!claim) {
      throw new OperationValidationError(
        "That player is not on any event roster for this tournament."
      );
    }
    if (claim.registrationId === toRegistration.id) {
      throw new OperationConflictError(
        "That player is already on this event roster."
      );
    }

    const [fromRegistration] = await client
      .select()
      .from(registrations)
      .where(eq(registrations.id, claim.registrationId))
      .limit(1);
    if (!fromRegistration) {
      throw new OperationValidationError("Source registration not found.");
    }
    if (
      !(await actorCanEditTournamentRoster(
        client,
        tournament,
        fromRegistration,
        input.actorUserId
      ))
    ) {
      throw new OperationValidationError(
        `Only someone who can edit ${claim.teamName} can move this player.`
      );
    }

    const [toTeam] = await client
      .select({ id: teams.id, schoolId: teams.schoolId })
      .from(teams)
      .where(eq(teams.id, toRegistration.teamId))
      .limit(1);

    let [clubMember] = await client
      .select({
        role: teamMembers.role,
        jerseyNumber: teamMembers.jerseyNumber,
      })
      .from(teamMembers)
      .where(
        and(
          eq(teamMembers.teamId, toRegistration.teamId),
          eq(teamMembers.userId, input.userId)
        )
      )
      .limit(1);

    if (!clubMember) {
      if (!toTeam?.schoolId) {
        throw new OperationValidationError(
          "Player must be on this club team before they can be moved onto its event roster."
        );
      }
      const [schoolMember] = await client
        .select({
          userId: schoolMembers.userId,
          jerseyNumber: users.jerseyNumber,
        })
        .from(schoolMembers)
        .innerJoin(users, eq(schoolMembers.userId, users.id))
        .where(
          and(
            eq(schoolMembers.schoolId, toTeam.schoolId),
            eq(schoolMembers.userId, input.userId)
          )
        )
        .limit(1);
      if (!schoolMember) {
        throw new OperationValidationError(
          "Player must be on this club team or the school roster to move here."
        );
      }
      await client.insert(teamMembers).values({
        teamId: toRegistration.teamId,
        userId: input.userId,
        role: "player",
        jerseyNumber: schoolMember.jerseyNumber,
      });
      clubMember = {
        role: "player",
        jerseyNumber: schoolMember.jerseyNumber,
      };
    }

    await client
      .delete(tournamentRosterMembers)
      .where(
        and(
          eq(tournamentRosterMembers.registrationId, claim.registrationId),
          eq(tournamentRosterMembers.userId, input.userId)
        )
      );

    await client.insert(tournamentRosterMembers).values({
      registrationId: toRegistration.id,
      tournamentId: toRegistration.tournamentId,
      teamId: toRegistration.teamId,
      userId: input.userId,
      role: clubMember.role,
      jerseyNumber: clubMember.jerseyNumber,
    });

    await clearRosterConfirmation(client, claim.registrationId);
    await clearRosterConfirmation(client, toRegistration.id);
  });
}

/** Club members for the editor, including who is already claimed by another team. */
export async function listClubMembersForEventRoster(
  registrationId: string,
  client: DbClient = db
): Promise<ClubMemberForEventRoster[]> {
  const [registration] = await client
    .select({
      id: registrations.id,
      teamId: registrations.teamId,
      tournamentId: registrations.tournamentId,
    })
    .from(registrations)
    .where(eq(registrations.id, registrationId))
    .limit(1);
  if (!registration) return [];

  const [clubRows, claims] = await Promise.all([
    client
      .select({
        userId: teamMembers.userId,
        role: teamMembers.role,
        jerseyNumber: teamMembers.jerseyNumber,
        fullName: users.fullName,
      })
      .from(teamMembers)
      .innerJoin(users, eq(teamMembers.userId, users.id))
      .where(eq(teamMembers.teamId, registration.teamId))
      .orderBy(
        ...teamRosterOrderBy(
          teamMembers.role,
          teamMembers.jerseyNumber,
          users.fullName
        )
      ),
    client
      .select({
        userId: tournamentRosterMembers.userId,
        registrationId: tournamentRosterMembers.registrationId,
        teamName: teams.name,
      })
      .from(tournamentRosterMembers)
      .innerJoin(teams, eq(tournamentRosterMembers.teamId, teams.id))
      .where(eq(tournamentRosterMembers.tournamentId, registration.tournamentId)),
  ]);

  const claimByUser = new Map(
    claims.map((row) => [row.userId, row] as const)
  );

  return clubRows.map((row) => {
    const claim = claimByUser.get(row.userId);
    return {
      userId: row.userId,
      fullName: row.fullName,
      role: row.role,
      jerseyNumber: row.jerseyNumber,
      onThisRoster: claim?.registrationId === registration.id,
      claimedByTeamName:
        claim && claim.registrationId !== registration.id
          ? claim.teamName
          : null,
    };
  });
}

/**
 * School roster people not yet on this club team — for tournament-side adds.
 * Empty when the team has no school.
 */
export async function listSchoolMembersForEventRoster(
  registrationId: string,
  client: DbClient = db
): Promise<SchoolMemberForEventRoster[]> {
  const [registration] = await client
    .select({
      id: registrations.id,
      teamId: registrations.teamId,
      tournamentId: registrations.tournamentId,
      schoolId: teams.schoolId,
    })
    .from(registrations)
    .innerJoin(teams, eq(registrations.teamId, teams.id))
    .where(eq(registrations.id, registrationId))
    .limit(1);
  if (!registration?.schoolId) return [];

  const [schoolRows, clubRows, claims] = await Promise.all([
    client
      .select({
        userId: schoolMembers.userId,
        fullName: users.fullName,
        jerseyNumber: users.jerseyNumber,
      })
      .from(schoolMembers)
      .innerJoin(users, eq(schoolMembers.userId, users.id))
      .where(eq(schoolMembers.schoolId, registration.schoolId))
      .orderBy(asc(users.fullName)),
    client
      .select({ userId: teamMembers.userId })
      .from(teamMembers)
      .where(eq(teamMembers.teamId, registration.teamId)),
    client
      .select({
        userId: tournamentRosterMembers.userId,
        registrationId: tournamentRosterMembers.registrationId,
        teamName: teams.name,
      })
      .from(tournamentRosterMembers)
      .innerJoin(teams, eq(tournamentRosterMembers.teamId, teams.id))
      .where(eq(tournamentRosterMembers.tournamentId, registration.tournamentId)),
  ]);

  const onClub = new Set(clubRows.map((row) => row.userId));
  const claimByUser = new Map(claims.map((row) => [row.userId, row] as const));

  return schoolRows
    .filter((row) => !onClub.has(row.userId))
    .map((row) => {
      const claim = claimByUser.get(row.userId);
      return {
        userId: row.userId,
        fullName: row.fullName,
        jerseyNumber: row.jerseyNumber,
        claimedByTeamName:
          claim && claim.registrationId !== registration.id
            ? claim.teamName
            : null,
      };
    });
}

/**
 * Add a school-roster player onto this club team and its event roster.
 * Club membership is created as player when missing.
 */
export async function addSchoolMemberToEventRoster(input: {
  registrationId: string;
  userId: string;
  actorUserId: string;
}): Promise<void> {
  await db.transaction(async (tx) => {
    const client = tx as unknown as DbClient;
    const [registration] = await client
      .select()
      .from(registrations)
      .where(eq(registrations.id, input.registrationId))
      .limit(1);
    if (!registration) {
      throw new OperationValidationError("Registration not found.");
    }

    const [tournament] = await client
      .select()
      .from(tournaments)
      .where(eq(tournaments.id, registration.tournamentId))
      .limit(1);
    if (!tournament) {
      throw new OperationValidationError("Tournament not found.");
    }
    if (!tournamentRosterEditable(tournament)) {
      throw new OperationValidationError(
        "This event roster can no longer be edited."
      );
    }
    if (
      !(await actorCanEditTournamentRoster(
        client,
        tournament,
        registration,
        input.actorUserId
      ))
    ) {
      throw new OperationValidationError(
        "Only the captain, school officers, or host can edit this event roster."
      );
    }

    const [team] = await client
      .select({ id: teams.id, schoolId: teams.schoolId })
      .from(teams)
      .where(eq(teams.id, registration.teamId))
      .limit(1);
    if (!team?.schoolId) {
      throw new OperationValidationError(
        "Only school teams can add players from a school roster."
      );
    }

    const [schoolMember] = await client
      .select({
        userId: schoolMembers.userId,
        jerseyNumber: users.jerseyNumber,
      })
      .from(schoolMembers)
      .innerJoin(users, eq(schoolMembers.userId, users.id))
      .where(
        and(
          eq(schoolMembers.schoolId, team.schoolId),
          eq(schoolMembers.userId, input.userId)
        )
      )
      .limit(1);
    if (!schoolMember) {
      throw new OperationValidationError(
        "Player must be on the school roster first."
      );
    }

    const existingClaim = await findTournamentRosterClaim(
      client,
      registration.tournamentId,
      input.userId
    );
    if (existingClaim) {
      if (existingClaim.registrationId === registration.id) {
        throw new OperationConflictError(
          "That player is already on the event roster."
        );
      }
      throw new OperationConflictError(
        `${existingClaim.teamName} already has this player for this tournament. Remove them there or use Move.`
      );
    }

    const [existingClub] = await client
      .select({
        role: teamMembers.role,
        jerseyNumber: teamMembers.jerseyNumber,
      })
      .from(teamMembers)
      .where(
        and(
          eq(teamMembers.teamId, registration.teamId),
          eq(teamMembers.userId, input.userId)
        )
      )
      .limit(1);

    let role: "captain" | "player" = "player";
    let jerseyNumber = schoolMember.jerseyNumber;
    if (existingClub) {
      role = existingClub.role;
      jerseyNumber = existingClub.jerseyNumber;
    } else {
      await client.insert(teamMembers).values({
        teamId: registration.teamId,
        userId: input.userId,
        role: "player",
        jerseyNumber: schoolMember.jerseyNumber,
      });
    }

    await client.insert(tournamentRosterMembers).values({
      registrationId: registration.id,
      tournamentId: registration.tournamentId,
      teamId: registration.teamId,
      userId: input.userId,
      role,
      jerseyNumber,
    });

    await clearRosterConfirmation(client, registration.id);
  });
}

export async function removeTournamentRosterMember(input: {
  registrationId: string;
  userId: string;
  actorUserId: string;
}): Promise<void> {
  await db.transaction(async (tx) => {
    const client = tx as unknown as DbClient;
    const [registration] = await client
      .select()
      .from(registrations)
      .where(eq(registrations.id, input.registrationId))
      .limit(1);
    if (!registration) {
      throw new OperationValidationError("Registration not found.");
    }

    const [tournament] = await client
      .select()
      .from(tournaments)
      .where(eq(tournaments.id, registration.tournamentId))
      .limit(1);
    if (!tournament) {
      throw new OperationValidationError("Tournament not found.");
    }
    if (!tournamentRosterEditable(tournament)) {
      throw new OperationValidationError(
        "This event roster can no longer be edited."
      );
    }
    if (
      !(await actorCanEditTournamentRoster(
        client,
        tournament,
        registration,
        input.actorUserId
      ))
    ) {
      throw new OperationValidationError(
        "Only the captain, school officers, or host can edit this event roster."
      );
    }

    const deleted = await client
      .delete(tournamentRosterMembers)
      .where(
        and(
          eq(tournamentRosterMembers.registrationId, registration.id),
          eq(tournamentRosterMembers.userId, input.userId)
        )
      )
      .returning({ id: tournamentRosterMembers.id });
    if (deleted.length === 0) {
      throw new OperationValidationError(
        "That player is not on the event roster."
      );
    }

    await clearRosterConfirmation(client, registration.id);
  });
}

export async function confirmTournamentRoster(input: {
  registrationId: string;
  actorUserId: string;
}): Promise<void> {
  await db.transaction(async (tx) => {
    const client = tx as unknown as DbClient;
    const [registration] = await client
      .select()
      .from(registrations)
      .where(eq(registrations.id, input.registrationId))
      .limit(1);
    if (!registration) {
      throw new OperationValidationError("Registration not found.");
    }

    const [tournament] = await client
      .select()
      .from(tournaments)
      .where(eq(tournaments.id, registration.tournamentId))
      .limit(1);
    if (!tournament) {
      throw new OperationValidationError("Tournament not found.");
    }
    if (!tournamentRosterEditable(tournament)) {
      throw new OperationValidationError(
        "This event roster can no longer be confirmed."
      );
    }
    if (
      !(await actorCanEditTournamentRoster(
        client,
        tournament,
        registration,
        input.actorUserId
      ))
    ) {
      throw new OperationValidationError(
        "Only the captain, school officers, or host can confirm this event roster."
      );
    }

    const [countRow] = await client
      .select({ count: sql<number>`count(*)::int` })
      .from(tournamentRosterMembers)
      .where(eq(tournamentRosterMembers.registrationId, registration.id));
    const rosterCount = countRow?.count ?? 0;
    if (rosterCount === 0) {
      throw new OperationValidationError(
        "Add at least one player before confirming the event roster."
      );
    }
    if (rosterCount < MIN_CONFIRMED_TOURNAMENT_ROSTER_SIZE) {
      const canBypass = await actorCanConfirmShortTournamentRoster(
        client,
        tournament,
        input.actorUserId
      );
      if (!canBypass) {
        throw new OperationValidationError(
          `Add at least ${MIN_CONFIRMED_TOURNAMENT_ROSTER_SIZE} players to confirm, or ask the host to allow a shorter roster.`
        );
      }
    }

    await client
      .update(registrations)
      .set({
        rosterConfirmedAt: sql`clock_timestamp()`,
        rosterConfirmedByUserId: input.actorUserId,
      })
      .where(eq(registrations.id, registration.id));
  });
}

export async function getRosterConfirmationByRegistrationIds(
  registrationIds: string[],
  client: DbClient = db
): Promise<Map<string, { confirmedAt: Date | null }>> {
  const map = new Map<string, { confirmedAt: Date | null }>();
  if (registrationIds.length === 0) return map;

  const rows = await client
    .select({
      id: registrations.id,
      rosterConfirmedAt: registrations.rosterConfirmedAt,
    })
    .from(registrations)
    .where(inArray(registrations.id, registrationIds));

  for (const row of rows) {
    map.set(row.id, { confirmedAt: row.rosterConfirmedAt });
  }
  return map;
}
