"use client";

/*
 * brackt - Collegiate club volleyball tournament hub
 * Copyright (C) 2026 Andrew Chang
 *
 * This program is free software: you can redistribute it and/or modify
 * it under the terms of the GNU General Public License as published by
 * the Free Software Foundation, either version 3 of the License, or
 * (at your option) any later version.
 */

import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { Button } from "@/components/ui/button";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import {
  addEventRosterMemberAction,
  addSchoolMemberToEventRosterAction,
  confirmEventRosterAction,
  moveEventRosterMemberAction,
  removeEventRosterMemberAction,
} from "../actions";
import type {
  ClubMemberForEventRoster,
  SchoolMemberForEventRoster,
  TournamentRosterMember,
} from "@/lib/tournaments/tournament-roster";

export function EventRosterEditor({
  registrationId,
  tournamentSlug,
  teamName,
  confirmedAt,
  editable,
  roster,
  clubMembers,
  schoolMembers,
}: {
  registrationId: string;
  tournamentSlug: string;
  teamName: string;
  confirmedAt: Date | null;
  editable: boolean;
  roster: TournamentRosterMember[];
  clubMembers: ClubMemberForEventRoster[];
  schoolMembers: SchoolMemberForEventRoster[];
}) {
  const router = useRouter();
  const [pending, startTransition] = useTransition();
  const [error, setError] = useState<string | null>(null);

  const available = clubMembers.filter((member) => !member.onThisRoster);
  const free = available.filter((member) => !member.claimedByTeamName);
  const claimedElsewhere = available.filter((member) => member.claimedByTeamName);
  const schoolFree = schoolMembers.filter((member) => !member.claimedByTeamName);
  const schoolClaimed = schoolMembers.filter((member) => member.claimedByTeamName);

  function run(
    action: () => Promise<{ error?: string; ok?: true }>
  ) {
    setError(null);
    startTransition(async () => {
      const result = await action();
      if (result.error) {
        setError(result.error);
        return;
      }
      router.refresh();
    });
  }

  return (
    <Card>
      <CardHeader>
        <CardTitle>{teamName}</CardTitle>
        <CardDescription>
          Event roster is who&apos;s going on this team. A player can only be
          on one team for this tournament. The club roster stays unchanged.{" "}
          {confirmedAt
            ? "Roster confirmed — editing clears confirmation until you confirm again."
            : "Confirm when the traveling roster is final."}
        </CardDescription>
      </CardHeader>
      <CardContent className="space-y-6">
        {error ? (
          <p className="text-sm text-destructive" role="alert">
            {error}
          </p>
        ) : null}

        <div className="space-y-2">
          <h3 className="text-sm font-semibold">Going on {teamName}</h3>
          {roster.length === 0 ? (
            <p className="text-sm text-muted-foreground">
              No players on the event roster yet. Add from the club roster
              below.
            </p>
          ) : (
            <ul className="divide-y rounded-lg border">
              {roster.map((member) => (
                <li
                  key={member.userId}
                  className="flex items-center justify-between gap-3 px-3 py-2.5"
                >
                  <div className="min-w-0">
                    <p className="truncate text-sm font-medium">
                      {member.fullName}
                      {member.jerseyNumber != null
                        ? ` · #${member.jerseyNumber}`
                        : ""}
                    </p>
                    <p className="text-xs capitalize text-muted-foreground">
                      {member.role}
                      {!member.onClubRoster ? " · not on club roster" : ""}
                    </p>
                  </div>
                  {editable ? (
                    <Button
                      type="button"
                      variant="ghost"
                      size="sm"
                      disabled={pending}
                      onClick={() =>
                        run(() =>
                          removeEventRosterMemberAction(
                            registrationId,
                            member.userId,
                            tournamentSlug
                          )
                        )
                      }
                    >
                      Remove
                    </Button>
                  ) : null}
                </li>
              ))}
            </ul>
          )}
        </div>

        {editable && free.length > 0 ? (
          <div className="space-y-2">
            <h3 className="text-sm font-semibold">Add from club roster</h3>
            <ul className="divide-y rounded-lg border">
              {free.map((member) => (
                <li
                  key={member.userId}
                  className="flex items-center justify-between gap-3 px-3 py-2.5"
                >
                  <div className="min-w-0">
                    <p className="truncate text-sm font-medium">
                      {member.fullName}
                      {member.jerseyNumber != null
                        ? ` · #${member.jerseyNumber}`
                        : ""}
                    </p>
                    <p className="text-xs capitalize text-muted-foreground">
                      {member.role}
                    </p>
                  </div>
                  <Button
                    type="button"
                    variant="outline"
                    size="sm"
                    disabled={pending}
                    onClick={() =>
                      run(() =>
                        addEventRosterMemberAction(
                          registrationId,
                          member.userId,
                          tournamentSlug
                        )
                      )
                    }
                  >
                    Add
                  </Button>
                </li>
              ))}
            </ul>
          </div>
        ) : null}

        {editable && claimedElsewhere.length > 0 ? (
          <div className="space-y-2">
            <h3 className="text-sm font-semibold">On another team</h3>
            <p className="text-xs text-muted-foreground">
              These club players are already on a different event roster.
              Move them here if you captain both sides (or are the host).
            </p>
            <ul className="divide-y rounded-lg border">
              {claimedElsewhere.map((member) => (
                <li
                  key={member.userId}
                  className="flex items-center justify-between gap-3 px-3 py-2.5"
                >
                  <div className="min-w-0">
                    <p className="truncate text-sm font-medium">
                      {member.fullName}
                      {member.jerseyNumber != null
                        ? ` · #${member.jerseyNumber}`
                        : ""}
                    </p>
                    <p className="text-xs text-muted-foreground">
                      On {member.claimedByTeamName}
                    </p>
                  </div>
                  <Button
                    type="button"
                    variant="outline"
                    size="sm"
                    disabled={pending}
                    onClick={() =>
                      run(() =>
                        moveEventRosterMemberAction(
                          registrationId,
                          member.userId,
                          tournamentSlug
                        )
                      )
                    }
                  >
                    Move here
                  </Button>
                </li>
              ))}
            </ul>
          </div>
        ) : null}

        {editable && free.length === 0 && claimedElsewhere.length === 0 ? (
          <p className="text-sm text-muted-foreground">
            Everyone on the club roster is already assigned for this event.
          </p>
        ) : null}

        {editable && schoolFree.length > 0 ? (
          <div className="space-y-2">
            <h3 className="text-sm font-semibold">Add from school roster</h3>
            <p className="text-xs text-muted-foreground">
              Adds them to the club team and this event roster in one step.
            </p>
            <ul className="divide-y rounded-lg border">
              {schoolFree.map((member) => (
                <li
                  key={member.userId}
                  className="flex items-center justify-between gap-3 px-3 py-2.5"
                >
                  <div className="min-w-0">
                    <p className="truncate text-sm font-medium">
                      {member.fullName}
                      {member.jerseyNumber != null
                        ? ` · #${member.jerseyNumber}`
                        : ""}
                    </p>
                  </div>
                  <Button
                    type="button"
                    variant="outline"
                    size="sm"
                    disabled={pending}
                    onClick={() =>
                      run(() =>
                        addSchoolMemberToEventRosterAction(
                          registrationId,
                          member.userId,
                          tournamentSlug
                        )
                      )
                    }
                  >
                    Add
                  </Button>
                </li>
              ))}
            </ul>
          </div>
        ) : null}

        {editable && schoolClaimed.length > 0 ? (
          <div className="space-y-2">
            <h3 className="text-sm font-semibold">School roster · on another team</h3>
            <ul className="divide-y rounded-lg border">
              {schoolClaimed.map((member) => (
                <li
                  key={member.userId}
                  className="flex items-center justify-between gap-3 px-3 py-2.5"
                >
                  <div className="min-w-0">
                    <p className="truncate text-sm font-medium">
                      {member.fullName}
                    </p>
                    <p className="text-xs text-muted-foreground">
                      On {member.claimedByTeamName}
                    </p>
                  </div>
                  <Button
                    type="button"
                    variant="outline"
                    size="sm"
                    disabled={pending}
                    onClick={() =>
                      run(() =>
                        moveEventRosterMemberAction(
                          registrationId,
                          member.userId,
                          tournamentSlug
                        )
                      )
                    }
                  >
                    Move here
                  </Button>
                </li>
              ))}
            </ul>
          </div>
        ) : null}

        {editable ? (
          <Button
            type="button"
            disabled={pending || roster.length === 0}
            onClick={() =>
              run(() =>
                confirmEventRosterAction(registrationId, tournamentSlug)
              )
            }
          >
            {confirmedAt ? "Re-confirm roster" : "Confirm event roster"}
          </Button>
        ) : (
          <p className="text-sm text-muted-foreground">
            This event roster is locked for the current tournament stage.
          </p>
        )}
      </CardContent>
    </Card>
  );
}
