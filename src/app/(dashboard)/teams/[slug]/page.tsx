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

import { notFound, redirect } from "next/navigation";
import Link from "next/link";
import { getCurrentUser, isAdmin } from "@/lib/auth";
import { db } from "@/lib/db";
import {
  schoolMembers,
  schools,
  teamMembers,
  teams,
  users,
} from "@/lib/db/schema";
import { and, asc, eq } from "drizzle-orm";
import { teamRosterOrderBy } from "@/lib/roster/sort-roster";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Separator } from "@/components/ui/separator";
import { SmartBackLink } from "@/components/layout/smart-back-link";
import { PageHeader } from "@/components/layout/page-header";
import { TeamAttributesBadges } from "@/components/team-attributes-badges";
import { StatusBadge } from "@/components/ui/status-badge";
import { Building2, CheckCircle2 } from "lucide-react";
import { isStandaloneTeam } from "@/lib/teams/verification";
import { schoolTabUrl } from "@/app/(dashboard)/schools/[slug]/school-tab";
import { AddMemberForm } from "./add-member-form";
import { RosterRow } from "./roster-row";
import { TeamDeleteButton } from "./team-delete-button";
import type { Metadata } from "next";
import { pageMetadata } from "@/lib/metadata";

interface Props {
  params: Promise<{ slug: string }>;
}

export async function generateMetadata({
  params,
}: Pick<Props, "params">): Promise<Metadata> {
  const { slug } = await params;
  const [team] = await db
    .select({ name: teams.name })
    .from(teams)
    .where(eq(teams.slug, slug))
    .limit(1);

  return pageMetadata(team?.name ?? "Team");
}

export default async function TeamDetailPage({ params }: Props) {
  const { slug } = await params;
  const user = await getCurrentUser();
  if (!user) redirect("/login");

  const [team] = await db
    .select()
    .from(teams)
    .where(eq(teams.slug, slug))
    .limit(1);
  if (!team || team.eventTournamentId != null) notFound();

  const id = team.id;

  const [members, schoolRow, mySchoolMembership, schoolRoster] =
    await Promise.all([
      db
        .select({
          id: teamMembers.id,
          role: teamMembers.role,
          jerseyNumber: teamMembers.jerseyNumber,
          userId: users.id,
          fullName: users.fullName,
          email: users.email,
          volleyballPosition: users.volleyballPosition,
        })
        .from(teamMembers)
        .innerJoin(users, eq(teamMembers.userId, users.id))
        .where(eq(teamMembers.teamId, id))
        .orderBy(
          ...teamRosterOrderBy(
            teamMembers.role,
            teamMembers.jerseyNumber,
            users.fullName
          )
        ),
      team.schoolId
        ? db
            .select({
              id: schools.id,
              name: schools.name,
              slug: schools.slug,
              verificationStatus: schools.verificationStatus,
            })
            .from(schools)
            .where(eq(schools.id, team.schoolId))
            .limit(1)
            .then((rows) => rows[0] ?? null)
        : Promise.resolve(null),
      team.schoolId
        ? db
            .select({ role: schoolMembers.role })
            .from(schoolMembers)
            .where(
              and(
                eq(schoolMembers.schoolId, team.schoolId),
                eq(schoolMembers.userId, user.id)
              )
            )
            .limit(1)
            .then((rows) => rows[0] ?? null)
        : Promise.resolve(null),
      team.schoolId
        ? db
            .select({
              userId: users.id,
              fullName: users.fullName,
              email: users.email,
              volleyballPosition: users.volleyballPosition,
              role: schoolMembers.role,
              jerseyNumber: users.jerseyNumber,
            })
            .from(schoolMembers)
            .innerJoin(users, eq(schoolMembers.userId, users.id))
            .where(eq(schoolMembers.schoolId, team.schoolId))
            .orderBy(asc(users.fullName))
        : Promise.resolve([]),
    ]);

  const teamUserIds = new Set(members.map((m) => m.userId));
  const schoolRosterCandidates = schoolRoster.filter(
    (member) => !teamUserIds.has(member.userId)
  );

  const currentMembership = members.find((m) => m.userId === user.id);
  const isCaptain =
    currentMembership?.role === "captain" ||
    isAdmin(user) ||
    mySchoolMembership?.role === "president" ||
    mySchoolMembership?.role === "officer";

  const backFallback = schoolRow
    ? schoolTabUrl(schoolRow.slug, "teams")
    : "/teams";

  const standalone = isStandaloneTeam(team.schoolId);
  const showVerificationBanner =
    standalone && team.verificationStatus !== "verified";

  return (
    <div className="space-y-6">
      <SmartBackLink fallbackHref={backFallback}>Back</SmartBackLink>
      {showVerificationBanner && (
        <div
          className={
            team.verificationStatus === "rejected"
              ? "rounded-lg border border-destructive/40 bg-destructive/10 px-4 py-3 text-sm"
              : "rounded-lg border border-warning/40 bg-warning/10 px-4 py-3 text-sm"
          }
        >
          <p className="font-medium">
            {team.verificationStatus === "pending"
              ? "Pending admin approval"
              : "Team not approved"}
          </p>
          <p className="mt-1 text-muted-foreground">
            {team.verificationStatus === "pending"
              ? "Standalone teams must be verified before they can register for tournaments. An admin will review this team soon."
              : "This team was rejected and cannot register for tournaments. Contact an admin if you believe this was a mistake."}
          </p>
          <StatusBadge
            kind="verification"
            status={team.verificationStatus}
            className="mt-2"
          />
        </div>
      )}
      <PageHeader
        title={team.name}
        description={team.university}
        actions={
          isCaptain ? (
            <TeamDeleteButton teamId={id} teamName={team.name} />
          ) : undefined
        }
      >
        <div className="mt-2 flex flex-col gap-2.5">
          <TeamAttributesBadges gender={team.gender} region={team.region} />
          {schoolRow && (
            <Link
              href={`/schools/${schoolRow.slug}`}
              className="inline-flex h-5 max-w-full min-w-0 w-fit items-center gap-1.5 rounded-4xl border bg-muted/30 px-2 text-xs font-medium text-muted-foreground hover:bg-muted/60 hover:text-foreground"
            >
              <Building2 className="size-3 shrink-0" />
              <span className="truncate">Part of {schoolRow.name}</span>
              {schoolRow.verificationStatus === "verified" && (
                <CheckCircle2 className="size-3 shrink-0 text-success" />
              )}
            </Link>
          )}
        </div>
      </PageHeader>

      <Card>
        <CardHeader className="pb-4">
          <CardTitle>
            Roster ({members.length}{" "}
            {members.length === 1 ? "player" : "players"})
          </CardTitle>
        </CardHeader>
        <CardContent className="space-y-4">
          <div className="space-y-3">
            {members.map((member) => (
              <RosterRow
                key={member.id}
                member={member}
                isCaptain={isCaptain}
                teamId={id}
              />
            ))}
          </div>

          {isCaptain && (
            <>
              <Separator className="my-2" />
              <AddMemberForm
                teamId={id}
                teamName={team.name}
                schoolRosterCandidates={
                  schoolRow ? schoolRosterCandidates : undefined
                }
                schoolHref={
                  schoolRow ? `/schools/${schoolRow.slug}` : undefined
                }
                schoolName={schoolRow?.name}
              />
            </>
          )}
        </CardContent>
      </Card>
    </div>
  );
}
