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

import { useMemo, useOptimistic, useState, startTransition } from "react";
import { useRouter } from "next/navigation";
import { toast } from "sonner";
import { updateTournamentStatus } from "../actions";
import type { TournamentStatus } from "@/types";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { buttonVariants } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { cn } from "@/lib/utils";
import { Archive, Loader2 } from "lucide-react";

const STATUS_OPTIONS: { value: TournamentStatus; label: string }[] = [
  { value: "draft", label: "Draft" },
  { value: "registration_open", label: "Registration open" },
  { value: "registration_closed", label: "Registration closed" },
  { value: "in_progress", label: "In progress" },
  { value: "completed", label: "Completed" },
];

export function StatusControls({
  tournamentId,
  currentStatus,
  archived = false,
}: {
  tournamentId: string;
  currentStatus: string;
  /**
   * Past-date tournaments are read-only. Renders a locked "Archived"
   * indicator instead of the editable select.
   */
  archived?: boolean;
}) {
  const router = useRouter();
  const [blocking, setBlocking] = useState(false);

  const value = useMemo((): TournamentStatus => {
    const v = currentStatus as TournamentStatus;
    return STATUS_OPTIONS.some((o) => o.value === v) ? v : "draft";
  }, [currentStatus]);

  const [displayStatus, setOptimisticStatus] = useOptimistic(
    value,
    (_current, next: TournamentStatus) => next
  );

  if (archived) {
    return (
      <Badge
        variant="secondary"
        className="h-8 gap-1.5 rounded-lg border border-dashed border-muted-foreground/40 bg-muted/40 px-2.5 text-sm font-medium text-muted-foreground"
        title="Tournament date is in the past. Change the date to edit status."
      >
        <Archive className="h-3.5 w-3.5" />
        Archived
      </Badge>
    );
  }

  function onChange(next: TournamentStatus) {
    setBlocking(true);
    startTransition(() => {
      setOptimisticStatus(next);
    });
    void (async () => {
      try {
        const result = await updateTournamentStatus(tournamentId, next);
        if (result?.error) {
          toast.error(result.error);
          await router.refresh();
          return;
        }
        if (result && "deadlineCleared" in result && result.deadlineCleared) {
          toast.success(
            "Registration reopened. The past deadline was cleared so teams can register. Set a new deadline in General if you still want one."
          );
        }
        await router.refresh();
      } catch {
        toast.error("Could not update tournament status.");
        await router.refresh();
      } finally {
        setBlocking(false);
      }
    })();
  }

  return (
    <div
      className={cn(
        "relative inline-flex items-center",
        blocking && "cursor-wait"
      )}
      aria-busy={blocking}
      aria-live="polite"
    >
      <span className="sr-only">Tournament status</span>
      {/*
        key resets internal selectedIndex when the value changes so Base UI
        does not show multiple ItemIndicators (selectedIndex vs value mismatch).
      */}
      <Select
        key={`${tournamentId}-${displayStatus}`}
        value={displayStatus}
        onValueChange={(v) => {
          if (
            typeof v === "string" &&
            STATUS_OPTIONS.some((o) => o.value === v)
          ) {
            onChange(v as TournamentStatus);
          }
        }}
        disabled={blocking}
      >
        <SelectTrigger
          id="tournament-status"
          size="default"
          className={cn(
            buttonVariants({ variant: "outline", size: "default" }),
            // Leave room for the chevron; truncate long labels like "Registration closed".
            "relative z-0 h-8 min-w-[13.5rem] max-w-[min(100vw-2rem,18rem)] justify-between gap-2 pr-2.5 font-medium transition-opacity duration-200",
            blocking && "pointer-events-none opacity-60"
          )}
        >
          <SelectValue className="overflow-hidden">
            {(v) => (
              <span className="block truncate">
                {STATUS_OPTIONS.find((o) => o.value === v)?.label ??
                  String(v ?? "")}
              </span>
            )}
          </SelectValue>
        </SelectTrigger>
        <SelectContent>
          {STATUS_OPTIONS.map((o) => {
            const isCurrent = o.value === displayStatus;
            return (
              <SelectItem
                key={o.value}
                value={o.value}
                disabled={isCurrent}
                className={cn(
                  isCurrent &&
                    "cursor-default border border-primary/30 bg-primary/10 font-semibold text-foreground opacity-100"
                )}
              >
                {o.label}
                {isCurrent ? " (current)" : ""}
              </SelectItem>
            );
          })}
        </SelectContent>
      </Select>
      {blocking && (
        <>
          <span className="sr-only">Updating tournament status…</span>
          <div
            className="pointer-events-auto absolute inset-0 z-10 flex cursor-wait items-center justify-center rounded-lg bg-background/50 backdrop-blur-[1px] ring-1 ring-inset ring-border/40 motion-safe:animate-in motion-safe:fade-in-0 motion-safe:duration-150"
            aria-hidden
          >
            <Loader2 className="size-4 animate-spin text-muted-foreground" />
          </div>
        </>
      )}
    </div>
  );
}
