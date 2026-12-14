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

import { startTransition, useEffect, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogFooter,
} from "@/components/ui/dialog";
import { ChevronDown, Plus, Pencil, X } from "lucide-react";
import {
  addDivisions,
  removeDivision,
  updateDivision,
  setCourtsForDivision,
} from "../actions";
import { Spinner } from "@/components/ui/spinner";
import { cn } from "@/lib/utils";
import {
  formatPlayFormatLabel,
  playFormatDescription,
  type PlayFormat,
} from "@/lib/labels/play-format";
import { formatTeamGender } from "@/lib/labels/team";
import type { TeamGender } from "@/types";
import { toast } from "sonner";

interface Division {
  id: string;
  name: string;
  format: string;
}

interface TournamentCourt {
  id: string;
  name: string;
  location?: string | null;
  /** Pools this court is linked to (may be several) */
  divisionIds: string[];
}

/** Next unused "{Men's|Women's} A/B/…" labels for the add form. */
function suggestPoolNames(
  gender: TeamGender,
  existingNames: string[],
  count: number
): string[] {
  const prefix = formatTeamGender(gender);
  const used = new Set(
    existingNames.map((name) => name.trim().toLowerCase()).filter(Boolean)
  );
  const suggestions: string[] = [];
  let index = 0;
  while (suggestions.length < count) {
    const suffix =
      index < 26
        ? String.fromCharCode(65 + index)
        : String(index + 1);
    const candidate = `${prefix} ${suffix}`;
    const key = candidate.toLowerCase();
    if (!used.has(key)) {
      suggestions.push(candidate);
      used.add(key);
    }
    index += 1;
  }
  return suggestions;
}

function snapshotTournamentData(
  divs: Division[],
  courts: TournamentCourt[]
) {
  return JSON.stringify({
    divisions: divs
      .map((d) => ({
        id: d.id,
        name: d.name,
        format: d.format,
      }))
      .sort((a, b) => a.id.localeCompare(b.id)),
    courts: courts
      .map((c) => ({
        id: c.id,
        divisionIds: [...c.divisionIds].sort(),
      }))
      .sort((a, b) => a.id.localeCompare(b.id)),
  });
}

export function PoolManager({
  tournamentId,
  gender,
  playFormat,
  divisions,
  tournamentCourts,
  isOrganizer,
  compactEmpty = false,
}: {
  tournamentId: string;
  gender: TeamGender;
  playFormat: PlayFormat;
  divisions: Division[];
  tournamentCourts: TournamentCourt[];
  isOrganizer: boolean;
  compactEmpty?: boolean;
}) {
  const router = useRouter();
  const [showForm, setShowForm] = useState(false);
  const [addNames, setAddNames] = useState<string[]>([""]);
  const [addCourtIds, setAddCourtIds] = useState<Set<string>[]>(() => [
    new Set(),
  ]);
  const [addCourtsOpen, setAddCourtsOpen] = useState<boolean[]>([false]);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [editing, setEditing] = useState<Division | null>(null);
  const [editError, setEditError] = useState<string | null>(null);
  const [editSubmitting, setEditSubmitting] = useState(false);
  const [awaitingFreshProps, setAwaitingFreshProps] = useState(false);
  const preSaveSnapshotRef = useRef<string | null>(null);
  const [assignedCourtIds, setAssignedCourtIds] = useState<Set<string>>(
    () => new Set()
  );
  const [editCourtsOpen, setEditCourtsOpen] = useState(false);
  const [removingDivisionId, setRemovingDivisionId] = useState<string | null>(
    null
  );
  const [divisionToRemove, setDivisionToRemove] = useState<Division | null>(null);
  const [removeError, setRemoveError] = useState<string | null>(null);
  const [highlightDivisionId, setHighlightDivisionId] = useState<string | null>(
    null
  );
  const [pendingAddedDivisionId, setPendingAddedDivisionId] = useState<string | null>(
    null
  );
  const addDivisionToastIdRef = useRef<string | number | null>(null);
  const pendingAddCountRef = useRef(1);
  const addFormRef = useRef<HTMLDivElement>(null);
  const poolNamePlaceholder = suggestPoolNames(gender, [], 1)[0] ?? "Pool A";

  useEffect(() => {
    if (!highlightDivisionId) return;
    const found = divisions.some((d) => d.id === highlightDivisionId);
    if (!found) return;
    // Keep the highlight long enough for the enter animation + ring pulse to finish.
    const t = window.setTimeout(() => setHighlightDivisionId(null), 1400);
    return () => window.clearTimeout(t);
  }, [divisions, highlightDivisionId]);

  useEffect(() => {
    if (!highlightDivisionId) return;
    const t = window.setTimeout(() => setHighlightDivisionId(null), 8000);
    return () => window.clearTimeout(t);
  }, [highlightDivisionId]);

  useEffect(() => {
    if (pendingAddedDivisionId == null || addDivisionToastIdRef.current == null) {
      return;
    }
    const isVisible = divisions.some((d) => d.id === pendingAddedDivisionId);
    if (!isVisible) return;
    toast.success(
      pendingAddCountRef.current > 1 ? "Pools added" : "Pool added",
      { id: addDivisionToastIdRef.current }
    );
    addDivisionToastIdRef.current = null;
    queueMicrotask(() => setPendingAddedDivisionId(null));
  }, [divisions, pendingAddedDivisionId]);

  function openAddForm() {
    setError(null);
    setAddNames(
      suggestPoolNames(
        gender,
        divisions.map((division) => division.name),
        1
      )
    );
    setAddCourtIds([new Set()]);
    setAddCourtsOpen([false]);
    setShowForm(true);
  }

  function resetAddForm() {
    setShowForm(false);
    setError(null);
    setAddNames([""]);
    setAddCourtIds([new Set()]);
    setAddCourtsOpen([false]);
  }

  function toggleAddCourt(poolIndex: number, courtId: string) {
    setAddCourtIds((prev) =>
      prev.map((ids, index) => {
        if (index !== poolIndex) return ids;
        const next = new Set(ids);
        if (next.has(courtId)) next.delete(courtId);
        else next.add(courtId);
        return next;
      })
    );
  }

  useEffect(() => {
    if (!showForm) return;
    const frame = window.requestAnimationFrame(() => {
      addFormRef.current?.scrollIntoView({
        behavior: "smooth",
        block: "center",
      });
    });
    return () => window.cancelAnimationFrame(frame);
  }, [showForm]);

  useEffect(() => {
    if (!awaitingFreshProps || preSaveSnapshotRef.current == null) return;
    const now = snapshotTournamentData(divisions, tournamentCourts);
    if (now === preSaveSnapshotRef.current) return;
    preSaveSnapshotRef.current = null;
    queueMicrotask(() => {
      setAwaitingFreshProps(false);
      setEditSubmitting(false);
      setEditing(null);
    });
  }, [divisions, tournamentCourts, awaitingFreshProps]);

  useEffect(() => {
    if (!awaitingFreshProps) return;
    const id = window.setTimeout(() => {
      preSaveSnapshotRef.current = null;
      setAwaitingFreshProps(false);
      setEditSubmitting(false);
      setEditing(null);
    }, 8000);
    return () => window.clearTimeout(id);
  }, [awaitingFreshProps]);

  useEffect(() => {
    if (removingDivisionId == null) return;
    const stillThere = divisions.some((d) => d.id === removingDivisionId);
    if (!stillThere) {
      queueMicrotask(() => setRemovingDivisionId(null));
    }
  }, [divisions, removingDivisionId]);

  useEffect(() => {
    if (removingDivisionId == null) return;
    const id = window.setTimeout(() => setRemovingDivisionId(null), 12000);
    return () => window.clearTimeout(id);
  }, [removingDivisionId]);

  function openEditDialog(div: Division) {
    setEditing(div);
    setEditError(null);
    setEditCourtsOpen(false);
    setAssignedCourtIds(
      new Set(
        tournamentCourts
          .filter((c) => c.divisionIds.includes(div.id))
          .map((c) => c.id)
      )
    );
  }

  async function handleAdd(formData: FormData) {
    const nameCount = addNames.map((name) => name.trim()).filter(Boolean).length;
    pendingAddCountRef.current = Math.max(1, nameCount);
    setLoading(true);
    setError(null);
    addDivisionToastIdRef.current = toast.loading(
      nameCount > 1 ? `Adding ${nameCount} pools...` : "Adding pool..."
    );
    const result = await addDivisions(tournamentId, formData);
    if (result?.error) {
      setError(result.error);
      setPendingAddedDivisionId(null);
      if (addDivisionToastIdRef.current != null) {
        toast.error(
          nameCount > 1 ? "Could not add pools" : "Could not add pool",
          { id: addDivisionToastIdRef.current }
        );
        addDivisionToastIdRef.current = null;
      }
      setLoading(false);
      return;
    }
    if ("success" in result && result.success && "id" in result) {
      setHighlightDivisionId(result.id);
      setPendingAddedDivisionId(result.id);
      resetAddForm();
      if ("warning" in result && typeof result.warning === "string") {
        toast.warning(result.warning);
      }
      startTransition(() => {
        router.refresh();
      });
    }
    setLoading(false);
  }

  async function handleEditSubmit(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    if (!editing) return;
    const preSaveSnapshot = snapshotTournamentData(
      divisions,
      tournamentCourts
    );
    const formData = new FormData(e.currentTarget);
    setEditSubmitting(true);
    setEditError(null);
    const result = await updateDivision(tournamentId, editing.id, formData);
    if (result?.error) {
      setEditError(result.error);
      setEditSubmitting(false);
      return;
    }
    const courtResult = await setCourtsForDivision(
      tournamentId,
      editing.id,
      [...assignedCourtIds]
    );
    if (courtResult?.error) {
      setEditError(courtResult.error);
      setEditSubmitting(false);
      return;
    }
    preSaveSnapshotRef.current = preSaveSnapshot;
    setAwaitingFreshProps(true);
    startTransition(() => {
      router.refresh();
    });
  }

  function divisionNameFor(id: string | null) {
    if (!id) return null;
    return divisions.find((d) => d.id === id)?.name ?? null;
  }

  function requestRemoveDivision(division: Division) {
    if (removeBusy) return;
    setDivisionToRemove(division);
  }

  async function confirmRemoveDivision() {
    if (!divisionToRemove) return;
    const divisionId = divisionToRemove.id;
    setRemoveError(null);
    setDivisionToRemove(null);
    setRemovingDivisionId(divisionId);
    const result = await removeDivision(tournamentId, divisionId);
    if (result?.error) {
      setRemoveError(result.error);
      setRemovingDivisionId(null);
      return;
    }
    startTransition(() => {
      router.refresh();
    });
  }

  const removeBusy = removingDivisionId !== null;

  return (
    <div className={compactEmpty ? "space-y-2" : "space-y-4"}>
      <p
        className="text-sm text-muted-foreground"
        title={playFormatDescription(playFormat)}
      >
        Format:{" "}
        <span className="font-medium text-foreground">
          {formatPlayFormatLabel(playFormat)}
        </span>
      </p>
      {removeError && (
        <p className="text-sm text-destructive" role="alert">
          {removeError}
        </p>
      )}
      {divisions.length === 0 && !showForm ? (
        <Card size="sm">
          <CardContent
            className={cn(
              "text-center",
              compactEmpty ? "py-4" : "py-8"
            )}
          >
            <p
              className={
                compactEmpty ? "text-sm text-muted-foreground" : "text-muted-foreground"
              }
            >
              No pools configured yet.
            </p>
            {isOrganizer && (
              <Button
                className={compactEmpty ? "mt-2" : "mt-3"}
                variant="outline"
                size={compactEmpty ? "sm" : "default"}
                disabled={removeBusy}
                onClick={openAddForm}
              >
                <Plus className="mr-2 h-4 w-4" />
                Add Pool
              </Button>
            )}
          </CardContent>
        </Card>
      ) : (
        <>
          <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
            {divisions.map((div) => {
              const isRemoving = removingDivisionId === div.id;
              const isHighlighted = highlightDivisionId === div.id;
              const poolCourts = tournamentCourts.filter((court) =>
                court.divisionIds.includes(div.id)
              );
              const courtLine =
                poolCourts.length > 0
                  ? poolCourts.map((court) => court.name).join(" · ")
                  : null;
              return (
                <Card
                  key={div.id}
                  data-ss-animate={isHighlighted ? "enter" : undefined}
                  style={
                    isHighlighted
                      ? {
                          animation:
                            "ui-enter-soft 520ms cubic-bezier(0.22, 1, 0.36, 1) both",
                        }
                      : undefined
                  }
                  className={cn(
                    "relative overflow-hidden transition-[box-shadow,transform] duration-300",
                    isRemoving && "ring-1 ring-primary/25",
                    isHighlighted &&
                      "shadow-lg shadow-primary/20 ring-2 ring-primary/70"
                  )}
                >
                  <CardHeader className="pb-2">
                    <div className="flex items-center justify-between gap-2">
                      <CardTitle className="text-base">{div.name}</CardTitle>
                      {isOrganizer && (
                        <div className="flex shrink-0 gap-0.5">
                          <Button
                            variant="ghost"
                            size="icon"
                            className="h-7 w-7"
                            disabled={removeBusy}
                            onClick={() => openEditDialog(div)}
                            aria-label="Edit pool"
                          >
                            <Pencil className="h-3.5 w-3.5" />
                          </Button>
                          <Button
                            variant="ghost"
                            size="icon"
                            className="h-7 w-7"
                            disabled={removeBusy}
                            onClick={() => requestRemoveDivision(div)}
                            aria-label="Remove pool"
                          >
                            <X className="h-3.5 w-3.5" />
                          </Button>
                        </div>
                      )}
                    </div>
                    {courtLine ? (
                      <p className="truncate text-xs text-muted-foreground">
                        {courtLine}
                      </p>
                    ) : null}
                  </CardHeader>
                  {isRemoving && (
                    <div
                      className="absolute inset-0 z-10 flex flex-col items-center justify-center gap-1.5 bg-background/80 p-2 backdrop-blur-[2px]"
                      style={{ animation: "ui-fade-in 180ms ease-out both" }}
                      aria-busy="true"
                      aria-live="polite"
                    >
                      <Spinner size={20} />
                      <p className="text-center text-xs font-medium text-foreground">
                        Removing…
                      </p>
                      <div
                        className="relative h-0.5 w-[min(5rem,70%)] overflow-hidden rounded-full bg-muted/90"
                        aria-hidden
                      >
                        <div className="absolute inset-y-0 left-0 w-2/5 rounded-full bg-primary [animation:division-save-bar_1.05s_ease-in-out_infinite]" />
                      </div>
                    </div>
                  )}
                </Card>
              );
            })}
          </div>

          {isOrganizer && !showForm && (
            <Button
              variant="outline"
              disabled={removeBusy}
              onClick={openAddForm}
            >
              <Plus className="mr-2 h-4 w-4" />
              Add Pool
            </Button>
          )}
        </>
      )}

      {showForm && (
        <Card
          ref={addFormRef}
          className="relative overflow-hidden scroll-mt-6"
          style={{
            animation:
              "ui-enter-soft 320ms cubic-bezier(0.22, 1, 0.36, 1) both",
          }}
        >
          {loading && (
            <div
              className="absolute inset-0 z-10 flex cursor-wait flex-col items-center justify-center gap-3 bg-background/85 p-4 backdrop-blur-sm ring-1 ring-inset ring-border/40"
              style={{ animation: "ui-fade-in 180ms ease-out both" }}
              aria-busy="true"
              aria-live="polite"
            >
              <Spinner size={32} />
              <p className="text-center text-sm font-medium text-foreground drop-shadow-sm">
                {pendingAddCountRef.current > 1
                  ? "Adding pools…"
                  : "Adding pool…"}
              </p>
              <div
                className="relative h-1 w-36 max-w-[85%] overflow-hidden rounded-full bg-muted/90 shadow-sm"
                aria-hidden
              >
                <div className="absolute inset-y-0 left-0 w-2/5 rounded-full bg-primary [animation:division-save-bar_1.05s_ease-in-out_infinite]" />
              </div>
            </div>
          )}
          <CardHeader>
            <CardTitle className="text-base">
              {addNames.length > 1 ? "New pools" : "New pool"}
            </CardTitle>
          </CardHeader>
          <CardContent>
            <form action={handleAdd} className="space-y-3">
              <fieldset
                disabled={loading}
                className="min-w-0 space-y-3 border-0 p-0"
              >
              <div className="space-y-2">
                <div className="flex items-center justify-between gap-2">
                  <Label>Pool names</Label>
                  <Button
                    type="button"
                    size="sm"
                    variant="ghost"
                    className="h-7 px-2"
                    onClick={() => {
                      const next = suggestPoolNames(
                        gender,
                        [
                          ...divisions.map((division) => division.name),
                          ...addNames,
                        ],
                        1
                      )[0];
                      setAddNames((prev) => [...prev, next ?? ""]);
                      setAddCourtIds((prev) => [...prev, new Set()]);
                      setAddCourtsOpen((prev) => [...prev, false]);
                    }}
                  >
                    <Plus className="mr-1 h-3.5 w-3.5" />
                    Add another
                  </Button>
                </div>
                <div className="space-y-3">
                  {addNames.map((name, index) => {
                    const selectedCourts = addCourtIds[index] ?? new Set();
                    const courtsOpen = addCourtsOpen[index] ?? false;
                    const selectedCount = selectedCourts.size;
                    return (
                      <div
                        key={`add-pool-name-${index}`}
                        className="space-y-1.5 rounded-md border border-border/70 p-2.5"
                      >
                        <div className="flex gap-2">
                          <Input
                            id={index === 0 ? "div-name" : undefined}
                            name="name"
                            value={name}
                            onChange={(event) => {
                              const value = event.target.value;
                              setAddNames((prev) =>
                                prev.map((entry, entryIndex) =>
                                  entryIndex === index ? value : entry
                                )
                              );
                            }}
                            placeholder={
                              suggestPoolNames(gender, [], index + 1)[index] ??
                              poolNamePlaceholder
                            }
                            required
                            aria-label={`Pool name ${index + 1}`}
                          />
                          {addNames.length > 1 ? (
                            <Button
                              type="button"
                              size="icon-sm"
                              variant="ghost"
                              className="shrink-0"
                              aria-label={`Remove pool name ${index + 1}`}
                              onClick={() => {
                                setAddNames((prev) =>
                                  prev.filter(
                                    (_, entryIndex) => entryIndex !== index
                                  )
                                );
                                setAddCourtIds((prev) =>
                                  prev.filter(
                                    (_, entryIndex) => entryIndex !== index
                                  )
                                );
                                setAddCourtsOpen((prev) =>
                                  prev.filter(
                                    (_, entryIndex) => entryIndex !== index
                                  )
                                );
                              }}
                            >
                              <X className="h-3.5 w-3.5" />
                            </Button>
                          ) : null}
                        </div>
                        {[...selectedCourts].map((courtId) => (
                          <input
                            key={`${index}-${courtId}`}
                            type="hidden"
                            name={`courtId.${index}`}
                            value={courtId}
                          />
                        ))}
                        {tournamentCourts.length > 0 ? (
                          <div className="space-y-1.5">
                            <button
                              type="button"
                              className="flex w-full items-center justify-between gap-2 rounded-md px-1 py-1 text-left text-xs font-medium text-muted-foreground transition-colors hover:text-foreground"
                              aria-expanded={courtsOpen}
                              onClick={() => {
                                setAddCourtsOpen((prev) =>
                                  prev.map((open, entryIndex) =>
                                    entryIndex === index ? !open : open
                                  )
                                );
                              }}
                            >
                              <span>
                                Courts
                                {selectedCount > 0
                                  ? ` · ${selectedCount} selected`
                                  : " · optional"}
                              </span>
                              <ChevronDown
                                className={cn(
                                  "h-3.5 w-3.5 shrink-0 transition-transform",
                                  courtsOpen && "rotate-180"
                                )}
                              />
                            </button>
                            {courtsOpen ? (
                              <div className="max-h-36 space-y-2 overflow-y-auto rounded-md border border-border bg-muted/20 p-2.5">
                                {tournamentCourts.map((court) => {
                                  const otherLabels = court.divisionIds
                                    .map((did) => divisionNameFor(did))
                                    .filter((n): n is string => Boolean(n));
                                  const otherSummary =
                                    otherLabels.length > 0
                                      ? otherLabels.join(", ")
                                      : null;
                                  return (
                                    <label
                                      key={court.id}
                                      className="flex cursor-pointer items-start gap-2 text-sm"
                                    >
                                      <input
                                        type="checkbox"
                                        className="mt-0.5 size-4 shrink-0 rounded border-input"
                                        checked={selectedCourts.has(court.id)}
                                        onChange={() =>
                                          toggleAddCourt(index, court.id)
                                        }
                                      />
                                      <span>
                                        <span className="font-medium">
                                          {court.name}
                                          {court.location ? (
                                            <span className="font-normal text-muted-foreground">
                                              {" "}
                                              · {court.location}
                                            </span>
                                          ) : null}
                                        </span>
                                        {otherSummary ? (
                                          <span className="block text-xs text-muted-foreground">
                                            Also in: {otherSummary}
                                          </span>
                                        ) : null}
                                      </span>
                                    </label>
                                  );
                                })}
                              </div>
                            ) : null}
                          </div>
                        ) : null}
                      </div>
                    );
                  })}
                </div>
              </div>
              {error && (
                <p className="text-sm text-destructive">{error}</p>
              )}
              <div className="flex gap-2">
                <Button
                  type="submit"
                  disabled={loading}
                  aria-busy={loading}
                  aria-label={
                    loading
                      ? pendingAddCountRef.current > 1
                        ? "Adding pools"
                        : "Adding pool"
                      : undefined
                  }
                  className={cn(
                    "shrink-0",
                    loading
                      ? "size-11 min-h-11 min-w-11 rounded-full p-0"
                      : "min-w-[8.75rem]"
                  )}
                >
                  {loading ? (
                    <Spinner size={26} variant="onPrimary" />
                  ) : addNames.filter((name) => name.trim()).length > 1 ? (
                    `Add ${addNames.filter((name) => name.trim()).length} pools`
                  ) : (
                    "Add Pool"
                  )}
                </Button>
                <Button
                  type="button"
                  variant="ghost"
                  disabled={loading}
                  onClick={resetAddForm}
                >
                  Cancel
                </Button>
              </div>
              </fieldset>
            </form>
          </CardContent>
        </Card>
      )}

      <Dialog
        open={editing !== null}
        onOpenChange={(open) => {
          if (!open && editSubmitting) return;
          if (!open) {
            setEditing(null);
            setEditSubmitting(false);
            setAwaitingFreshProps(false);
            preSaveSnapshotRef.current = null;
          }
        }}
      >
        <DialogContent
          className="overflow-hidden sm:max-w-md"
          showCloseButton={!editSubmitting}
        >
          <div className="relative">
            <div
              className={cn(
                "transition-[filter] duration-200 ease-out",
                editSubmitting &&
                  "pointer-events-none select-none blur-[3px]"
              )}
            >
              <DialogHeader className="pb-1">
                <DialogTitle>Edit pool</DialogTitle>
              </DialogHeader>
              {editing && (
                <form onSubmit={handleEditSubmit} className="mt-4 space-y-4">
                  <fieldset
                    disabled={editSubmitting}
                    className="min-w-0 space-y-4 border-0 p-0"
                  >
              <div className="space-y-1">
                <Label htmlFor="edit-div-name">Name</Label>
                <Input
                  id="edit-div-name"
                  name="name"
                  defaultValue={editing.name}
                  required
                />
              </div>
              {tournamentCourts.length > 0 && (
                <div className="space-y-1.5">
                  <button
                    type="button"
                    className="flex w-full items-center justify-between gap-2 rounded-md py-1 text-left text-sm font-medium transition-colors hover:text-foreground"
                    aria-expanded={editCourtsOpen}
                    onClick={() => setEditCourtsOpen((open) => !open)}
                  >
                    <span>
                      Courts
                      {assignedCourtIds.size > 0
                        ? ` · ${assignedCourtIds.size} selected`
                        : " · optional"}
                    </span>
                    <ChevronDown
                      className={cn(
                        "h-4 w-4 shrink-0 text-muted-foreground transition-transform",
                        editCourtsOpen && "rotate-180"
                      )}
                    />
                  </button>
                  {editCourtsOpen ? (
                    <div className="space-y-2">
                      <p className="text-xs text-muted-foreground">
                        A court can belong to multiple pools at once.
                      </p>
                      <div className="max-h-40 space-y-2 overflow-y-auto rounded-md border border-border p-3">
                        {tournamentCourts.map((court) => {
                          const otherLabels = court.divisionIds
                            .filter((did) => did !== editing.id)
                            .map((did) => divisionNameFor(did))
                            .filter((n): n is string => Boolean(n));
                          const otherSummary =
                            otherLabels.length > 0
                              ? otherLabels.join(", ")
                              : null;
                          return (
                            <label
                              key={court.id}
                              className="flex cursor-pointer items-start gap-2 text-sm"
                            >
                              <input
                                type="checkbox"
                                className="mt-0.5 size-4 shrink-0 rounded border-input"
                                checked={assignedCourtIds.has(court.id)}
                                onChange={() => {
                                  setAssignedCourtIds((prev) => {
                                    const next = new Set(prev);
                                    if (next.has(court.id)) next.delete(court.id);
                                    else next.add(court.id);
                                    return next;
                                  });
                                }}
                              />
                              <span>
                                <span className="font-medium">
                                  {court.name}
                                  {court.location ? (
                                    <span className="font-normal text-muted-foreground">
                                      {" "}
                                      · {court.location}
                                    </span>
                                  ) : null}
                                </span>
                                {otherSummary && (
                                  <span className="block text-xs text-muted-foreground">
                                    Also in: {otherSummary}
                                  </span>
                                )}
                              </span>
                            </label>
                          );
                        })}
                      </div>
                    </div>
                  ) : null}
                </div>
              )}
              </fieldset>
              {editError && (
                <p className="text-sm text-destructive">{editError}</p>
              )}
              <DialogFooter className="gap-2 sm:gap-0">
                <Button
                  type="button"
                  variant="outline"
                  disabled={editSubmitting}
                  onClick={() => {
                    setEditing(null);
                    setEditSubmitting(false);
                    setAwaitingFreshProps(false);
                    preSaveSnapshotRef.current = null;
                  }}
                >
                  Cancel
                </Button>
                <Button type="submit" disabled={editSubmitting}>
                  {editSubmitting ? "Saving…" : "Save changes"}
                </Button>
              </DialogFooter>
                </form>
              )}
            </div>
            {editSubmitting && (
              <div
                className="absolute inset-0 z-10 flex flex-col items-center justify-center gap-3 p-4"
                style={{ animation: "ui-fade-in 180ms ease-out both" }}
                aria-busy="true"
                aria-live="polite"
              >
                <div className="flex flex-col items-center gap-3">
                  <Spinner size={32} />
                  <p className="max-w-[16rem] text-center text-sm font-medium text-foreground drop-shadow-sm">
                    {awaitingFreshProps
                      ? "Syncing courts and pools…"
                      : "Saving changes…"}
                  </p>
                  <div
                    className="relative h-1 w-44 max-w-[90%] overflow-hidden rounded-full bg-muted/90 shadow-sm"
                    aria-hidden
                  >
                    <div className="absolute inset-y-0 left-0 w-2/5 rounded-full bg-primary [animation:division-save-bar_1.05s_ease-in-out_infinite]" />
                  </div>
                </div>
              </div>
            )}
          </div>
        </DialogContent>
      </Dialog>
      <Dialog
        open={divisionToRemove !== null}
        onOpenChange={(open) => {
          if (!open && removingDivisionId == null) {
            setDivisionToRemove(null);
          }
        }}
      >
        <DialogContent className="sm:max-w-md">
          <DialogHeader>
            <DialogTitle>Remove pool?</DialogTitle>
          </DialogHeader>
          {divisionToRemove && (
            <div className="space-y-2 text-sm">
              <p>
                This will remove <span className="font-medium">{divisionToRemove.name}</span>.
              </p>
              <p className="text-muted-foreground">
                Groups and brackets under this pool will also be deleted.
              </p>
            </div>
          )}
          <DialogFooter className="gap-2 sm:gap-0">
            <Button
              type="button"
              variant="outline"
              disabled={removingDivisionId !== null}
              onClick={() => setDivisionToRemove(null)}
            >
              Cancel
            </Button>
            <Button
              type="button"
              variant="destructive"
              disabled={removingDivisionId !== null}
              onClick={() => void confirmRemoveDivision()}
            >
              Remove pool
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
}
