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

import type { MatchStatus, TeamGender, TeamRegion } from "@/types";

export type PersonalScheduleRole =
  | "playing"
  | "reffing"
  | "crew"
  | "scorekeeping";

export interface PersonalScheduleMatchContract {
  id: string;
  matchSlug: string;
  tournamentSlug: string;
  tournamentName: string;
  tournamentDate: string;
  status: MatchStatus;
  scheduledTime: string;
  warmupStart: string | null;
  teamAName: string;
  teamBName: string;
  courtName: string;
  courtLocation: string | null;
  courtDirections: string | null;
  refTeamName: string | null;
  contextLabel: string;
  gender: TeamGender;
  region: TeamRegion;
  role: PersonalScheduleRole;
  myTeamName: string | null;
}

export interface PersonalScheduleContract {
  matches: PersonalScheduleMatchContract[];
}
