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

import { db } from "@/lib/db";
import { registrations } from "@/lib/db/schema";
import { and, eq, inArray } from "drizzle-orm";
import {
  getPaymentsByRegistrationIds,
  paymentIsSettled,
} from "@/lib/tournaments/payment-compliance";
import { getTeamsWaiverSummary } from "@/lib/tournaments/waiver-compliance";

const PLAYING_REGISTRATION_STATUSES = ["confirmed", "checked_in"] as const;

export type TournamentInProgressReadinessInput = {
  id: string;
  paymentEnabled: boolean;
  waiverEnabled: boolean;
  waiverAllowDownloadPrint: boolean;
  waiverAllowThirdParty: boolean;
  waiverAllowDigitalAck: boolean;
  waiverThirdPartyUrl: string | null;
  waiverRequiredBeforeCheckIn: boolean;
};

export type TournamentInProgressReadiness = {
  ready: boolean;
  teamCount: number;
  unconfirmedRosterCount: number;
  /** null when payment is disabled for the tournament */
  unsettledPaymentCount: number | null;
  /** null when waiver is disabled for the tournament */
  incompleteWaiverCount: number | null;
  error: string | null;
};

function pluralTeams(count: number): string {
  return count === 1 ? "1 team" : `${count} teams`;
}

/** Build the blocked-status message from readiness counts (pure). */
export function formatInProgressBlockedError(input: {
  unconfirmedRosterCount: number;
  unsettledPaymentCount: number | null;
  incompleteWaiverCount: number | null;
}): string | null {
  const parts: string[] = [];

  if (input.unconfirmedRosterCount > 0) {
    parts.push(
      `confirm rosters for ${pluralTeams(input.unconfirmedRosterCount)}`
    );
  }
  if ((input.unsettledPaymentCount ?? 0) > 0) {
    parts.push(
      `settle payment (confirm or waive) for ${pluralTeams(input.unsettledPaymentCount!)}`
    );
  }
  if ((input.incompleteWaiverCount ?? 0) > 0) {
    parts.push(
      `finish waivers (or host-check off players) for ${pluralTeams(input.incompleteWaiverCount!)}`
    );
  }

  if (parts.length === 0) return null;

  if (parts.length === 1) {
    return `Before moving to In progress, ${parts[0]}.`;
  }
  if (parts.length === 2) {
    return `Before moving to In progress, ${parts[0]} and ${parts[1]}.`;
  }
  return `Before moving to In progress, ${parts.slice(0, -1).join(", ")}, and ${parts[parts.length - 1]}.`;
}

/**
 * Prerequisites for setting tournament status to `in_progress`:
 * every confirmed/checked-in team must have a confirmed roster, and when
 * payment/waiver are enabled those steps must be complete or host-checked off
 * (payment confirmed/waived; waiver completions including host override).
 */
export async function getTournamentInProgressReadiness(
  tournament: TournamentInProgressReadinessInput
): Promise<TournamentInProgressReadiness> {
  const rows = await db
    .select({
      id: registrations.id,
      teamId: registrations.teamId,
      rosterConfirmedAt: registrations.rosterConfirmedAt,
    })
    .from(registrations)
    .where(
      and(
        eq(registrations.tournamentId, tournament.id),
        inArray(registrations.status, [...PLAYING_REGISTRATION_STATUSES])
      )
    );

  const teamCount = rows.length;
  const unconfirmedRosterCount = rows.filter(
    (row) => row.rosterConfirmedAt == null
  ).length;

  let unsettledPaymentCount: number | null = null;
  if (tournament.paymentEnabled) {
    const payments = await getPaymentsByRegistrationIds(rows.map((r) => r.id));
    unsettledPaymentCount = rows.filter(
      (row) => !paymentIsSettled(payments.get(row.id))
    ).length;
  }

  let incompleteWaiverCount: number | null = null;
  if (tournament.waiverEnabled) {
    const teamIds = rows.map((row) => row.teamId);
    const summary = await getTeamsWaiverSummary(tournament, teamIds);
    incompleteWaiverCount = teamIds.filter((teamId) => {
      const team = summary.get(teamId);
      return !team || !team.complete;
    }).length;
  }

  const error = formatInProgressBlockedError({
    unconfirmedRosterCount,
    unsettledPaymentCount,
    incompleteWaiverCount,
  });

  return {
    ready: error == null,
    teamCount,
    unconfirmedRosterCount,
    unsettledPaymentCount,
    incompleteWaiverCount,
    error,
  };
}
