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

/** Hosts may assign any accepted team that is not playing the match. */
export function refTeamConflictsWithMatch(
  refTeamId: string,
  match: { teamAId: string | null; teamBId: string | null }
): boolean {
  return refTeamId === match.teamAId || refTeamId === match.teamBId;
}

export function filterRefCandidateTeams<T extends { id: string }>(
  teams: T[],
  match: { teamAId: string | null; teamBId: string | null }
): T[] {
  return teams.filter(
    (team) => team.id !== match.teamAId && team.id !== match.teamBId
  );
}
