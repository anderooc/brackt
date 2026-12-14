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
  /** Per-team hitting block length in whole minutes. */
  hittingMinutes: number;
  /**
   * Serving block length in whole minutes.
   * For per-team formats this runs once per team; for shared-serve formats
   * it runs once for both teams together.
   */
  servingMinutes: number;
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
  hittingMinutes: 3,
  servingMinutes: 1,
};

const PRESET_TIMING: Record<
  Exclude<WarmupFormat, "none" | "custom">,
  WarmupTiming
> = {
  three_three_one: { hittingMinutes: 3, servingMinutes: 1 },
  three_three_one_shared: { hittingMinutes: 3, servingMinutes: 1 },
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
    hittingMinutes:
      custom?.hittingMinutes ?? DEFAULT_CUSTOM_WARMUP_TIMING.hittingMinutes,
    servingMinutes:
      custom?.servingMinutes ?? DEFAULT_CUSTOM_WARMUP_TIMING.servingMinutes,
  };
}

export function formatWarmupFormatLabel(
  format: WarmupFormat,
  custom?: WarmupTiming | null
): string {
  if (format !== "custom") return WARMUP_LABELS[format];
  const timing = resolveWarmupTiming(format, custom);
  if (!timing) return "Custom";
  return `Custom · ${timing.hittingMinutes}+${timing.servingMinutes} each`;
}

export function warmupMinutesForFormat(
  format: WarmupFormat,
  custom?: WarmupTiming | null
): number {
  const timing = resolveWarmupTiming(format, custom);
  if (!timing) return 0;
  if (usesSharedServe(format)) {
    return 2 * timing.hittingMinutes + timing.servingMinutes;
  }
  return 2 * (timing.hittingMinutes + timing.servingMinutes);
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

  const hittingSeconds = Math.max(0, timing.hittingMinutes) * 60;
  const servingSeconds = Math.max(0, timing.servingMinutes) * 60;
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
