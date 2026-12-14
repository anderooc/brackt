"use client";

/*
 * brackt - Collegiate club volleyball tournament hub
 * Copyright (C) 2026 Andrew Chang
 *
 * This program is free software: you can redistribute it and/or modify
 * it under the terms of the GNU General Public License as published by
 * the Free Software Foundation, either version 3 of the License, or
 * (at your option) any later version.
 */

import {
  startTransition,
  useRef,
  useState,
  type Dispatch,
  type FormEvent,
  type MutableRefObject,
  type SetStateAction,
} from "react";
import { useRouter } from "next/navigation";
import { Button } from "@/components/ui/button";
import { DateTimePickerField } from "@/components/date-picker";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { ViewportSplit } from "@/components/layout/viewport-split";
import { nightBeforeUtcDeadline } from "@/lib/date-iso";
import { cn } from "@/lib/utils";
import {
  promoteNextWaitlistedTeam,
  removeWaitlistedTeam,
  updateTournamentRegistrationAvailability,
} from "../actions";

export type OrganizerWaitlistRow = {
  id: string;
  queueRank: number;
  teamName: string;
  schoolName: string;
  requestedAt: string;
  eligible: boolean;
};

function utcDeadlineInputValue(deadline: string | null): string {
  return deadline ? deadline.slice(0, 16) : "";
}

/** Saved deadline, or night-before default so time can be edited immediately. */
function initialDeadlineInputValue(
  initialDeadline: string | null,
  tournamentDate: string
): string {
  if (initialDeadline) return utcDeadlineInputValue(initialDeadline);
  return nightBeforeUtcDeadline(tournamentDate);
}

function parseCapacityInput(capacity: string): number | null {
  if (capacity.trim() === "") return null;
  const value = Number(capacity);
  return Number.isFinite(value) ? value : null;
}

function utcDisplay(value: string): string {
  return new Intl.DateTimeFormat("en-US", {
    dateStyle: "medium",
    timeStyle: "short",
    timeZone: "UTC",
  }).format(new Date(value));
}

function useAvailabilityForm(
  tournamentId: string,
  initialCapacity: number | null,
  initialDeadline: string | null,
  tournamentDate: string
) {
  const router = useRouter();
  const loadedCapacity = initialCapacity?.toString() ?? "";
  const loadedDeadline = initialDeadlineInputValue(
    initialDeadline,
    tournamentDate
  );
  const [capacity, setCapacity] = useState(loadedCapacity);
  const [deadline, setDeadline] = useState(loadedDeadline);
  const [baselineCapacity, setBaselineCapacity] = useState(loadedCapacity);
  const [baselineDeadline, setBaselineDeadline] = useState(loadedDeadline);
  const [message, setMessage] = useState<string | null>(null);
  const [isPending, setIsPending] = useState(false);

  const isDirty =
    capacity !== baselineCapacity || deadline !== baselineDeadline;

  async function save(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (isPending || !isDirty) return;
    setIsPending(true);
    setMessage(null);
    try {
      const result = await updateTournamentRegistrationAvailability(
        tournamentId,
        {
          capacity: parseCapacityInput(capacity),
          deadline: deadline === "" ? null : `${deadline}:00Z`,
        }
      );
      if ("error" in result) {
        setMessage(result.error ?? "Registration availability could not be saved.");
      } else {
        setBaselineCapacity(capacity);
        setBaselineDeadline(deadline);
        setMessage("Registration availability saved.");
        startTransition(() => router.refresh());
      }
    } catch {
      setMessage("Registration availability could not be saved. Try again.");
    } finally {
      setIsPending(false);
    }
  }
  return {
    capacity,
    deadline,
    isDirty,
    isPending,
    message,
    save,
    setCapacity,
    setDeadline,
  };
}

export function RegistrationAvailabilityForm({
  tournamentId,
  tournamentDate,
  initialCapacity,
  initialDeadline,
  canEdit,
}: {
  tournamentId: string;
  /** Tournament calendar date (`YYYY-MM-DD`) for the night-before default. */
  tournamentDate: string;
  initialCapacity: number | null;
  initialDeadline: string | null;
  canEdit: boolean;
}) {
  const form = useAvailabilityForm(
    tournamentId,
    initialCapacity,
    initialDeadline,
    tournamentDate
  );

  return (
    <form onSubmit={form.save} className="space-y-3 rounded-lg border p-4">
      <div>
        <h2 className="text-lg font-semibold tracking-tight">
          Registration availability
        </h2>
        <p className="text-sm text-muted-foreground">
          Leave capacity blank for unlimited registration. Deadline defaults to
          23:59 UTC the night before the tournament — clear it for no deadline.
        </p>
      </div>
      <AvailabilityInputs
        capacity={form.capacity}
        deadline={form.deadline}
        disabled={!canEdit || form.isPending}
        setCapacity={form.setCapacity}
        setDeadline={form.setDeadline}
      />
      <div className="flex flex-wrap items-center gap-x-3 gap-y-2">
        <Button
          type="submit"
          disabled={!canEdit || form.isPending || !form.isDirty}
        >
          {form.isPending ? "Saving..." : "Save availability"}
        </Button>
        <p
          className="min-h-5 flex-1 text-sm leading-5"
          role="status"
          aria-live="polite"
        >
          {form.message ?? ""}
        </p>
      </div>
    </form>
  );
}

function AvailabilityInputs({
  capacity,
  deadline,
  disabled,
  setCapacity,
  setDeadline,
}: {
  capacity: string;
  deadline: string;
  disabled: boolean;
  setCapacity: Dispatch<SetStateAction<string>>;
  setDeadline: Dispatch<SetStateAction<string>>;
}) {
  return (
    <div className="grid gap-3 sm:grid-cols-2">
      <div className="space-y-1.5">
        <Label htmlFor="registration-capacity">Team capacity</Label>
        <Input
          id="registration-capacity"
          type="number"
          min={1}
          step={1}
          value={capacity}
          onChange={(event) => setCapacity(event.target.value)}
          placeholder="Unlimited"
          disabled={disabled}
        />
      </div>
      <div className="space-y-1.5">
        <DateTimePickerField
          id="registration-deadline"
          label="Deadline (UTC)"
          value={deadline}
          onChange={setDeadline}
          disabled={disabled}
          placement="top"
          rangeFromDates={deadline ? [deadline.slice(0, 10)] : []}
          emptyLabel="No deadline"
        />
        <p className="text-xs text-muted-foreground">
          Date and time are in Coordinated Universal Time (UTC).
        </p>
      </div>
    </div>
  );
}

type MessageSetter = Dispatch<SetStateAction<string | null>>;

function usePromotion(
  tournamentId: string,
  busyRef: MutableRefObject<boolean>,
  setMessage: MessageSetter
) {
  const router = useRouter();
  const operationIdRef = useRef<string | null>(null);
  const [pending, setPending] = useState(false);

  async function promote() {
    if (busyRef.current) return;
    busyRef.current = true;
    setPending(true);
    setMessage(null);
    const operationId = operationIdRef.current ?? crypto.randomUUID();
    operationIdRef.current = operationId;
    try {
      const result = await promoteNextWaitlistedTeam(tournamentId, operationId);
      if ("error" in result) {
        operationIdRef.current = null;
        setMessage(result.error ?? "The next team could not be promoted.");
      } else {
        operationIdRef.current = null;
        setMessage("The next eligible team was promoted.");
        startTransition(() => router.refresh());
      }
    } catch {
      setMessage("Promotion could not be confirmed. Retry to reuse the same operation.");
    } finally {
      busyRef.current = false;
      setPending(false);
    }
  }
  return { pending, promote };
}

function useRemoval(
  tournamentId: string,
  busyRef: MutableRefObject<boolean>,
  setMessage: MessageSetter
) {
  const router = useRouter();
  const [entryId, setEntryId] = useState<string | null>(null);

  async function remove(waitlistEntryId: string) {
    if (busyRef.current) return;
    busyRef.current = true;
    setEntryId(waitlistEntryId);
    setMessage(null);
    try {
      const result = await removeWaitlistedTeam(tournamentId, waitlistEntryId);
      if ("error" in result) {
        setMessage(result.error ?? "The team could not be removed.");
      } else {
        setMessage("The team was removed from the waitlist.");
        startTransition(() => router.refresh());
      }
    } catch {
      setMessage("The waitlist removal could not be confirmed. Refresh and try again.");
    } finally {
      busyRef.current = false;
      setEntryId(null);
    }
  }
  return { entryId, remove };
}

export function WaitlistControls({
  tournamentId,
  rows,
  canManage,
}: {
  tournamentId: string;
  rows: OrganizerWaitlistRow[];
  canManage: boolean;
}) {
  const busyRef = useRef(false);
  const [message, setMessage] = useState<string | null>(null);
  const promotion = usePromotion(tournamentId, busyRef, setMessage);
  const removal = useRemoval(tournamentId, busyRef, setMessage);
  const busy = promotion.pending || removal.entryId != null;

  return (
    <section className="space-y-3 rounded-lg border p-4">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <h2 className="text-lg font-semibold tracking-tight">Waitlist</h2>
          <p className="text-sm text-muted-foreground">
            Promotion selects the oldest currently eligible team.
          </p>
        </div>
        <Button
          type="button"
          onClick={promotion.promote}
          disabled={!canManage || busy || rows.length === 0}
        >
          {promotion.pending ? "Promoting..." : "Promote next team"}
        </Button>
      </div>
      {message && (
        <p className="text-sm" role="status">
          {message}
        </p>
      )}
      <WaitlistTable
        rows={rows}
        canManage={canManage}
        busy={busy}
        removingId={removal.entryId}
        remove={removal.remove}
      />
    </section>
  );
}

export function WaitlistTable({
  rows,
  canManage,
  busy,
  removingId,
  remove,
}: {
  rows: OrganizerWaitlistRow[];
  canManage: boolean;
  busy: boolean;
  removingId: string | null;
  remove: (entryId: string) => Promise<void>;
}) {
  if (rows.length === 0) {
    return <p className="text-sm text-muted-foreground">No teams are waiting.</p>;
  }
  return (
    <ViewportSplit
      mobile={
        <div className="space-y-2">
          {rows.map((row) => (
            <WaitlistCard
              key={row.id}
              row={row}
              canManage={canManage}
              busy={busy}
              removing={removingId === row.id}
              remove={remove}
            />
          ))}
        </div>
      }
      desktop={
        <div className="overflow-x-auto">
          <table className="w-full min-w-[44rem] text-left text-sm">
            <thead className="border-b text-xs uppercase text-muted-foreground">
              <tr>
                {[
                  "Position",
                  "Team",
                  "School",
                  "Requested",
                  "Eligibility",
                  "Action",
                ].map((label) => (
                  <th
                    key={label}
                    className="px-2 py-2 font-medium last:text-right"
                  >
                    {label}
                  </th>
                ))}
              </tr>
            </thead>
            <tbody className="divide-y">
              {rows.map((row) => (
                <WaitlistTableRow
                  key={row.id}
                  row={row}
                  canManage={canManage}
                  busy={busy}
                  removing={removingId === row.id}
                  remove={remove}
                />
              ))}
            </tbody>
          </table>
        </div>
      }
    />
  );
}

function WaitlistCard({
  row,
  canManage,
  busy,
  removing,
  remove,
}: {
  row: OrganizerWaitlistRow;
  canManage: boolean;
  busy: boolean;
  removing: boolean;
  remove: (entryId: string) => Promise<void>;
}) {
  return (
    <article className="space-y-3 rounded-xl border bg-card p-3">
      <div className="flex items-start justify-between gap-3">
        <div className="min-w-0">
          <p className="truncate font-medium">
            #{row.queueRank} {row.teamName}
          </p>
          <p className="truncate text-sm text-muted-foreground">
            {row.schoolName}
          </p>
        </div>
        <span
          className={cn(
            "shrink-0 text-xs",
            row.eligible ? "text-success" : "text-muted-foreground"
          )}
        >
          {row.eligible ? "Eligible" : "Not eligible"}
        </span>
      </div>
      <p className="text-xs text-muted-foreground">
        Requested{" "}
        <time dateTime={row.requestedAt}>
          {utcDisplay(row.requestedAt)} UTC
        </time>
      </p>
      <Button
        type="button"
        size="sm"
        variant="destructive"
        className="w-full"
        onClick={() => remove(row.id)}
        disabled={!canManage || busy}
      >
        {removing ? "Removing..." : "Remove"}
      </Button>
    </article>
  );
}

function WaitlistTableRow({
  row,
  canManage,
  busy,
  removing,
  remove,
}: {
  row: OrganizerWaitlistRow;
  canManage: boolean;
  busy: boolean;
  removing: boolean;
  remove: (entryId: string) => Promise<void>;
}) {
  return (
    <tr>
      <td className="px-2 py-2">{row.queueRank}</td>
      <td className="px-2 py-2 font-medium">{row.teamName}</td>
      <td className="px-2 py-2">{row.schoolName}</td>
      <td className="px-2 py-2">
        <time dateTime={row.requestedAt}>{utcDisplay(row.requestedAt)} UTC</time>
      </td>
      <td className="px-2 py-2">
        {row.eligible ? "Eligible" : "Not currently eligible"}
      </td>
      <td className="px-2 py-2 text-right">
        <Button
          type="button"
          size="sm"
          variant="destructive"
          onClick={() => remove(row.id)}
          disabled={!canManage || busy}
        >
          {removing ? "Removing..." : "Remove"}
        </Button>
      </td>
    </tr>
  );
}
