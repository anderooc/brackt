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

import {
  useEffect,
  useRef,
  useState,
  startTransition,
  type ReactNode,
  type RefObject,
} from "react";
import { useRouter } from "next/navigation";
import { ArrowDown, ArrowUp, ChevronDown, Settings2 } from "lucide-react";
import {
  acknowledgePoolSettings,
  updateTournamentMatchFormat,
} from "../../actions";
import {
  formatMatchFormatHint,
  formatMatchFormatLabel,
  MATCH_FORMATS,
  type MatchFormat,
} from "@/lib/labels/match-format";
import {
  DEFAULT_CUSTOM_WARMUP_TIMING,
  formatWarmupClock,
  formatWarmupFormatLabel,
  MAX_CUSTOM_HITTING_SECONDS,
  MAX_CUSTOM_SERVING_SECONDS,
  parseWarmupDurationInput,
  sanitizeWarmupDurationDraft,
  WARMUP_FORMATS,
  warmupMinutesForFormat,
  type WarmupFormat,
} from "@/lib/labels/warmup-format";

const DURATION_INPUT_CLASS =
  "h-8 w-full px-2 text-center tabular-nums";
import {
  formatPoolTiebreakCriterionLabel,
  POOL_TIEBREAK_CRITERIA,
  type PoolTiebreakCriterion,
} from "@/lib/labels/pool-tiebreak";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { cn } from "@/lib/utils";

const TIE_BREAK_SHORT: Record<PoolTiebreakCriterion, string> = {
  match_record: "W-L",
  set_record: "Sets",
  point_diff: "Pts",
  head_to_head: "H2H",
};

const SCORE_INPUT_CLASS =
  "h-8 w-14 px-1.5 text-center tabular-nums [appearance:textfield] [&::-webkit-inner-spin-button]:appearance-none [&::-webkit-outer-spin-button]:appearance-none";

type PoolSettingsFacts = {
  match: string;
  scoring: string;
  warmup: string;
  tieBreaks: string;
};

function poolSettingsFacts({
  matchFormat,
  setStartingScore,
  setTargetScore,
  tiebreakTargetScore,
  warmupFormat,
  warmupHittingSeconds,
  warmupServingSeconds,
  poolTiebreakCriteria,
}: {
  matchFormat: MatchFormat;
  setStartingScore: number;
  setTargetScore: number;
  tiebreakTargetScore: number;
  warmupFormat: WarmupFormat;
  warmupHittingSeconds: number | null;
  warmupServingSeconds: number | null;
  poolTiebreakCriteria: PoolTiebreakCriterion[];
}): PoolSettingsFacts {
  const scoringParts = [
    setStartingScore > 0 ? `start ${setStartingScore}` : "start 0",
    `to ${setTargetScore}`,
    matchFormat === "two_with_tiebreak" ? `TB ${tiebreakTargetScore}` : null,
  ].filter(Boolean);

  return {
    match: formatMatchFormatLabel(matchFormat),
    scoring: scoringParts.join(" · "),
    warmup: formatWarmupFormatLabel(warmupFormat, {
      hittingSeconds:
        warmupHittingSeconds ?? DEFAULT_CUSTOM_WARMUP_TIMING.hittingSeconds,
      servingSeconds:
        warmupServingSeconds ?? DEFAULT_CUSTOM_WARMUP_TIMING.servingSeconds,
    }),
    tieBreaks: poolTiebreakCriteria.map((c) => TIE_BREAK_SHORT[c]).join(" › "),
  };
}

function Section({
  title,
  children,
  sectionRef,
}: {
  title: string;
  children: ReactNode;
  sectionRef?: RefObject<HTMLElement | null>;
}) {
  return (
    <section ref={sectionRef} className="space-y-2">
      <h3 className="text-xs font-semibold uppercase tracking-wide text-muted-foreground">
        {title}
      </h3>
      {children}
    </section>
  );
}

function scrollElementIntoDialogCenter(el: HTMLElement | null) {
  if (!el) return;
  // Wait a beat so expanded content has laid out inside the dialog scroller.
  window.setTimeout(() => {
    el.scrollIntoView({ behavior: "smooth", block: "center" });
  }, 40);
}

export function PoolMatchFormatPanel({
  tournamentId,
  matchFormat,
  setStartingScore,
  setTargetScore,
  tiebreakTargetScore,
  warmupFormat,
  warmupHittingSeconds,
  warmupServingSeconds,
  poolTiebreakCriteria,
  poolSettingsSavedAt,
}: {
  tournamentId: string;
  matchFormat: MatchFormat;
  setStartingScore: number;
  setTargetScore: number;
  tiebreakTargetScore: number;
  warmupFormat: WarmupFormat;
  warmupHittingSeconds: number | null;
  warmupServingSeconds: number | null;
  poolTiebreakCriteria: PoolTiebreakCriterion[];
  poolSettingsSavedAt: string | Date | null;
}) {
  const router = useRouter();
  const [open, setOpen] = useState(false);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [standingsOpen, setStandingsOpen] = useState(false);
  const [warmupSetupOpen, setWarmupSetupOpen] = useState(false);
  const [acknowledged, setAcknowledged] = useState(
    () => poolSettingsSavedAt != null
  );

  const standingsRef = useRef<HTMLElement>(null);
  const warmupSetupRef = useRef<HTMLDivElement>(null);

  const [draftFormat, setDraftFormat] = useState<MatchFormat>(matchFormat);
  const [draftStartingScore, setDraftStartingScore] = useState(
    String(setStartingScore)
  );
  const [draftTargetScore, setDraftTargetScore] = useState(
    String(setTargetScore)
  );
  const [draftTiebreakScore, setDraftTiebreakScore] = useState(
    String(tiebreakTargetScore)
  );
  const [draftWarmupFormat, setDraftWarmupFormat] =
    useState<WarmupFormat>(warmupFormat);
  const [draftHittingDuration, setDraftHittingDuration] = useState(
    formatWarmupClock(
      warmupHittingSeconds ?? DEFAULT_CUSTOM_WARMUP_TIMING.hittingSeconds
    )
  );
  const [draftServingDuration, setDraftServingDuration] = useState(
    formatWarmupClock(
      warmupServingSeconds ?? DEFAULT_CUSTOM_WARMUP_TIMING.servingSeconds
    )
  );
  const [draftTiebreakCriteria, setDraftTiebreakCriteria] = useState<
    PoolTiebreakCriterion[]
  >(poolTiebreakCriteria);

  function resetDrafts() {
    setDraftFormat(matchFormat);
    setDraftStartingScore(String(setStartingScore));
    setDraftTargetScore(String(setTargetScore));
    setDraftTiebreakScore(String(tiebreakTargetScore));
    setDraftWarmupFormat(warmupFormat);
    setDraftHittingDuration(
      formatWarmupClock(
        warmupHittingSeconds ?? DEFAULT_CUSTOM_WARMUP_TIMING.hittingSeconds
      )
    );
    setDraftServingDuration(
      formatWarmupClock(
        warmupServingSeconds ?? DEFAULT_CUSTOM_WARMUP_TIMING.servingSeconds
      )
    );
    setDraftTiebreakCriteria(poolTiebreakCriteria);
    setStandingsOpen(false);
    setWarmupSetupOpen(false);
    setError(null);
  }

  useEffect(() => {
    setAcknowledged(poolSettingsSavedAt != null);
  }, [poolSettingsSavedAt]);

  useEffect(() => {
    if (!open || !standingsOpen) return;
    scrollElementIntoDialogCenter(standingsRef.current);
  }, [open, standingsOpen]);

  useEffect(() => {
    if (!open || !warmupSetupOpen || draftWarmupFormat !== "custom") return;
    scrollElementIntoDialogCenter(warmupSetupRef.current);
  }, [open, warmupSetupOpen, draftWarmupFormat]);

  function acknowledgeReviewedSettings() {
    if (acknowledged) return;
    setAcknowledged(true);
    void acknowledgePoolSettings(tournamentId).then((result) => {
      if ("error" in result && result.error) {
        setAcknowledged(false);
        return;
      }
      startTransition(() => {
        router.refresh();
      });
    });
  }

  function closeDialog() {
    setError(null);
    acknowledgeReviewedSettings();
    setOpen(false);
  }

  function normalizeDurationDraft(
    raw: string,
    setter: (next: string) => void
  ) {
    const parsed = parseWarmupDurationInput(raw);
    if (parsed == null) return;
    setter(formatWarmupClock(parsed));
  }

  async function handleSave() {
    const startingScore = Number(draftStartingScore);
    const targetScore = Number(draftTargetScore);
    const tiebreakScore = Number(draftTiebreakScore);
    const hittingSeconds = parseWarmupDurationInput(draftHittingDuration);
    const servingSeconds = parseWarmupDurationInput(draftServingDuration);
    if (
      !Number.isFinite(startingScore) ||
      !Number.isFinite(targetScore) ||
      !Number.isFinite(tiebreakScore)
    ) {
      setError("Enter valid numbers for each score");
      return;
    }
    if (
      draftWarmupFormat === "custom" &&
      (hittingSeconds == null ||
        servingSeconds == null ||
        hittingSeconds > MAX_CUSTOM_HITTING_SECONDS ||
        servingSeconds > MAX_CUSTOM_SERVING_SECONDS ||
        hittingSeconds + servingSeconds <= 0)
    ) {
      setError("Enter hitting and serving as m:ss (for example 3:30)");
      return;
    }
    setSaving(true);
    setError(null);
    const result = await updateTournamentMatchFormat(tournamentId, {
      matchFormat: draftFormat,
      setStartingScore: startingScore,
      setTargetScore: targetScore,
      tiebreakTargetScore: tiebreakScore,
      warmupFormat: draftWarmupFormat,
      warmupHittingSeconds:
        draftWarmupFormat === "custom" ? hittingSeconds : null,
      warmupServingSeconds:
        draftWarmupFormat === "custom" ? servingSeconds : null,
      poolTiebreakCriteria: draftTiebreakCriteria,
    });
    if ("error" in result && result.error) {
      setError(result.error);
      setSaving(false);
      return;
    }
    setSaving(false);
    setAcknowledged(true);
    closeDialog();
    startTransition(() => {
      router.refresh();
    });
  }

  const parsedHittingSeconds =
    parseWarmupDurationInput(draftHittingDuration) ?? 0;
  const parsedServingSeconds =
    parseWarmupDurationInput(draftServingDuration) ?? 0;
  const customTiming = {
    hittingSeconds: parsedHittingSeconds,
    servingSeconds: parsedServingSeconds,
  };
  const facts = poolSettingsFacts({
    matchFormat,
    setStartingScore,
    setTargetScore,
    tiebreakTargetScore,
    warmupFormat,
    warmupHittingSeconds,
    warmupServingSeconds,
    poolTiebreakCriteria,
  });
  const showTiebreakTarget = draftFormat === "two_with_tiebreak";
  const warmupMinutes = warmupMinutesForFormat(
    draftWarmupFormat,
    draftWarmupFormat === "custom" ? customTiming : null
  );
  const standingsSummary = draftTiebreakCriteria
    .map((c) => TIE_BREAK_SHORT[c])
    .join(" › ");
  const showCustomWarmupSetup = draftWarmupFormat === "custom";

  return (
    <>
      <div className="rounded-lg border border-border/50 bg-muted/20 px-3 py-2">
        <div className="flex items-center justify-between gap-3">
          <div className="flex min-w-0 flex-1 items-center gap-2">
            <Settings2
              className="hidden h-3.5 w-3.5 shrink-0 text-muted-foreground/60 sm:block"
              aria-hidden
            />
            <div className="min-w-0">
              <p className="text-sm font-medium text-foreground">Pool settings</p>
              <p className="truncate text-xs text-muted-foreground">
                <span className="text-foreground/80">{facts.match}</span>
                <span className="text-muted-foreground/50"> · </span>
                <span className="text-foreground/80">{facts.scoring}</span>
                <span className="text-muted-foreground/50"> · </span>
                <span className="text-foreground/80">{facts.warmup}</span>
                <span className="text-muted-foreground/50"> · </span>
                <span className="text-foreground/80">{facts.tieBreaks}</span>
              </p>
            </div>
          </div>
          <Button
            type="button"
            variant="outline"
            size="sm"
            className="h-8 shrink-0 text-sm"
            onClick={() => {
              resetDrafts();
              setOpen(true);
            }}
          >
            Edit
          </Button>
        </div>
      </div>

      <Dialog
        open={open}
        onOpenChange={(next) => {
          if (saving && next) return;
          if (next) {
            resetDrafts();
            setOpen(true);
            return;
          }
          closeDialog();
        }}
      >
        <DialogContent
          className="flex max-h-[min(92dvh,40rem)] flex-col gap-0 overflow-hidden p-0 sm:max-w-md"
          showCloseButton={!saving}
        >
          <DialogHeader className="shrink-0 space-y-1 border-b px-4 py-3.5 pr-12">
            <DialogTitle>Pool play settings</DialogTitle>
            <DialogDescription>
              Applies to pool matches. Bracket sets always start 0–0.
            </DialogDescription>
          </DialogHeader>

          <div className="min-h-0 flex-1 space-y-5 overflow-y-auto overscroll-contain px-4 py-4">
            <Section title="Match">
              <Select
                value={draftFormat}
                onValueChange={(value) => setDraftFormat(value as MatchFormat)}
                disabled={saving}
              >
                <SelectTrigger id="pool-match-format" className="w-full">
                  <SelectValue placeholder="Choose a format">
                    {(v) =>
                      v
                        ? formatMatchFormatLabel(v as MatchFormat)
                        : "Choose a format"
                    }
                  </SelectValue>
                </SelectTrigger>
                <SelectContent
                  align="start"
                  alignItemWithTrigger={false}
                  className="w-auto min-w-(--anchor-width)"
                >
                  {MATCH_FORMATS.map((option) => (
                    <SelectItem key={option} value={option} multiline>
                      <span className="flex min-w-0 flex-col items-start gap-0.5 text-left">
                        <span className="leading-snug">
                          {formatMatchFormatLabel(option)}
                        </span>
                        <span className="text-xs font-normal leading-snug text-muted-foreground">
                          {formatMatchFormatHint(option)}
                        </span>
                      </span>
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </Section>

            <Section title="Scoring">
              <div className="flex flex-wrap items-center gap-x-2 gap-y-2 text-sm text-foreground">
                <Label
                  htmlFor="pool-set-starting-score"
                  className="font-normal text-muted-foreground"
                >
                  Start at
                </Label>
                <Input
                  id="pool-set-starting-score"
                  type="number"
                  inputMode="numeric"
                  min={0}
                  max={50}
                  value={draftStartingScore}
                  onChange={(e) => setDraftStartingScore(e.target.value)}
                  disabled={saving}
                  className={SCORE_INPUT_CLASS}
                  aria-label="Pool starting score"
                />
                <span className="text-muted-foreground">·</span>
                <Label
                  htmlFor="pool-set-target-score"
                  className="font-normal text-muted-foreground"
                >
                  Play to
                </Label>
                <Input
                  id="pool-set-target-score"
                  type="number"
                  inputMode="numeric"
                  min={5}
                  max={50}
                  value={draftTargetScore}
                  onChange={(e) => setDraftTargetScore(e.target.value)}
                  disabled={saving}
                  className={SCORE_INPUT_CLASS}
                  aria-label="Target score"
                />
                {showTiebreakTarget ? (
                  <>
                    <span className="text-muted-foreground">·</span>
                    <Label
                      htmlFor="pool-set-tiebreak-score"
                      className="font-normal text-muted-foreground"
                    >
                      TB
                    </Label>
                    <Input
                      id="pool-set-tiebreak-score"
                      type="number"
                      inputMode="numeric"
                      min={5}
                      max={30}
                      value={draftTiebreakScore}
                      onChange={(e) => setDraftTiebreakScore(e.target.value)}
                      disabled={saving}
                      className={SCORE_INPUT_CLASS}
                      aria-label="Tiebreak target score"
                    />
                  </>
                ) : null}
              </div>
            </Section>

            <Section title="Warmup">
              <Select
                value={draftWarmupFormat}
                onValueChange={(value) => {
                  const next = value as WarmupFormat;
                  setDraftWarmupFormat(next);
                  if (next === "custom") {
                    setDraftHittingDuration((current) =>
                      current.trim() === ""
                        ? formatWarmupClock(
                            DEFAULT_CUSTOM_WARMUP_TIMING.hittingSeconds
                          )
                        : current
                    );
                    setDraftServingDuration((current) =>
                      current.trim() === ""
                        ? formatWarmupClock(
                            DEFAULT_CUSTOM_WARMUP_TIMING.servingSeconds
                          )
                        : current
                    );
                  } else {
                    setWarmupSetupOpen(false);
                  }
                }}
                disabled={saving}
              >
                <SelectTrigger id="pool-warmup-format" className="w-full">
                  <SelectValue placeholder="Choose a warmup">
                    {(v) =>
                      v
                        ? formatWarmupFormatLabel(
                            v as WarmupFormat,
                            v === "custom" ? customTiming : null
                          )
                        : "Choose a warmup"
                    }
                  </SelectValue>
                </SelectTrigger>
                <SelectContent>
                  {WARMUP_FORMATS.map((option) => (
                    <SelectItem key={option} value={option}>
                      {option === "custom"
                        ? "Custom…"
                        : formatWarmupFormatLabel(option)}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>

              {showCustomWarmupSetup ? (
                <div ref={warmupSetupRef} className="space-y-2">
                  <button
                    type="button"
                    className="flex w-full items-center justify-between gap-2 rounded-md border border-border/80 bg-muted/20 px-3 py-2 text-left transition-colors hover:bg-muted/35"
                    aria-expanded={warmupSetupOpen}
                    onClick={() => setWarmupSetupOpen((prev) => !prev)}
                  >
                    <span className="min-w-0">
                      <span className="block text-sm font-medium text-foreground">
                        Warmup timer setup
                      </span>
                      <span className="block truncate text-xs text-muted-foreground">
                        Hitting {formatWarmupClock(customTiming.hittingSeconds)}{" "}
                        · Serving{" "}
                        {formatWarmupClock(customTiming.servingSeconds)} per
                        team
                      </span>
                    </span>
                    <ChevronDown
                      className={cn(
                        "h-4 w-4 shrink-0 text-muted-foreground transition-transform",
                        warmupSetupOpen && "rotate-180"
                      )}
                    />
                  </button>

                  {warmupSetupOpen ? (
                    <div className="space-y-3 rounded-md border border-border/80 bg-muted/15 px-3 py-3">
                      <p className="text-xs text-muted-foreground">
                        Enter times as m:ss. Each team runs hitting, then
                        serving.
                      </p>
                      <div className="grid grid-cols-2 gap-2">
                        <div className="space-y-1.5">
                          <Label
                            htmlFor="pool-warmup-hitting"
                            className="text-xs font-normal text-muted-foreground"
                          >
                            Hitting
                          </Label>
                          <Input
                            id="pool-warmup-hitting"
                            type="text"
                            inputMode="numeric"
                            placeholder="3:00"
                            value={draftHittingDuration}
                            onChange={(e) =>
                              setDraftHittingDuration(
                                sanitizeWarmupDurationDraft(e.target.value)
                              )
                            }
                            onBlur={() =>
                              normalizeDurationDraft(
                                draftHittingDuration,
                                setDraftHittingDuration
                              )
                            }
                            disabled={saving}
                            className={DURATION_INPUT_CLASS}
                            aria-label="Hitting time per team"
                          />
                        </div>
                        <div className="space-y-1.5">
                          <Label
                            htmlFor="pool-warmup-serving"
                            className="text-xs font-normal text-muted-foreground"
                          >
                            Serving
                          </Label>
                          <Input
                            id="pool-warmup-serving"
                            type="text"
                            inputMode="numeric"
                            placeholder="1:00"
                            value={draftServingDuration}
                            onChange={(e) =>
                              setDraftServingDuration(
                                sanitizeWarmupDurationDraft(e.target.value)
                              )
                            }
                            onBlur={() =>
                              normalizeDurationDraft(
                                draftServingDuration,
                                setDraftServingDuration
                              )
                            }
                            disabled={saving}
                            className={DURATION_INPUT_CLASS}
                            aria-label="Serving time per team"
                          />
                        </div>
                      </div>
                      <ol className="space-y-1 text-xs text-muted-foreground">
                        <li className="flex items-center justify-between gap-2 rounded-md border border-border/60 bg-background/60 px-2.5 py-1.5">
                          <span>1st team · hitting</span>
                          <span className="tabular-nums text-foreground">
                            {formatWarmupClock(customTiming.hittingSeconds)}
                          </span>
                        </li>
                        <li className="flex items-center justify-between gap-2 rounded-md border border-border/60 bg-background/60 px-2.5 py-1.5">
                          <span>1st team · serving</span>
                          <span className="tabular-nums text-foreground">
                            {formatWarmupClock(customTiming.servingSeconds)}
                          </span>
                        </li>
                        <li className="flex items-center justify-between gap-2 rounded-md border border-border/60 bg-background/60 px-2.5 py-1.5">
                          <span>2nd team · hitting</span>
                          <span className="tabular-nums text-foreground">
                            {formatWarmupClock(customTiming.hittingSeconds)}
                          </span>
                        </li>
                        <li className="flex items-center justify-between gap-2 rounded-md border border-border/60 bg-background/60 px-2.5 py-1.5">
                          <span>2nd team · serving</span>
                          <span className="tabular-nums text-foreground">
                            {formatWarmupClock(customTiming.servingSeconds)}
                          </span>
                        </li>
                      </ol>
                    </div>
                  ) : null}
                </div>
              ) : null}

              <p className="text-xs text-muted-foreground">
                {warmupMinutes === 0
                  ? "No time reserved between matches."
                  : `Reserves ${warmupMinutes} min when auto-scheduling.`}
              </p>
            </Section>

            <Section title="Standings" sectionRef={standingsRef}>
              <button
                type="button"
                className="flex w-full items-center justify-between gap-2 rounded-md border border-border/80 bg-muted/20 px-3 py-2 text-left transition-colors hover:bg-muted/35"
                aria-expanded={standingsOpen}
                onClick={() => setStandingsOpen((prev) => !prev)}
              >
                <span className="min-w-0">
                  <span className="block text-sm font-medium text-foreground">
                    Tie-break order
                  </span>
                  <span className="block truncate text-xs text-muted-foreground">
                    {standingsSummary}
                  </span>
                </span>
                <ChevronDown
                  className={cn(
                    "h-4 w-4 shrink-0 text-muted-foreground transition-transform",
                    standingsOpen && "rotate-180"
                  )}
                />
              </button>

              {standingsOpen ? (
                <div className="space-y-2 pt-1">
                  <div className="space-y-1">
                    {draftTiebreakCriteria.map((c, index) => (
                      <div
                        key={c}
                        className="flex items-center justify-between gap-2 rounded-md border border-border/70 px-2.5 py-1.5"
                      >
                        <p className="min-w-0 truncate text-sm">
                          <span className="tabular-nums text-muted-foreground">
                            {index + 1}.
                          </span>{" "}
                          {formatPoolTiebreakCriterionLabel(c)}
                        </p>
                        <div className="flex shrink-0 gap-0.5">
                          <Button
                            type="button"
                            variant="ghost"
                            size="icon"
                            className="h-7 w-7"
                            disabled={saving || index === 0}
                            onClick={() => {
                              setDraftTiebreakCriteria((current) => {
                                const next = [...current];
                                [next[index - 1], next[index]] = [
                                  next[index],
                                  next[index - 1],
                                ];
                                return next;
                              });
                            }}
                            aria-label="Move criterion up"
                          >
                            <ArrowUp className="h-3.5 w-3.5" />
                          </Button>
                          <Button
                            type="button"
                            variant="ghost"
                            size="icon"
                            className="h-7 w-7"
                            disabled={
                              saving ||
                              index === draftTiebreakCriteria.length - 1
                            }
                            onClick={() => {
                              setDraftTiebreakCriteria((current) => {
                                const next = [...current];
                                [next[index], next[index + 1]] = [
                                  next[index + 1],
                                  next[index],
                                ];
                                return next;
                              });
                            }}
                            aria-label="Move criterion down"
                          >
                            <ArrowDown className="h-3.5 w-3.5" />
                          </Button>
                        </div>
                      </div>
                    ))}
                  </div>
                  {draftTiebreakCriteria.length !==
                  POOL_TIEBREAK_CRITERIA.length ? (
                    <Button
                      type="button"
                      variant="ghost"
                      size="sm"
                      className="h-7 px-2 text-xs"
                      disabled={saving}
                      onClick={() =>
                        setDraftTiebreakCriteria([...POOL_TIEBREAK_CRITERIA])
                      }
                    >
                      Reset to defaults
                    </Button>
                  ) : null}
                </div>
              ) : null}
            </Section>

            {error ? (
              <p className="text-sm text-destructive" role="alert">
                {error}
              </p>
            ) : null}
          </div>

          <DialogFooter className="mx-0 mb-0 shrink-0 flex-col gap-2 sm:flex-col sm:space-x-0">
            <p className="w-full text-xs text-muted-foreground">
              Saving does not change sets already played.
            </p>
            <div className="flex w-full flex-wrap justify-end gap-2">
              <Button
                type="button"
                variant="outline"
                onClick={closeDialog}
                disabled={saving}
              >
                Cancel
              </Button>
              <Button
                type="button"
                onClick={() => void handleSave()}
                disabled={saving}
              >
                {saving ? "Saving…" : "Save settings"}
              </Button>
            </div>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </>
  );
}
