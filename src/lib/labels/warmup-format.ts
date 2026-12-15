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

export type WarmupFormat =
  | "none"
  | "three_three_one"
  | "three_three_one_shared"
  | "custom";

export type WarmupTeamKey = "a" | "b";

/** Phase ownership: a single team, or both for a shared serve block. */
export type WarmupPhaseTeamKey = WarmupTeamKey | "both";

export type WarmupTiming = {
  /** Per-team hitting block length in whole seconds. */
  hittingSeconds: number;
  /**
   * Serving block length in whole seconds.
   * For per-team formats this runs once per team; for shared-serve formats
   * it runs once for both teams together.
   */
  servingSeconds: number;
};

export type WarmupPhase = {
  /** Short label shown above the countdown (e.g. "Team A hitting"). */
  label: string;
  durationSeconds: number;
  teamKey: WarmupPhaseTeamKey;
  teamName: string;
  activity: "hitting" | "serving";
};

export const DEFAULT_CUSTOM_WARMUP_TIMING: WarmupTiming = {
  hittingSeconds: 3 * 60,
  servingSeconds: 60,
};

/** Max custom hitting duration (30 minutes). */
export const MAX_CUSTOM_HITTING_SECONDS = 30 * 60;
/** Max custom serving duration (15 minutes). */
export const MAX_CUSTOM_SERVING_SECONDS = 15 * 60;

const PRESET_TIMING: Record<
  Exclude<WarmupFormat, "none" | "custom">,
  WarmupTiming
> = {
  three_three_one: { hittingSeconds: 3 * 60, servingSeconds: 60 },
  three_three_one_shared: { hittingSeconds: 3 * 60, servingSeconds: 60 },
};

const WARMUP_LABELS: Record<WarmupFormat, string> = {
  none: "No warmup",
  three_three_one: "3+1 each (3 min hits, then 1 min serves per team)",
  three_three_one_shared:
    "3+3+1 (3 min hits each, then 1 min shared serves)",
  custom: "Custom…",
};

export const WARMUP_FORMATS: readonly WarmupFormat[] = [
  "none",
  "three_three_one",
  "three_three_one_shared",
  "custom",
] as const;

export function usesSharedServe(format: WarmupFormat): boolean {
  return format === "three_three_one_shared";
}

/** Format a duration for countdown / setup display (`m:ss`). */
export function formatWarmupClock(totalSeconds: number): string {
  const safe = Math.max(0, Math.floor(totalSeconds));
  const m = Math.floor(safe / 60);
  const s = safe % 60;
  return `${m}:${String(s).padStart(2, "0")}`;
}

/**
 * Keep only digits and at most one colon while typing a warmup duration.
 * Seconds are capped at two digits.
 */
export function sanitizeWarmupDurationDraft(raw: string): string {
  let out = "";
  let seenColon = false;
  for (const ch of raw) {
    if (ch >= "0" && ch <= "9") {
      if (seenColon) {
        const secondsPart = out.slice(out.indexOf(":") + 1);
        if (secondsPart.length >= 2) continue;
      }
      out += ch;
    } else if (ch === ":" && !seenColon) {
      out += ":";
      seenColon = true;
    }
  }
  return out;
}

/**
 * Parse a warmup duration draft.
 * - `3` or `3:` → 3 minutes
 * - `3:30` → 3 min 30 sec
 * - `:45` → 45 seconds
 */
export function parseWarmupDurationInput(raw: string): number | null {
  const trimmed = raw.trim();
  if (!trimmed) return null;

  if (trimmed.includes(":")) {
    const [minutesPart, secondsPart = ""] = trimmed.split(":");
    if (trimmed.indexOf(":") !== trimmed.lastIndexOf(":")) return null;
    if (secondsPart.length > 2) return null;
    const minutes = minutesPart === "" ? 0 : Number(minutesPart);
    const seconds = secondsPart === "" ? 0 : Number(secondsPart);
    if (
      !Number.isFinite(minutes) ||
      !Number.isFinite(seconds) ||
      minutes < 0 ||
      seconds < 0 ||
      seconds >= 60
    ) {
      return null;
    }
    return Math.floor(minutes) * 60 + Math.floor(seconds);
  }

  if (!/^\d+$/.test(trimmed)) return null;
  const minutes = Number(trimmed);
  if (!Number.isFinite(minutes) || minutes < 0) return null;
  return Math.floor(minutes) * 60;
}

export function resolveWarmupTiming(
  format: WarmupFormat,
  custom?: WarmupTiming | null
): WarmupTiming | null {
  if (format === "none") return null;
  if (format === "three_three_one") return PRESET_TIMING.three_three_one;
  if (format === "three_three_one_shared") {
    return PRESET_TIMING.three_three_one_shared;
  }
  return {
    hittingSeconds:
      custom?.hittingSeconds ?? DEFAULT_CUSTOM_WARMUP_TIMING.hittingSeconds,
    servingSeconds:
      custom?.servingSeconds ?? DEFAULT_CUSTOM_WARMUP_TIMING.servingSeconds,
  };
}

export function formatWarmupFormatLabel(
  format: WarmupFormat,
  custom?: WarmupTiming | null
): string {
  if (format !== "custom") return WARMUP_LABELS[format];
  const timing = resolveWarmupTiming(format, custom);
  if (!timing) return "Custom";
  return `Custom · ${formatWarmupClock(timing.hittingSeconds)}+${formatWarmupClock(timing.servingSeconds)} each`;
}

/** Total reserved warmup length in whole seconds. */
export function warmupSecondsForFormat(
  format: WarmupFormat,
  custom?: WarmupTiming | null
): number {
  const timing = resolveWarmupTiming(format, custom);
  if (!timing) return 0;
  if (usesSharedServe(format)) {
    return 2 * timing.hittingSeconds + timing.servingSeconds;
  }
  return 2 * (timing.hittingSeconds + timing.servingSeconds);
}

/**
 * Whole minutes reserved for auto-scheduling (ceil so partial minutes
 * still leave enough court turnaround).
 */
export function warmupMinutesForFormat(
  format: WarmupFormat,
  custom?: WarmupTiming | null
): number {
  const seconds = warmupSecondsForFormat(format, custom);
  if (seconds <= 0) return 0;
  return Math.ceil(seconds / 60);
}

/**
 * Ordered countdown segments for the on-court warmup timer.
 * Hitting order follows `firstTeam` (rock-paper-scissors). Shared-serve
 * formats end with one joint serving block instead of per-team serves.
 */
export function warmupPhasesForFormat(
  format: WarmupFormat,
  teamAName = "Team A",
  teamBName = "Team B",
  firstTeam: WarmupTeamKey = "a",
  custom?: WarmupTiming | null
): WarmupPhase[] {
  const timing = resolveWarmupTiming(format, custom);
  if (!timing) return [];

  const hittingSeconds = Math.max(0, timing.hittingSeconds);
  const servingSeconds = Math.max(0, timing.servingSeconds);
  if (hittingSeconds + servingSeconds <= 0) return [];

  const first =
    firstTeam === "a"
      ? { key: "a" as const, name: teamAName }
      : { key: "b" as const, name: teamBName };
  const second =
    firstTeam === "a"
      ? { key: "b" as const, name: teamBName }
      : { key: "a" as const, name: teamAName };

  if (usesSharedServe(format)) {
    const phases: WarmupPhase[] = [];
    if (hittingSeconds > 0) {
      phases.push(
        {
          label: `${first.name} hitting`,
          durationSeconds: hittingSeconds,
          teamKey: first.key,
          teamName: first.name,
          activity: "hitting",
        },
        {
          label: `${second.name} hitting`,
          durationSeconds: hittingSeconds,
          teamKey: second.key,
          teamName: second.name,
          activity: "hitting",
        }
      );
    }
    if (servingSeconds > 0) {
      phases.push({
        label: "Shared serving",
        durationSeconds: servingSeconds,
        teamKey: "both",
        teamName: "Both teams",
        activity: "serving",
      });
    }
    return phases;
  }

  const blockFor = (team: {
    key: WarmupTeamKey;
    name: string;
  }): WarmupPhase[] => {
    const phases: WarmupPhase[] = [];
    if (hittingSeconds > 0) {
      phases.push({
        label: `${team.name} hitting`,
        durationSeconds: hittingSeconds,
        teamKey: team.key,
        teamName: team.name,
        activity: "hitting",
      });
    }
    if (servingSeconds > 0) {
      phases.push({
        label: `${team.name} serving`,
        durationSeconds: servingSeconds,
        teamKey: team.key,
        teamName: team.name,
        activity: "serving",
      });
    }
    return phases;
  };

  return [...blockFor(first), ...blockFor(second)];
}
