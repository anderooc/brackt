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

import { startTransition, useEffect, useId, useMemo, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { Card, CardContent } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { Label } from "@/components/ui/label";
import { Badge } from "@/components/ui/badge";
import { MapPin, Navigation, Pencil, Plus, X } from "lucide-react";
import { addCourts, removeCourt, updateCourt } from "../actions";
import { Spinner } from "@/components/ui/spinner";
import { cn } from "@/lib/utils";
import { toast } from "sonner";
import {
  COURT_DIRECTIONS_MAX_LENGTH,
  COURT_LOCATION_MAX_LENGTH,
  COURT_NAME_MAX_LENGTH,
  distinctCourtLocations,
  groupCourtsByLocation,
} from "@/lib/tournaments/court-display";

export interface CourtManagerCourt {
  id: string;
  name: string;
  location: string | null;
  directions: string | null;
  /** Pool names this court is assigned to (alphabetical from server) */
  divisionNames: string[];
}

/** Suggest the next unused "Court N" labels for the add form. */
function suggestCourtNames(existingNames: string[], count: number): string[] {
  const used = new Set(
    existingNames.map((name) => name.trim().toLowerCase()).filter(Boolean)
  );
  const suggestions: string[] = [];
  let index = 1;
  while (suggestions.length < count) {
    const candidate = `Court ${index}`;
    const key = candidate.toLowerCase();
    if (!used.has(key)) {
      suggestions.push(candidate);
      used.add(key);
    }
    index += 1;
  }
  return suggestions;
}

export function CourtManager({
  tournamentId,
  courts,
  isOrganizer,
  compactEmpty = false,
}: {
  tournamentId: string;
  courts: CourtManagerCourt[];
  isOrganizer: boolean;
  compactEmpty?: boolean;
}) {
  const router = useRouter();
  const locationListId = useId();
  const [showForm, setShowForm] = useState(false);
  const [addNames, setAddNames] = useState<string[]>([""]);
  const [addLocation, setAddLocation] = useState("");
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const [editingCourtId, setEditingCourtId] = useState<string | null>(null);
  const [editName, setEditName] = useState("");
  const [editLocation, setEditLocation] = useState("");
  const [editDirections, setEditDirections] = useState("");
  const [editLoading, setEditLoading] = useState(false);
  const [editError, setEditError] = useState<string | null>(null);

  const [removingCourtId, setRemovingCourtId] = useState<string | null>(null);
  const [removeError, setRemoveError] = useState<string | null>(null);
  const [highlightCourtId, setHighlightCourtId] = useState<string | null>(null);
  const [pendingAddedCourtId, setPendingAddedCourtId] = useState<string | null>(
    null
  );
  const addCourtToastIdRef = useRef<string | number | null>(null);
  const pendingAddCountRef = useRef(1);
  const addFormRef = useRef<HTMLFormElement>(null);

  const groups = useMemo(() => groupCourtsByLocation(courts), [courts]);
  const existingLocations = useMemo(
    () => distinctCourtLocations(courts),
    [courts]
  );
  const showGroupHeadings = groups.some((g) => g.location !== null);

  useEffect(() => {
    if (!highlightCourtId) return;
    const found = courts.some((c) => c.id === highlightCourtId);
    if (!found) return;
    const t = window.setTimeout(() => setHighlightCourtId(null), 1300);
    return () => window.clearTimeout(t);
  }, [courts, highlightCourtId]);

  useEffect(() => {
    if (!highlightCourtId) return;
    const t = window.setTimeout(() => setHighlightCourtId(null), 8000);
    return () => window.clearTimeout(t);
  }, [highlightCourtId]);

  useEffect(() => {
    if (pendingAddedCourtId == null || addCourtToastIdRef.current == null) return;
    const isVisible = courts.some((c) => c.id === pendingAddedCourtId);
    if (!isVisible) return;
    toast.success(
      pendingAddCountRef.current > 1 ? "Courts added" : "Court added",
      { id: addCourtToastIdRef.current }
    );
    addCourtToastIdRef.current = null;
    queueMicrotask(() => setPendingAddedCourtId(null));
  }, [courts, pendingAddedCourtId]);

  function openAddForm() {
    setEditingCourtId(null);
    setError(null);
    setAddLocation("");
    setAddNames(suggestCourtNames(courts.map((court) => court.name), 1));
    setShowForm(true);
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
    if (removingCourtId == null) return;
    const stillThere = courts.some((c) => c.id === removingCourtId);
    if (!stillThere) {
      queueMicrotask(() => setRemovingCourtId(null));
    }
  }, [courts, removingCourtId]);

  useEffect(() => {
    if (removingCourtId == null) return;
    const id = window.setTimeout(() => setRemovingCourtId(null), 12000);
    return () => window.clearTimeout(id);
  }, [removingCourtId]);

  function startEdit(court: CourtManagerCourt) {
    setShowForm(false);
    setEditError(null);
    setEditingCourtId(court.id);
    setEditName(court.name);
    setEditLocation(court.location ?? "");
    setEditDirections(court.directions ?? "");
  }

  function cancelEdit() {
    setEditingCourtId(null);
    setEditError(null);
  }

  async function handleAdd(formData: FormData) {
    const nameCount = addNames.map((name) => name.trim()).filter(Boolean).length;
    pendingAddCountRef.current = Math.max(1, nameCount);
    setLoading(true);
    setError(null);
    const toastId = toast.loading(
      nameCount > 1 ? `Adding ${nameCount} courts...` : "Adding court..."
    );
    addCourtToastIdRef.current = toastId;
    const result = await addCourts(tournamentId, formData);
    if (result?.error) {
      setError(result.error);
      setPendingAddedCourtId(null);
      toast.error(
        nameCount > 1 ? "Could not add courts" : "Could not add court",
        { id: toastId }
      );
      addCourtToastIdRef.current = null;
      setLoading(false);
      return;
    }
    if ("success" in result && result.success && "id" in result) {
      setHighlightCourtId(result.id);
      setPendingAddedCourtId(result.id);
      setShowForm(false);
      setAddLocation("");
      setAddNames([""]);
      startTransition(() => {
        router.refresh();
      });
    }
    setLoading(false);
  }

  async function handleSaveEdit(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    if (!editingCourtId) return;
    setEditLoading(true);
    setEditError(null);
    const formData = new FormData();
    formData.set("name", editName);
    formData.set("location", editLocation);
    formData.set("directions", editDirections);
    const toastId = toast.loading("Saving court...");
    const result = await updateCourt(tournamentId, editingCourtId, formData);
    if (result?.error) {
      setEditError(result.error);
      toast.error("Could not save court", { id: toastId });
      setEditLoading(false);
      return;
    }
    toast.success("Court updated", { id: toastId });
    setHighlightCourtId(editingCourtId);
    setEditingCourtId(null);
    setEditLoading(false);
    startTransition(() => {
      router.refresh();
    });
  }

  async function handleRemove(courtId: string) {
    setRemoveError(null);
    if (editingCourtId === courtId) {
      setEditingCourtId(null);
    }
    setRemovingCourtId(courtId);
    const result = await removeCourt(tournamentId, courtId);
    if (result?.error) {
      setRemoveError(result.error);
      setRemovingCourtId(null);
      return;
    }
    startTransition(() => {
      router.refresh();
    });
  }

  const removeBusy = removingCourtId !== null;
  const anyBusy = removeBusy || loading || editLoading;

  return (
    <div className={compactEmpty ? "space-y-2" : "space-y-4"}>
      {existingLocations.length > 0 && (
        <datalist id={locationListId}>
          {existingLocations.map((loc) => (
            <option key={loc} value={loc} />
          ))}
        </datalist>
      )}

      {courts.length === 0 && !showForm ? (
        <Card size="sm">
          <CardContent
            className={cn("text-center", compactEmpty ? "py-4" : "py-8")}
          >
            <p
              className={
                compactEmpty
                  ? "text-sm text-muted-foreground"
                  : "text-muted-foreground"
              }
            >
              No courts added yet.
            </p>
            {isOrganizer && (
              <Button
                className={compactEmpty ? "mt-2" : "mt-3"}
                variant="outline"
                size={compactEmpty ? "sm" : "default"}
                disabled={anyBusy}
                onClick={openAddForm}
              >
                <Plus className="mr-2 h-4 w-4" />
                Add Court
              </Button>
            )}
          </CardContent>
        </Card>
      ) : (
        <>
          {removeError && (
            <p className="text-sm text-destructive" role="alert">
              {removeError}
            </p>
          )}

          <div className="space-y-5">
            {groups.map((group) => (
              <div
                key={group.location ?? "__ungrouped"}
                className="space-y-2"
              >
                {showGroupHeadings && (
                  <div className="flex items-center gap-1.5 text-xs font-semibold uppercase tracking-wider text-muted-foreground">
                    <MapPin className="h-3.5 w-3.5 shrink-0" aria-hidden />
                    <span>{group.location ?? "Other courts"}</span>
                    <span className="font-normal text-muted-foreground/70">
                      ({group.courts.length})
                    </span>
                  </div>
                )}

                <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2">
                  {group.courts.map((court) => {
                    const isRemoving = removingCourtId === court.id;
                    const isHighlighted = highlightCourtId === court.id;
                    const isEditing = editingCourtId === court.id;

                    if (isEditing && isOrganizer) {
                      return (
                        <form
                          key={court.id}
                          onSubmit={handleSaveEdit}
                          className="relative space-y-3 overflow-hidden rounded-lg border border-primary/50 bg-card p-3.5 shadow-sm sm:col-span-2"
                          style={{
                            animation:
                              "ui-enter-soft 240ms cubic-bezier(0.22, 1, 0.36, 1) both",
                          }}
                        >
                          {editLoading && (
                            <div
                              className="absolute inset-0 z-10 flex cursor-wait flex-col items-center justify-center gap-2 bg-background/85 p-3 backdrop-blur-sm"
                              aria-busy="true"
                              aria-live="polite"
                            >
                              <Spinner size={24} />
                              <p className="text-sm font-medium">
                                Saving court…
                              </p>
                            </div>
                          )}

                          <div className="flex items-center justify-between gap-2">
                            <p className="text-sm font-semibold">Edit court</p>
                            <button
                              type="button"
                              disabled={editLoading}
                              onClick={cancelEdit}
                              className="rounded p-1 text-muted-foreground transition-colors hover:bg-muted/60 hover:text-foreground"
                              aria-label="Cancel editing court"
                            >
                              <X className="h-3.5 w-3.5" />
                            </button>
                          </div>

                          <fieldset
                            disabled={editLoading}
                            className="grid grid-cols-1 gap-3 border-0 p-0 sm:grid-cols-2"
                          >
                            <div className="space-y-1.5">
                              <Label htmlFor={`edit-court-name-${court.id}`}>
                                Court name
                              </Label>
                              <Input
                                id={`edit-court-name-${court.id}`}
                                value={editName}
                                onChange={(e) => setEditName(e.target.value)}
                                placeholder="Court 1"
                                maxLength={COURT_NAME_MAX_LENGTH}
                                required
                              />
                            </div>
                            <div className="space-y-1.5">
                              <Label htmlFor={`edit-court-location-${court.id}`}>
                                Location / gym{" "}
                                <span className="font-normal text-muted-foreground">
                                  (optional)
                                </span>
                              </Label>
                              <Input
                                id={`edit-court-location-${court.id}`}
                                value={editLocation}
                                onChange={(e) => setEditLocation(e.target.value)}
                                list={
                                  existingLocations.length > 0
                                    ? locationListId
                                    : undefined
                                }
                                placeholder="e.g. Main Gym, Fieldhouse North"
                                maxLength={COURT_LOCATION_MAX_LENGTH}
                              />
                            </div>
                            <div className="space-y-1.5 sm:col-span-2">
                              <Label
                                htmlFor={`edit-court-directions-${court.id}`}
                              >
                                Directions / notes{" "}
                                <span className="font-normal text-muted-foreground">
                                  (optional)
                                </span>
                              </Label>
                              <Textarea
                                id={`edit-court-directions-${court.id}`}
                                value={editDirections}
                                onChange={(e) =>
                                  setEditDirections(e.target.value)
                                }
                                placeholder="e.g. Enter through West doors, upstairs, far left court"
                                rows={2}
                                maxLength={COURT_DIRECTIONS_MAX_LENGTH}
                              />
                            </div>
                          </fieldset>

                          {editError && (
                            <p className="text-sm text-destructive" role="alert">
                              {editError}
                            </p>
                          )}

                          <div className="flex flex-wrap items-center gap-2">
                            <Button
                              type="submit"
                              size="sm"
                              disabled={editLoading}
                            >
                              Save changes
                            </Button>
                            <Button
                              type="button"
                              size="sm"
                              variant="ghost"
                              disabled={editLoading}
                              onClick={cancelEdit}
                            >
                              Cancel
                            </Button>
                          </div>
                        </form>
                      );
                    }

                    return (
                      <div
                        key={court.id}
                        data-ss-animate={isHighlighted ? "enter" : undefined}
                        style={
                          isHighlighted
                            ? {
                                animation:
                                  "ui-enter-soft 460ms cubic-bezier(0.22, 1, 0.36, 1) both",
                              }
                            : undefined
                        }
                        className={cn(
                          "relative flex flex-col gap-2 rounded-lg border border-border/80 bg-card/50 p-3 text-sm text-foreground transition-[box-shadow,background-color,border-color] duration-300",
                          isRemoving && "ring-1 ring-primary/25",
                          isHighlighted &&
                            "border-primary/60 bg-primary/10 shadow-sm shadow-primary/20 ring-2 ring-primary/60"
                        )}
                      >
                        <div className="flex items-start justify-between gap-2">
                          <div className="min-w-0 flex-1 space-y-1">
                            <p className="font-semibold leading-tight break-words">
                              {court.name}
                            </p>
                            {court.divisionNames.length > 0 ? (
                              <div className="flex flex-wrap gap-1 pt-0.5">
                                {court.divisionNames.map((divName) => (
                                  <Badge
                                    key={divName}
                                    variant="secondary"
                                    className="px-1.5 py-0 text-[11px] font-normal"
                                  >
                                    {divName}
                                  </Badge>
                                ))}
                              </div>
                            ) : isOrganizer ? (
                              <p className="text-xs text-muted-foreground">
                                Shared court (any pool)
                              </p>
                            ) : null}
                          </div>

                          {isOrganizer && (
                            <div className="-m-1 flex shrink-0 items-center gap-0.5">
                              <button
                                type="button"
                                disabled={anyBusy}
                                onClick={() => startEdit(court)}
                                className="rounded p-1.5 text-muted-foreground transition-colors hover:bg-muted/60 hover:text-foreground disabled:pointer-events-none disabled:opacity-40"
                                aria-label={`Edit ${court.name}`}
                              >
                                <Pencil className="h-3.5 w-3.5" />
                              </button>
                              <button
                                type="button"
                                disabled={anyBusy}
                                onClick={() => void handleRemove(court.id)}
                                className="rounded p-1.5 text-muted-foreground transition-colors hover:bg-muted/60 hover:text-destructive disabled:pointer-events-none disabled:opacity-40"
                                aria-label={`Remove ${court.name}`}
                              >
                                <X className="h-3.5 w-3.5" />
                              </button>
                            </div>
                          )}
                        </div>

                        {court.directions ? (
                          <div className="flex items-start gap-1.5 rounded-md bg-muted/40 px-2.5 py-1.5 text-xs leading-relaxed text-muted-foreground">
                            <Navigation
                              className="mt-0.5 h-3 w-3 shrink-0 text-muted-foreground/80"
                              aria-hidden
                            />
                            <p className="whitespace-pre-line break-words">
                              {court.directions}
                            </p>
                          </div>
                        ) : null}

                        {isRemoving && (
                          <div
                            className="absolute inset-0 z-10 flex flex-col items-center justify-center gap-2 rounded-lg bg-background/80 p-2 backdrop-blur-[2px]"
                            style={{ animation: "ui-fade-in 180ms ease-out both" }}
                            aria-busy="true"
                            aria-live="polite"
                          >
                            <Spinner size={22} />
                            <div
                              className="relative h-0.5 w-[min(5rem,70%)] overflow-hidden rounded-full bg-muted/90"
                              aria-hidden
                            >
                              <div className="absolute inset-y-0 left-0 w-2/5 rounded-full bg-primary [animation:division-save-bar_1.05s_ease-in-out_infinite]" />
                            </div>
                          </div>
                        )}
                      </div>
                    );
                  })}
                </div>
              </div>
            ))}
          </div>

          {isOrganizer && !showForm && (
            <Button
              variant="outline"
              size="sm"
              disabled={anyBusy}
              onClick={openAddForm}
            >
              <Plus className="mr-2 h-4 w-4" />
              Add Court
            </Button>
          )}
        </>
      )}

      {showForm && (
        <form
          ref={addFormRef}
          action={handleAdd}
          className="relative space-y-3 overflow-hidden scroll-mt-6 rounded-lg border border-border/80 bg-card/40 p-4"
          style={{
            animation:
              "ui-enter-soft 300ms cubic-bezier(0.22, 1, 0.36, 1) both",
          }}
        >
          {loading && (
            <div
              className="absolute inset-0 z-10 flex cursor-wait flex-col items-center justify-center gap-3 bg-background/85 p-3 backdrop-blur-sm ring-1 ring-inset ring-border/40"
              style={{ animation: "ui-fade-in 180ms ease-out both" }}
              aria-busy="true"
              aria-live="polite"
            >
              <Spinner size={28} />
              <p className="text-center text-sm font-medium text-foreground drop-shadow-sm">
                {addNames.filter((name) => name.trim()).length > 1
                  ? "Adding courts…"
                  : "Adding court…"}
              </p>
              <div
                className="relative h-1 w-32 max-w-[80%] overflow-hidden rounded-full bg-muted/90 shadow-sm"
                aria-hidden
              >
                <div className="absolute inset-y-0 left-0 w-2/5 rounded-full bg-primary [animation:division-save-bar_1.05s_ease-in-out_infinite]" />
              </div>
            </div>
          )}

          <fieldset
            disabled={loading}
            className="min-w-0 space-y-3 border-0 p-0"
          >
            <div className="space-y-2">
              <div className="flex items-center justify-between gap-2">
                <Label>Court names</Label>
                <Button
                  type="button"
                  size="sm"
                  variant="ghost"
                  className="h-7 px-2"
                  onClick={() => {
                    const next = suggestCourtNames(
                      [
                        ...courts.map((court) => court.name),
                        ...addNames,
                      ],
                      1
                    )[0];
                    setAddNames((prev) => [...prev, next ?? ""]);
                  }}
                >
                  <Plus className="mr-1 h-3.5 w-3.5" />
                  Add another
                </Button>
              </div>
              <div className="space-y-2">
                {addNames.map((name, index) => (
                  <div key={`add-court-name-${index}`} className="flex gap-2">
                    <Input
                      id={index === 0 ? "add-court-name" : undefined}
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
                      placeholder={`Court ${index + 1}`}
                      maxLength={COURT_NAME_MAX_LENGTH}
                      required
                      aria-label={`Court name ${index + 1}`}
                    />
                    {addNames.length > 1 ? (
                      <Button
                        type="button"
                        size="icon-sm"
                        variant="ghost"
                        className="shrink-0"
                        aria-label={`Remove court name ${index + 1}`}
                        onClick={() => {
                          setAddNames((prev) =>
                            prev.filter((_, entryIndex) => entryIndex !== index)
                          );
                        }}
                      >
                        <X className="h-3.5 w-3.5" />
                      </Button>
                    ) : null}
                  </div>
                ))}
              </div>
            </div>

            <div className="space-y-1.5">
              <Label htmlFor="add-court-location">
                Location / gym{" "}
                <span className="font-normal text-muted-foreground">
                  (optional, shared)
                </span>
              </Label>
              <Input
                id="add-court-location"
                name="location"
                value={addLocation}
                onChange={(e) => setAddLocation(e.target.value)}
                list={
                  existingLocations.length > 0 ? locationListId : undefined
                }
                placeholder="e.g. Main Gym, Fieldhouse North"
                maxLength={COURT_LOCATION_MAX_LENGTH}
              />
            </div>

            {existingLocations.length > 0 && (
              <div className="flex flex-wrap items-center gap-1.5">
                <span className="text-xs text-muted-foreground">
                  Quick fill:
                </span>
                {existingLocations.map((loc) => (
                  <button
                    key={loc}
                    type="button"
                    onClick={() => setAddLocation(loc)}
                    className={cn(
                      "rounded-full border px-2 py-0.5 text-xs transition-colors",
                      addLocation.trim().toLowerCase() === loc.toLowerCase()
                        ? "border-primary bg-primary/10 text-primary"
                        : "border-border text-muted-foreground hover:border-foreground/30 hover:text-foreground"
                    )}
                  >
                    {loc}
                  </button>
                ))}
              </div>
            )}

            <div className="space-y-1.5">
              <Label htmlFor="add-court-directions">
                Directions / notes{" "}
                <span className="font-normal text-muted-foreground">
                  (optional, shared)
                </span>
              </Label>
              <Textarea
                id="add-court-directions"
                name="directions"
                placeholder="e.g. Enter through West doors, upstairs, far left court"
                rows={2}
                maxLength={COURT_DIRECTIONS_MAX_LENGTH}
              />
            </div>

            {error && (
              <p className="text-sm text-destructive" role="alert">
                {error}
              </p>
            )}

            <div className="flex flex-wrap items-center gap-2">
              <Button
                type="submit"
                size="sm"
                disabled={loading}
                aria-busy={loading}
              >
                {loading
                  ? "Adding…"
                  : addNames.filter((name) => name.trim()).length > 1
                    ? `Add ${addNames.filter((name) => name.trim()).length} courts`
                    : "Add Court"}
              </Button>
              <Button
                type="button"
                size="sm"
                variant="ghost"
                disabled={loading}
                onClick={() => {
                  setShowForm(false);
                  setError(null);
                  setAddLocation("");
                  setAddNames([""]);
                }}
              >
                Cancel
              </Button>
            </div>
          </fieldset>
        </form>
      )}
    </div>
  );
}
