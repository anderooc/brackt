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

import { formatSnakeCaseLabel } from "@/lib/utils/format-label";
import {
  DEFAULT_TOURNAMENT_TIME_ZONE,
  dateISOInZone,
} from "@/lib/tournament-time";

/**
 * Shared helpers for tournament status display. "Archived" is a pure
 * date-based derived state: a tournament whose date is strictly before
 * today is treated as archived everywhere in the UI, regardless of its
 * underlying status enum value. Editing the date back to today/future
 * automatically un-archives it on the next render.
 */

/**
 * Calendar "today" for archive locks. Always Eastern Time so server HTML
 * and the hydrated client agree (no timezone hydration mismatch).
 */
export function archiveTodayISO(): string {
  return dateISOInZone(DEFAULT_TOURNAMENT_TIME_ZONE);
}

/**
 * Today as YYYY-MM-DD (Eastern Time) for date rails, min dates, and archive.
 * Same zone on server and client so SSR and hydration stay aligned.
 */
export function todayISO(): string {
  return archiveTodayISO();
}

/** Archived only when the tournament date is strictly before archive-today. */
export function isTournamentArchived(
  tournamentDate: string,
  today: string = archiveTodayISO()
): boolean {
  return tournamentDate < today;
}

const STATUS_LABEL: Record<string, string> = {
  draft: "Draft",
  registration_open: "Registration open",
  registration_closed: "Registration closed",
  in_progress: "In progress",
  completed: "Completed",
};

/**
 * Returns the label to show in a status badge. Archived overrides the
 * underlying status so users see one consistent label for old events.
 */
export function statusBadgeLabel(
  status: string,
  tournamentDate: string,
  today: string = archiveTodayISO()
): string {
  if (isTournamentArchived(tournamentDate, today)) return "Archived";
  return STATUS_LABEL[status] ?? formatSnakeCaseLabel(status);
}
