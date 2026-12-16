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
import { Check } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import {
  Card,
  CardContent,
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
import {
  MIN_CONFIRMED_TOURNAMENT_ROSTER_SIZE,
  type ClubMemberForEventRoster,
  type SchoolMemberForEventRoster,
  type TournamentRosterMember,
} from "@/lib/tournaments/tournament-roster-shared";
import { cn } from "@/lib/utils";

function MemberName({
  fullName,
  jerseyNumber,
}: {
  fullName: string;
  jerseyNumber?: number | null;
}) {
  return (
    <p className="truncate text-sm font-medium">
      {fullName}
      {jerseyNumber != null ? ` · #${jerseyNumber}` : ""}
    </p>
  );
}

export function EventRosterEditor({
  registrationId,
  tournamentSlug,
  teamName,
  confirmedAt,
  editable,
  canConfirmShortRoster = false,
  roster,
  clubMembers,
  schoolMembers,
}: {
  registrationId: string;
  tournamentSlug: string;
  teamName: string;
  confirmedAt: Date | null;
  editable: boolean;
  /** Hosts may confirm with fewer than the usual minimum. */
  canConfirmShortRoster?: boolean;
  roster: TournamentRosterMember[];
  clubMembers: ClubMemberForEventRoster[];
  schoolMembers: SchoolMemberForEventRoster[];
}) {
  const router = useRouter();
  const [pending, startTransition] = useTransition();
  const [confirming, setConfirming] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const belowMinimum = roster.length < MIN_CONFIRMED_TOURNAMENT_ROSTER_SIZE;
  const canConfirm =
    roster.length > 0 && (!belowMinimum || canConfirmShortRoster);
  const shortOfMinimum = Math.max(
    0,
    MIN_CONFIRMED_TOURNAMENT_ROSTER_SIZE - roster.length
  );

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
      <CardHeader className="space-y-2">
        <div className="flex items-center justify-between gap-3">
          <CardTitle className="min-w-0 truncate">{teamName}</CardTitle>
          <span
            className={cn(
              "inline-flex h-6 shrink-0 items-center rounded-md px-2 text-[11px] font-medium",
              confirmedAt
                ? "bg-muted/60 text-muted-foreground"
                : "bg-amber-500/15 text-amber-800 dark:text-amber-300"
            )}
          >
            {confirmedAt ? "Confirmed" : "Unconfirmed"}
          </span>
        </div>
        <p className="text-sm text-muted-foreground">
          Tournament roster is who&apos;s traveling with this team. Club
          membership is unchanged; each player can only be on one tournament
          roster.
        </p>
      </CardHeader>
      <CardContent className="space-y-5">
        {error ? (
          <p className="text-sm text-destructive" role="alert">
            {error}
          </p>
        ) : null}

        <div className="space-y-2">
          <h3 className="text-sm font-semibold">Going ({roster.length})</h3>
          {roster.length === 0 ? (
            <p className="text-sm text-muted-foreground">
              No players yet — add from the club or school roster below.
            </p>
          ) : (
            <ul className="divide-y rounded-lg border">
              {roster.map((member) => (
                <li
                  key={member.userId}
                  className="flex items-center justify-between gap-3 px-3 py-2.5"
                >
                  <div className="min-w-0">
                    <MemberName
                      fullName={member.fullName}
                      jerseyNumber={member.jerseyNumber}
                    />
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
            <h3 className="text-sm font-semibold">Add from club</h3>
            <ul className="divide-y rounded-lg border">
              {free.map((member) => (
                <li
                  key={member.userId}
                  className="flex items-center justify-between gap-3 px-3 py-2.5"
                >
                  <div className="min-w-0">
                    <MemberName
                      fullName={member.fullName}
                      jerseyNumber={member.jerseyNumber}
                    />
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
            <h3 className="text-sm font-semibold">
              On another tournament roster
            </h3>
            <p className="text-xs text-muted-foreground">
              Still on this club team, but listed as traveling with another
              team. Move them here if you manage both sides (or you&apos;re the
              host).
            </p>
            <ul className="divide-y rounded-lg border">
              {claimedElsewhere.map((member) => (
                <li
                  key={member.userId}
                  className="flex items-center justify-between gap-3 px-3 py-2.5"
                >
                  <div className="min-w-0">
                    <MemberName
                      fullName={member.fullName}
                      jerseyNumber={member.jerseyNumber}
                    />
                    <p className="truncate text-xs text-muted-foreground">
                      On {member.claimedByTeamName}&apos;s tournament roster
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

        {editable && schoolFree.length > 0 ? (
          <div className="space-y-2">
            <h3 className="text-sm font-semibold">Add from school</h3>
            <p className="text-xs text-muted-foreground">
              Adds them to this club team and its tournament roster.
            </p>
            <ul className="divide-y rounded-lg border">
              {schoolFree.map((member) => (
                <li
                  key={member.userId}
                  className="flex items-center justify-between gap-3 px-3 py-2.5"
                >
                  <MemberName
                    fullName={member.fullName}
                    jerseyNumber={member.jerseyNumber}
                  />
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
            <h3 className="text-sm font-semibold">
              School · other tournament roster
            </h3>
            <p className="text-xs text-muted-foreground">
              Not on this club team yet; already traveling with another team.
            </p>
            <ul className="divide-y rounded-lg border">
              {schoolClaimed.map((member) => (
                <li
                  key={member.userId}
                  className="flex items-center justify-between gap-3 px-3 py-2.5"
                >
                  <div className="min-w-0">
                    <MemberName fullName={member.fullName} />
                    <p className="truncate text-xs text-muted-foreground">
                      On {member.claimedByTeamName}&apos;s tournament roster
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
          <div className="space-y-1.5">
            {confirmedAt ? (
              <Button
                type="button"
                variant="secondary"
                className="min-w-[8.5rem] opacity-60"
                disabled
                aria-disabled="true"
              >
                <Check data-icon="inline-start" aria-hidden />
                Roster confirmed
              </Button>
            ) : (
              <Button
                type="button"
                className={cn("min-w-[8.5rem]", !canConfirm && "opacity-50")}
                disabled={pending || !canConfirm}
                onClick={() => {
                  setError(null);
                  setConfirming(true);
                  startTransition(async () => {
                    try {
                      const result = await confirmEventRosterAction(
                        registrationId,
                        tournamentSlug
                      );
                      if (result.error) {
                        setError(result.error);
                        return;
                      }
                      toast.success(
                        belowMinimum && canConfirmShortRoster
                          ? "Short roster confirmed by host"
                          : "Tournament roster confirmed"
                      );
                      router.refresh();
                    } finally {
                      setConfirming(false);
                    }
                  });
                }}
              >
                {confirming
                  ? "Confirming…"
                  : belowMinimum && canConfirmShortRoster
                    ? "Confirm short roster"
                    : "Confirm roster"}
              </Button>
            )}
            <p className="min-h-8 text-xs leading-4 text-muted-foreground">
              {confirmedAt
                ? "Edits clear confirmation until you confirm again."
                : roster.length === 0
                  ? "Add at least one player before confirming."
                  : belowMinimum && !canConfirmShortRoster
                    ? `Need ${shortOfMinimum} more player${shortOfMinimum === 1 ? "" : "s"} (minimum ${MIN_CONFIRMED_TOURNAMENT_ROSTER_SIZE}), or ask the host to allow a shorter roster.`
                    : belowMinimum && canConfirmShortRoster
                      ? `Fewer than ${MIN_CONFIRMED_TOURNAMENT_ROSTER_SIZE} players — confirm only if you’re allowing a short roster.`
                      : "Confirm when the traveling roster is final."}
            </p>
          </div>
        ) : (
          <p className="h-9 text-sm leading-9 text-muted-foreground">
            Locked for this stage.
          </p>
        )}
      </CardContent>
    </Card>
  );
}
