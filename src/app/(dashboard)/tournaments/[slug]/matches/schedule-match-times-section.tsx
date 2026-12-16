"use client";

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

import { useEffect, useMemo, useRef, useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { format as formatDate } from "date-fns";
import { ChevronDown, Clock } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Switch } from "@/components/ui/switch";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { cn } from "@/lib/utils";
import {
  DEFAULT_MATCH_INTERVAL_MINUTES,
  MAX_MATCH_INTERVAL_MINUTES,
  MIN_MATCH_INTERVAL_MINUTES,
  clampMatchIntervalMinutes,
  fillableCount,
  proposeMatchTimeFill,
  type MatchTimeFillInput,
  type MatchTimeFillRow,
} from "@/lib/utils/match-time-fill";
import type { ScheduleTimesGroupDTO } from "@/lib/utils/schedule-times-groups";
import { applyMatchTimeFill } from "./fill-actions";
import {
  isoFromClockMinutes,
  isoToMinutes,
  minutesToEntry,
  validateClockEntry,
  StartTimeClockFields,
  type ClockEntry,
} from "./start-time-clock";

function dtoToInputs(
  matches: ScheduleTimesGroupDTO["matches"]
): MatchTimeFillInput[] {
  return matches.map((match) => ({
    ...match,
    scheduledTime: match.scheduledTime ? new Date(match.scheduledTime) : null,
  }));
}

function timeLabel(iso: string): string {
  return formatDate(new Date(iso), "h:mm a");
}

function earliestScheduledIso(group: ScheduleTimesGroupDTO): string | null {
  let earliest: string | null = null;
  let earliestMs = Number.POSITIVE_INFINITY;
  for (const match of group.matches) {
    if (!match.scheduledTime || match.isBye) continue;
    const ms = new Date(match.scheduledTime).getTime();
    if (Number.isNaN(ms) || ms >= earliestMs) continue;
    earliestMs = ms;
    earliest = match.scheduledTime;
  }
  return earliest;
}

function scheduledCount(group: ScheduleTimesGroupDTO): {
  scheduled: number;
  total: number;
} {
  const playable = group.matches.filter((match) => !match.isBye);
  return {
    total: playable.length,
    scheduled: playable.filter((match) => match.scheduledTime).length,
  };
}

function rowNote(row: MatchTimeFillRow): string | null {
  if (row.kind === "locked") return "Completed or in progress, skipped";
  if (row.courtConflict) return "Court already booked at this time";
  if (row.kind === "keep" && row.currentIso) {
    return `Keeping ${timeLabel(row.currentIso)}`;
  }
  return null;
}

export function ScheduleMatchTimesSection({
  tournamentId,
  tournamentDate,
  groups,
}: {
  tournamentId: string;
  tournamentDate: string;
  groups: ScheduleTimesGroupDTO[];
}) {
  const router = useRouter();
  const [isRefreshing, startRefresh] = useTransition();
  const [open, setOpen] = useState(false);
  const [groupId, setGroupId] = useState(groups[0]?.id ?? "");
  const [intervalDraft, setIntervalDraft] = useState(
    String(DEFAULT_MATCH_INTERVAL_MINUTES)
  );
  const [overwrite, setOverwrite] = useState(false);
  const [busy, setBusy] = useState(false);
  const [clockError, setClockError] = useState<string | null>(null);
  const [pendingToast, setPendingToast] = useState<string | null>(null);
  const sawRefreshRef = useRef(false);
  const selectedGroup =
    groups.find((group) => group.id === groupId) ?? groups[0] ?? null;
  const [entry, setEntry] = useState<ClockEntry>(() =>
    minutesToEntry(isoToMinutes(selectedGroup ? earliestScheduledIso(selectedGroup) : null))
  );

  const parsedInterval = useMemo(() => {
    const trimmed = intervalDraft.trim();
    if (trimmed === "") return null;
    const next = Number(trimmed);
    if (!Number.isFinite(next)) return null;
    return next;
  }, [intervalDraft]);
  const intervalReady =
    parsedInterval != null &&
    parsedInterval >= MIN_MATCH_INTERVAL_MINUTES &&
    parsedInterval <= MAX_MATCH_INTERVAL_MINUTES;

  const counts = selectedGroup ? scheduledCount(selectedGroup) : null;
  const rows = useMemo(() => {
    if (!selectedGroup) return [];
    const parsed = validateClockEntry(entry);
    if ("error" in parsed) return [];
    const firstStart = new Date(
      isoFromClockMinutes(tournamentDate, parsed.minutes)
    );
    const proposed = proposeMatchTimeFill({
      matches: dtoToInputs(selectedGroup.matches),
      firstStart,
      // Placeholder until the host enters an interval; later waves are hidden.
      intervalMinutes: intervalReady
        ? clampMatchIntervalMinutes(parsedInterval)
        : DEFAULT_MATCH_INTERVAL_MINUTES,
      overwrite,
    });
    if (intervalReady) return proposed;
    return proposed.filter((row) => row.wave === 0);
  }, [
    selectedGroup,
    entry,
    intervalReady,
    parsedInterval,
    overwrite,
    tournamentDate,
  ]);

  const applyCount = intervalReady ? fillableCount(rows) : 0;
  /** Preview by pool (or bracket), with match times ordered inside each. */
  const poolSections = useMemo(() => {
    const order: string[] = [];
    const byPool = new Map<string, MatchTimeFillRow[]>();
    for (const row of rows) {
      const key = row.groupName;
      if (!byPool.has(key)) {
        order.push(key);
        byPool.set(key, []);
      }
      byPool.get(key)!.push(row);
    }
    return order.map((name) => {
      const poolRows = byPool.get(name) ?? [];
      poolRows.sort(
        (a, b) =>
          a.wave - b.wave ||
          a.proposedIso.localeCompare(b.proposedIso) ||
          a.label.localeCompare(b.label)
      );
      return { name, rows: poolRows };
    });
  }, [rows]);
  const multiPoolPreview = poolSections.length > 1;

  // Confirm after the page refresh finishes so match cards show new times first.
  useEffect(() => {
    if (isRefreshing) {
      sawRefreshRef.current = true;
      return;
    }
    if (!sawRefreshRef.current || !pendingToast) return;
    sawRefreshRef.current = false;
    toast.success(pendingToast);
    setPendingToast(null);
  }, [isRefreshing, pendingToast]);

  if (groups.length === 0) return null;

  function selectGroup(nextId: string) {
    const next = groups.find((group) => group.id === nextId);
    setGroupId(nextId);
    setClockError(null);
    setEntry(
      minutesToEntry(isoToMinutes(next ? earliestScheduledIso(next) : null))
    );
  }

  async function handleApply() {
    if (!selectedGroup) return;
    const parsed = validateClockEntry(entry);
    if ("error" in parsed) {
      setClockError(parsed.error);
      return;
    }
    setClockError(null);
    if (applyCount === 0) return;
    if (!intervalReady || parsedInterval == null) {
      toast.error("Enter minutes between matches.");
      return;
    }
    setBusy(true);
    const result = await applyMatchTimeFill(
      tournamentId,
      selectedGroup.scope,
      isoFromClockMinutes(tournamentDate, parsed.minutes),
      clampMatchIntervalMinutes(parsedInterval),
      overwrite
    );
    setBusy(false);
    if (result?.error) {
      toast.error(result.error);
      return;
    }
    setPendingToast(
      result.updated === 1
        ? "Updated 1 start time"
        : `Updated ${result.updated} start times`
    );
    startRefresh(() => router.refresh());
  }

  const summary =
    counts == null
      ? "No matches yet"
      : counts.scheduled === 0
        ? `${counts.total} match${counts.total === 1 ? "" : "es"} with no start times`
        : `${counts.scheduled} of ${counts.total} matches have a start time`;

  return (
    <div
      className={cn(
        "rounded-lg border border-border/50 bg-muted/20",
        open ? "col-span-full p-3" : "px-3 py-2"
      )}
    >
      <div className="flex items-center justify-between gap-3">
        <div className="flex min-w-0 flex-1 items-center gap-2">
          <Clock
            className="hidden h-3.5 w-3.5 shrink-0 text-muted-foreground/60 sm:block"
            aria-hidden
          />
          <div className="min-w-0">
            <p className="text-sm font-medium text-foreground">Schedule times</p>
            <p className="truncate text-xs text-muted-foreground">{summary}</p>
          </div>
        </div>
        <Button
          type="button"
          variant="outline"
          size="sm"
          className="h-8 shrink-0 text-sm"
          aria-expanded={open}
          onClick={() => setOpen((current) => !current)}
        >
          {open ? "Close" : "Set times"}
          <ChevronDown
            className={cn(
              "h-3.5 w-3.5 transition-transform duration-150",
              open && "rotate-180"
            )}
            aria-hidden
          />
        </Button>
      </div>

      {open && selectedGroup ? (
        <div className="mt-3 space-y-3 border-t border-border/40 pt-3">
          <p className="text-xs text-muted-foreground">
            {selectedGroup.scope.type === "division-pools"
              ? "One first start and gap for the whole division. Matching rounds across pools share a time (Pool A’s 1st and Pool B’s 1st together)."
              : "First start and gap fill this bracket. Same-round matches share a time."}
          </p>

          {groups.length > 1 && (
            <div className="space-y-1.5">
              <Label htmlFor="schedule-group">Matches</Label>
              <Select
                value={groupId}
                onValueChange={(value) => selectGroup(String(value ?? ""))}
              >
                <SelectTrigger id="schedule-group" className="w-full">
                  <SelectValue placeholder="Choose matches">
                    {(value) =>
                      groups.find((group) => group.id === value)?.label ??
                      "Choose matches"
                    }
                  </SelectValue>
                </SelectTrigger>
                <SelectContent>
                  {groups.map((group) => (
                    <SelectItem key={group.id} value={group.id}>
                      {group.label}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
          )}

          <div className="grid gap-3 md:grid-cols-[auto_minmax(0,1fr)] md:items-start">
            <div className="space-y-1.5">
              <Label>First start time</Label>
              <StartTimeClockFields
                idPrefix="schedule-start"
                entry={entry}
                disabled={busy}
                error={clockError}
                onChange={(next) => {
                  setClockError(null);
                  setEntry(next);
                }}
              />
            </div>

            <div className="grid gap-3 sm:grid-cols-2 md:grid-cols-1 lg:grid-cols-2">
              <div className="space-y-1.5">
                <Label htmlFor="schedule-interval">Minutes between matches</Label>
                <Input
                  id="schedule-interval"
                  type="text"
                  inputMode="numeric"
                  placeholder={`${DEFAULT_MATCH_INTERVAL_MINUTES}`}
                  value={intervalDraft}
                  disabled={busy}
                  onChange={(e) => {
                    const next = e.target.value;
                    if (next !== "" && !/^\d*$/.test(next)) return;
                    setIntervalDraft(next);
                  }}
                  onBlur={() => {
                    if (intervalDraft.trim() === "") return;
                    const next = Number(intervalDraft);
                    if (!Number.isFinite(next)) {
                      setIntervalDraft("");
                      return;
                    }
                    setIntervalDraft(
                      String(clampMatchIntervalMinutes(next))
                    );
                  }}
                />
              </div>
              <div className="flex items-center justify-between gap-3 rounded-lg border bg-background/60 px-3 py-2 sm:self-end">
                <Label
                  htmlFor="schedule-overwrite"
                  className="text-sm font-medium"
                >
                  Overwrite existing
                </Label>
                <Switch
                  id="schedule-overwrite"
                  checked={overwrite}
                  disabled={busy}
                  onCheckedChange={setOverwrite}
                />
              </div>
            </div>
          </div>

          {rows.some((row) => row.kind === "locked") && (
            <p className="text-xs text-muted-foreground">
              Completed and in-progress matches stay as they are.
            </p>
          )}

          <div
            className={cn(
              "max-h-48 space-y-3 overflow-y-auto pr-1 md:max-h-56",
              multiPoolPreview && "md:columns-2 md:gap-x-6"
            )}
          >
            {poolSections.length === 0 ? (
              <p className="text-sm text-muted-foreground">
                Enter a first start time to preview the schedule.
              </p>
            ) : (
              <>
                {poolSections.map((section) => (
                  <section
                    key={section.name}
                    className="mb-1 break-inside-avoid space-y-1"
                  >
                    {multiPoolPreview ||
                    selectedGroup.scope.type === "division-pools" ? (
                      <h3 className="text-sm font-semibold text-foreground">
                        {section.name}
                      </h3>
                    ) : null}
                    <ul className="space-y-0.5">
                      {section.rows.map((row) => {
                        const note = rowNote(row);
                        return (
                          <li
                            key={row.matchId}
                            className={
                              row.kind === "apply"
                                ? "text-sm"
                                : "text-sm text-muted-foreground"
                            }
                          >
                            <span className="font-medium tabular-nums">
                              {timeLabel(row.proposedIso)}
                            </span>
                            <span className="text-muted-foreground"> · </span>
                            {row.label}
                            {note ? (
                              <span className="text-muted-foreground">
                                {" "}
                                ({note})
                              </span>
                            ) : null}
                          </li>
                        );
                      })}
                    </ul>
                  </section>
                ))}
                {!intervalReady ? (
                  <p className="text-sm text-muted-foreground">
                    Enter minutes between matches to preview later times.
                  </p>
                ) : null}
              </>
            )}
          </div>

          <div className="flex justify-end">
            <Button
              type="button"
              disabled={busy || applyCount === 0 || !intervalReady}
              onClick={() => void handleApply()}
            >
              {busy
                ? "Updating…"
                : !intervalReady
                  ? "Enter minutes between"
                  : applyCount === 0
                    ? "Nothing to update"
                    : applyCount === 1
                      ? "Apply 1 time"
                      : `Apply ${applyCount} times`}
            </Button>
          </div>
        </div>
      ) : null}
    </div>
  );
}
