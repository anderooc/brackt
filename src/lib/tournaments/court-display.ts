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

/** Wire-safe helpers for court metadata, formatting, and grouping. */

export const COURT_NAME_MAX_LENGTH = 80;
export const COURT_LOCATION_MAX_LENGTH = 80;
export const COURT_DIRECTIONS_MAX_LENGTH = 500;

export interface CourtLabelInput {
  name: string;
  location?: string | null;
}

export interface CourtDetailInput extends CourtLabelInput {
  directions?: string | null;
}

export interface CourtLocationGroup<T extends CourtLabelInput> {
  /** Normalized display label for the location, or null for ungrouped courts. */
  location: string | null;
  courts: T[];
}

export function normalizeCourtField(
  raw: string | null | undefined
): string | null {
  if (typeof raw !== "string") return null;
  const trimmed = raw.trim();
  return trimmed.length > 0 ? trimmed : null;
}

export function validateCourtInput(input: {
  name: string;
  location?: string | null;
  directions?: string | null;
}):
  | {
      ok: true;
      name: string;
      location: string | null;
      directions: string | null;
    }
  | { ok: false; error: string } {
  const name = input.name.trim();
  if (!name) {
    return { ok: false, error: "Court name is required." };
  }
  if (name.length > COURT_NAME_MAX_LENGTH) {
    return {
      ok: false,
      error: `Court name must be ${COURT_NAME_MAX_LENGTH} characters or fewer.`,
    };
  }

  const location = normalizeCourtField(input.location);
  if (location && location.length > COURT_LOCATION_MAX_LENGTH) {
    return {
      ok: false,
      error: `Location must be ${COURT_LOCATION_MAX_LENGTH} characters or fewer.`,
    };
  }

  const directions = normalizeCourtField(input.directions);
  if (directions && directions.length > COURT_DIRECTIONS_MAX_LENGTH) {
    return {
      ok: false,
      error: `Directions must be ${COURT_DIRECTIONS_MAX_LENGTH} characters or fewer.`,
    };
  }

  return { ok: true, name, location, directions };
}

/** Natural comparison so "Court 2" sorts before "Court 10". */
export function compareCourtNames(a: string, b: string): number {
  return a.localeCompare(b, undefined, { numeric: true, sensitivity: "base" });
}

/** Compact inline label, e.g. "Court 1 · Main Gym" or "Court 1". */
export function formatCourtLabel(court: CourtLabelInput): string {
  const loc = normalizeCourtField(court.location);
  return loc ? `${court.name} · ${loc}` : court.name;
}

/** Distinct location labels present across courts, sorted alphabetically. */
export function distinctCourtLocations<T extends CourtLabelInput>(
  courts: readonly T[]
): string[] {
  const seen = new Map<string, string>();
  for (const court of courts) {
    const loc = normalizeCourtField(court.location);
    if (!loc) continue;
    const key = loc.toLowerCase();
    if (!seen.has(key)) seen.set(key, loc);
  }
  return [...seen.values()].sort(compareCourtNames);
}

/**
 * Group courts by location (case-insensitive, preserving first-seen casing).
 * Named locations come first (sorted naturally), followed by ungrouped courts
 * (`location: null`). Courts within each group are sorted naturally by name.
 */
export function groupCourtsByLocation<T extends CourtLabelInput>(
  courts: readonly T[]
): CourtLocationGroup<T>[] {
  const buckets = new Map<string, { label: string; courts: T[] }>();
  const ungrouped: T[] = [];

  for (const court of courts) {
    const loc = normalizeCourtField(court.location);
    if (!loc) {
      ungrouped.push(court);
      continue;
    }
    const key = loc.toLowerCase();
    const existing = buckets.get(key);
    if (existing) {
      existing.courts.push(court);
    } else {
      buckets.set(key, { label: loc, courts: [court] });
    }
  }

  const groups: CourtLocationGroup<T>[] = [...buckets.values()]
    .sort((a, b) => compareCourtNames(a.label, b.label))
    .map((bucket) => ({
      location: bucket.label,
      courts: bucket.courts
        .slice()
        .sort((a, b) => compareCourtNames(a.name, b.name)),
    }));

  if (ungrouped.length > 0) {
    groups.push({
      location: null,
      courts: ungrouped.slice().sort((a, b) => compareCourtNames(a.name, b.name)),
    });
  }

  return groups;
}
