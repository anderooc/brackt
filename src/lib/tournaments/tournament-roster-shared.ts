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

/** Captains need this many players to confirm; hosts may override. */
export const MIN_CONFIRMED_TOURNAMENT_ROSTER_SIZE = 6;

export type TournamentRosterMember = {
  userId: string;
  fullName: string;
  role: "captain" | "player";
  jerseyNumber: number | null;
  onClubRoster: boolean;
};

export type ClubMemberForEventRoster = {
  userId: string;
  fullName: string;
  role: "captain" | "player";
  jerseyNumber: number | null;
  /** Already on this event roster. */
  onThisRoster: boolean;
  /** Other team name in this tournament, if already claimed. */
  claimedByTeamName: string | null;
};

export type SchoolMemberForEventRoster = {
  userId: string;
  fullName: string;
  jerseyNumber: number | null;
  claimedByTeamName: string | null;
};
