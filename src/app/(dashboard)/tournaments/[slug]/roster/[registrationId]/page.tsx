/*
 * brackt - Collegiate club volleyball tournament hub
 * Copyright (C) 2026 Andrew Chang
 *
 * This program is free software: you can redistribute it and/or modify
 * it under the terms of the GNU General Public License as published by
 * the Free Software Foundation, either version 3 of the License, or
 * (at your option) any later version.
 */

import Link from "next/link";
import { notFound, redirect } from "next/navigation";
import type { Metadata } from "next";
import { and, eq, or } from "drizzle-orm";
import { getCurrentUser } from "@/lib/auth";
import { db } from "@/lib/db";
import {
  registrations,
  schoolMembers as schoolMembersTable,
  teamMembers,
  teams,
} from "@/lib/db/schema";
import { getTournamentBySlugIfVisible } from "@/lib/tournaments/access";
import { pageMetadata, pageTitle } from "@/lib/metadata";
import { getTournamentNameBySlug } from "@/lib/tournaments/metadata";
import {
  resolveIsTournamentOrganizer,
} from "@/lib/tournaments/permissions";
import { isTournamentArchived } from "@/lib/tournament-status";
import {
  actorCanConfirmShortTournamentRoster,
  listClubMembersForEventRoster,
  listSchoolMembersForEventRoster,
  listTournamentRosterMembers,
} from "@/lib/tournaments/tournament-roster";
import { tournamentTabUrl } from "../../constants";
import { EventRosterEditor } from "./event-roster-editor";

interface Props {
  params: Promise<{ slug: string; registrationId: string }>;
}

export async function generateMetadata({
  params,
}: Pick<Props, "params">): Promise<Metadata> {
  const { slug } = await params;
  const name = await getTournamentNameBySlug(slug);
  if (!name) return pageMetadata("Tournament roster");
  return pageMetadata(pageTitle("Tournament roster", name));
}

export default async function EventRosterPage({ params }: Props) {
  const { slug, registrationId } = await params;
  const user = await getCurrentUser();
  if (!user) redirect("/login");

  const tournament = await getTournamentBySlugIfVisible(slug, user);
  if (!tournament) notFound();

  const [registration] = await db
    .select({
      id: registrations.id,
      teamId: registrations.teamId,
      tournamentId: registrations.tournamentId,
      rosterConfirmedAt: registrations.rosterConfirmedAt,
      teamName: teams.name,
      schoolId: teams.schoolId,
    })
    .from(registrations)
    .innerJoin(teams, eq(registrations.teamId, teams.id))
    .where(
      and(
        eq(registrations.id, registrationId),
        eq(registrations.tournamentId, tournament.id)
      )
    )
    .limit(1);
  if (!registration) notFound();

  const isOrganizer = await resolveIsTournamentOrganizer(tournament, user);
  const [captain, schoolOfficer] = await Promise.all([
    db
      .select({ id: teamMembers.id })
      .from(teamMembers)
      .where(
        and(
          eq(teamMembers.teamId, registration.teamId),
          eq(teamMembers.userId, user.id),
          eq(teamMembers.role, "captain")
        )
      )
      .limit(1)
      .then((rows) => rows[0] ?? null),
    registration.schoolId
      ? db
          .select({ id: schoolMembersTable.id })
          .from(schoolMembersTable)
          .where(
            and(
              eq(schoolMembersTable.schoolId, registration.schoolId),
              eq(schoolMembersTable.userId, user.id),
              or(
                eq(schoolMembersTable.role, "president"),
                eq(schoolMembersTable.role, "officer")
              )
            )
          )
          .limit(1)
          .then((rows) => rows[0] ?? null)
      : Promise.resolve(null),
  ]);

  if (!isOrganizer && !captain && !schoolOfficer && user.role !== "admin") {
    redirect(tournamentTabUrl(slug, "teams"));
  }

  const [roster, clubMembers, schoolRosterCandidates, canConfirmShortRoster] =
    await Promise.all([
      listTournamentRosterMembers(registration.id),
      listClubMembersForEventRoster(registration.id),
      listSchoolMembersForEventRoster(registration.id),
      actorCanConfirmShortTournamentRoster(db, tournament, user.id),
    ]);

  const editable =
    !isTournamentArchived(tournament.date) &&
    (tournament.status === "draft" ||
      tournament.status === "registration_open" ||
      tournament.status === "registration_closed");

  return (
    <div className="mx-auto flex w-full max-w-2xl flex-col gap-4 px-4 py-6">
      <div>
        <Link
          href={tournamentTabUrl(slug, "teams")}
          className="text-sm text-muted-foreground underline-offset-4 hover:underline"
        >
          ← Back to teams
        </Link>
        <h1 className="mt-2 text-xl font-semibold tracking-tight">
          Tournament roster
        </h1>
        <p className="text-sm text-muted-foreground">{tournament.name}</p>
      </div>

      <EventRosterEditor
        registrationId={registration.id}
        tournamentSlug={slug}
        teamName={registration.teamName}
        confirmedAt={registration.rosterConfirmedAt}
        editable={editable}
        canConfirmShortRoster={canConfirmShortRoster}
        roster={roster}
        clubMembers={clubMembers}
        schoolMembers={schoolRosterCandidates}
      />
    </div>
  );
}
