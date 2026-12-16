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

"use client";

import { Label } from "@/components/ui/label";
import {
  PACKET_TEMPLATE_OPTIONS,
  type PacketTemplateId,
} from "@/lib/tournaments/packet-pdf-templates";
import { cn } from "@/lib/utils";

function TemplateMini({
  id,
  accent,
}: {
  id: PacketTemplateId;
  accent: string;
}) {
  if (id === "match_day") {
    return (
      <div className="flex h-full flex-col bg-[#FAFBFE]">
        <div
          className="flex h-[38%] items-center gap-1 px-1.5"
          style={{ backgroundColor: accent }}
        >
          <div className="h-1 w-6 rounded-sm bg-white/85" />
          <div className="h-1.5 flex-1 max-w-10 rounded-sm bg-white" />
        </div>
        <div className="flex flex-1 flex-col justify-center gap-0.5 px-1.5">
          <div className="h-0.5 w-8 rounded-sm bg-[#315CA8]/45" />
          <div className="h-0.5 w-full rounded-sm bg-[#D5DEEE]" />
          <div className="h-0.5 w-[70%] rounded-sm bg-[#D5DEEE]" />
        </div>
      </div>
    );
  }

  if (id === "clean_sheet") {
    return (
      <div className="flex h-full flex-col justify-center gap-0.5 bg-white px-1.5">
        <div className="h-0.5 w-5 rounded-sm bg-[#152238]/35" />
        <div className="h-1 w-10 rounded-sm bg-[#152238]" />
        <div
          className="h-0.5 w-4 rounded-sm"
          style={{ backgroundColor: accent }}
        />
        <div className="mt-0.5 h-0.5 w-full rounded-sm bg-[#E6EAF2]" />
        <div className="h-0.5 w-[65%] rounded-sm bg-[#E6EAF2]" />
      </div>
    );
  }

  return (
    <div className="flex h-full flex-col bg-[#FAFBFE]">
      <div className="relative flex h-[38%] items-center gap-1 bg-[#315CA8] px-1.5">
        <div className="h-1 w-6 rounded-sm bg-white/85" />
        <div className="h-1.5 max-w-10 flex-1 rounded-sm bg-white" />
        <div className="absolute inset-x-0 bottom-0 h-0.5 bg-[#C92F45]" />
      </div>
      <div className="flex flex-1 flex-col justify-center gap-0.5 bg-[#EEF2F9]/70 px-1.5">
        <div className="h-0.5 w-8 rounded-sm bg-[#315CA8]/50" />
        <div className="h-0.5 w-full rounded-sm bg-[#D5DEEE]" />
        <div className="h-0.5 w-[70%] rounded-sm bg-[#D5DEEE]" />
      </div>
    </div>
  );
}

export function PacketTemplatePicker({
  value,
  accentColor,
  disabled,
  saving,
  onChange,
}: {
  value: PacketTemplateId;
  accentColor: string;
  disabled?: boolean;
  saving?: boolean;
  onChange: (id: PacketTemplateId) => void;
}) {
  return (
    <div className="space-y-2">
      <div>
        <Label>PDF template</Label>
        <p className="text-xs text-muted-foreground">
          Layout for the downloadable team packet. Accent color still applies.
        </p>
      </div>
      <div
        className="grid grid-cols-3 gap-2"
        role="radiogroup"
        aria-label="PDF template"
      >
        {PACKET_TEMPLATE_OPTIONS.map((option) => {
          const selected = value === option.id;
          return (
            <button
              key={option.id}
              type="button"
              role="radio"
              aria-checked={selected}
              disabled={disabled || saving}
              onClick={() => onChange(option.id)}
              className={cn(
                "flex flex-col gap-1.5 rounded-md border bg-background p-1.5 text-left transition-colors",
                "focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring/50",
                "disabled:cursor-not-allowed disabled:opacity-60",
                selected
                  ? "border-primary ring-2 ring-primary/30"
                  : "border-border hover:border-foreground/25"
              )}
            >
              <div className="h-12 overflow-hidden rounded-sm border border-border/70">
                <TemplateMini id={option.id} accent={accentColor} />
              </div>
              <div className="min-w-0 px-0.5">
                <p className="truncate text-xs font-semibold leading-tight">
                  {option.label}
                </p>
                <p className="truncate text-[10px] leading-snug text-muted-foreground">
                  {option.description}
                </p>
              </div>
            </button>
          );
        })}
      </div>
    </div>
  );
}
