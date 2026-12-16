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

import { asc, sql, type SQL } from "drizzle-orm";
import type { AnyColumn } from "drizzle-orm";

export type RosterSortable = {
  role: string;
  jerseyNumber: number | null;
  fullName: string;
};

/**
 * Captain first, then jersey number ascending, then unnumbered players
 * alphabetically by name.
 */
export function compareTeamRosterMembers(
  a: RosterSortable,
  b: RosterSortable
): number {
  const aCaptain = a.role === "captain" ? 0 : 1;
  const bCaptain = b.role === "captain" ? 0 : 1;
  if (aCaptain !== bCaptain) return aCaptain - bCaptain;

  const aHasJersey = a.jerseyNumber != null;
  const bHasJersey = b.jerseyNumber != null;
  if (aHasJersey && bHasJersey && a.jerseyNumber !== b.jerseyNumber) {
    return (a.jerseyNumber as number) - (b.jerseyNumber as number);
  }
  if (aHasJersey !== bHasJersey) return aHasJersey ? -1 : 1;

  return a.fullName.localeCompare(b.fullName, undefined, { sensitivity: "base" });
}

export function sortTeamRosterMembers<T extends RosterSortable>(members: T[]): T[] {
  return [...members].sort(compareTeamRosterMembers);
}

/** Drizzle orderBy fragments matching {@link compareTeamRosterMembers}. */
export function teamRosterOrderBy(
  role: AnyColumn,
  jerseyNumber: AnyColumn,
  fullName: AnyColumn
): SQL[] {
  return [
    sql`CASE WHEN ${role} = 'captain' THEN 0 ELSE 1 END`,
    sql`${jerseyNumber} ASC NULLS LAST`,
    asc(fullName),
  ];
}
