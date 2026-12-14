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

import { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { Calendar as CalendarIcon, ChevronsUpDown } from "lucide-react";
import { Calendar } from "@/components/ui/calendar";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import {
  formatISODateLabel,
  getCalendarMonthBounds,
  parseISODate,
  toISODate,
} from "@/lib/date-iso";
import {
  TRACKPAD_DELTA_PER_STEP,
  isWheelNotch,
  takeSteps,
} from "@/lib/wheel-input";
import { cn } from "@/lib/utils";

const HOUR_12_OPTIONS = Array.from({ length: 12 }, (_, index) =>
  String(index + 1)
);
const MINUTE_OPTIONS = Array.from({ length: 60 }, (_, minute) =>
  String(minute).padStart(2, "0")
);
const PERIOD_OPTIONS = ["AM", "PM"] as const;

type DayPeriod = (typeof PERIOD_OPTIONS)[number];

const TIME_WHEEL_ITEM_PX = 28;
const TIME_WHEEL_RADIUS = 2;
const TIME_WHEEL_HEIGHT_PX = TIME_WHEEL_ITEM_PX * (TIME_WHEEL_RADIUS * 2 + 1);
const TIME_WHEEL_DRAG_STEP_PX = TIME_WHEEL_ITEM_PX;
const TIME_WHEEL_CLICK_SLOP_PX = 6;

/** Dense day grid via CSS vars — avoids overriding required flex/grid classNames. */
const DATE_PICKER_CALENDAR_CLASS =
  "p-2 [--cell-size:2rem] [--cell-radius:var(--radius-md)]";

export type DatePickerCalendarProps = {
  selected?: Date;
  onSelect?: (date: Date | undefined) => void;
  /** ISO dates (YYYY-MM-DD) that extend the year dropdown when scheduled later. */
  rangeFromDates?: string[];
  /** Dates highlighted with a dot (e.g. days that have tournaments). */
  markedDates?: Date[];
  month?: Date;
  onMonthChange?: (month: Date) => void;
  /** Earliest selectable date (YYYY-MM-DD); earlier days are disabled. */
  minDate?: string;
  className?: string;
  autoFocus?: boolean;
};

/** Shared brackt calendar: month/year dropdowns, current-year start, no outside days. */
export function DatePickerCalendar({
  selected,
  onSelect,
  rangeFromDates = [],
  markedDates,
  month: monthProp,
  onMonthChange,
  minDate,
  className,
  autoFocus,
}: DatePickerCalendarProps) {
  const rootRef = useRef<HTMLDivElement>(null);
  const { startMonth, endMonth, today } = useMemo(
    () => getCalendarMonthBounds(rangeFromDates),
    [rangeFromDates]
  );

  const [internalMonth, setInternalMonth] = useState(() =>
    selected ?? parseISODate(today)
  );
  const month = monthProp ?? internalMonth;
  const setMonth = onMonthChange ?? setInternalMonth;

  useEffect(() => {
    if (monthProp !== undefined || !selected) return;
    queueMicrotask(() => setInternalMonth(selected));
  }, [selected, monthProp]);

  useEffect(() => {
    const el = rootRef.current;
    if (!el) return;

    function onWheel(e: WheelEvent) {
      e.stopPropagation();
    }

    function onTouchMove(e: TouchEvent) {
      const target = e.target as HTMLElement | null;
      if (target?.closest("select")) return;
      e.preventDefault();
    }

    el.addEventListener("wheel", onWheel, { passive: true });
    el.addEventListener("touchmove", onTouchMove, { passive: false });
    return () => {
      el.removeEventListener("wheel", onWheel);
      el.removeEventListener("touchmove", onTouchMove);
    };
  }, []);

  return (
    <div ref={rootRef} className="overscroll-contain">
      <Calendar
        mode="single"
        showOutsideDays={false}
        captionLayout="dropdown"
        navLayout="after"
        hideNavigation
        reverseYears
        startMonth={startMonth}
        endMonth={endMonth}
        month={month}
        onMonthChange={setMonth}
        selected={selected}
        onSelect={onSelect}
        disabled={minDate ? { before: parseISODate(minDate) } : undefined}
        modifiers={
          markedDates?.length ? { marked: markedDates } : undefined
        }
        modifiersClassNames={{
          marked:
            "relative after:absolute after:bottom-0.5 after:left-1/2 after:h-1 after:w-1 after:-translate-x-1/2 after:rounded-full after:bg-primary",
        }}
        className={cn(DATE_PICKER_CALENDAR_CLASS, className)}
        autoFocus={autoFocus}
      />
    </div>
  );
}

type DatePickerFieldProps = {
  id?: string;
  label?: string;
  /** YYYY-MM-DD */
  value: string;
  onChange: (iso: string) => void;
  disabled?: boolean;
  /** For native form posts (e.g. create tournament). */
  name?: string;
  required?: boolean;
  markedDates?: Date[];
  rangeFromDates?: string[];
  /** Earliest selectable date (YYYY-MM-DD). */
  minDate?: string;
  className?: string;
  /** Where the calendar opens relative to the trigger. */
  placement?: "top" | "bottom" | "auto";
};

const PANEL_GAP_PX = 4;
/** Approximate height before the panel mounts; used for first paint only. */
const PANEL_ESTIMATED_HEIGHT_PX = 330;
const DATETIME_PANEL_ESTIMATED_HEIGHT_PX = 400;
const DEFAULT_PICKER_TIME = "23:59";

function resolvePlacement(
  placement: "top" | "bottom" | "auto",
  triggerRect: DOMRect,
  panelHeight: number
): "top" | "bottom" {
  if (placement === "top") return "top";
  if (placement === "bottom") return "bottom";

  const spaceBelow = window.innerHeight - triggerRect.bottom - PANEL_GAP_PX;
  const spaceAbove = triggerRect.top - PANEL_GAP_PX;
  if (spaceBelow >= panelHeight) return "bottom";
  if (spaceAbove >= panelHeight) return "top";
  return spaceAbove >= spaceBelow ? "top" : "bottom";
}

function useCalendarPanel(options: {
  placement: "top" | "bottom" | "auto";
  estimatedHeight: number;
  /** Reposition when this changes while open (e.g. value). */
  layoutKey?: string;
}) {
  const { placement, estimatedHeight, layoutKey } = options;
  const triggerRef = useRef<HTMLButtonElement>(null);
  const panelRef = useRef<HTMLDivElement>(null);
  const [open, setOpen] = useState(false);
  const [panelStyle, setPanelStyle] = useState<{
    top: number;
    left: number;
  } | null>(null);

  const updatePanelPosition = useCallback(() => {
    const trigger = triggerRef.current;
    if (!trigger) return;
    const rect = trigger.getBoundingClientRect();
    const panelHeight = panelRef.current?.offsetHeight || estimatedHeight;
    const side = resolvePlacement(placement, rect, panelHeight);
    const top =
      side === "top"
        ? rect.top - panelHeight - PANEL_GAP_PX
        : rect.bottom + PANEL_GAP_PX;

    const maxLeft = Math.max(
      8,
      window.innerWidth - (panelRef.current?.offsetWidth ?? 280) - 8
    );
    const left = Math.min(Math.max(8, rect.left), maxLeft);

    setPanelStyle({
      top: Math.max(8, Math.min(top, window.innerHeight - panelHeight - 8)),
      left,
    });
  }, [estimatedHeight, placement]);

  useLayoutEffect(() => {
    if (!open) return;
    updatePanelPosition();
    requestAnimationFrame(() => updatePanelPosition());
  }, [open, layoutKey, placement, updatePanelPosition]);

  useEffect(() => {
    if (!open) return;

    function onPointerDown(event: PointerEvent) {
      const target = event.target as Node;
      if (triggerRef.current?.contains(target)) return;
      if (panelRef.current?.contains(target)) return;
      setOpen(false);
    }

    function onKeyDown(event: KeyboardEvent) {
      if (event.key === "Escape") setOpen(false);
    }

    function onLayoutChange() {
      updatePanelPosition();
    }

    document.addEventListener("pointerdown", onPointerDown);
    document.addEventListener("keydown", onKeyDown);
    window.addEventListener("resize", onLayoutChange);
    window.addEventListener("scroll", onLayoutChange, true);

    return () => {
      document.removeEventListener("pointerdown", onPointerDown);
      document.removeEventListener("keydown", onKeyDown);
      window.removeEventListener("resize", onLayoutChange);
      window.removeEventListener("scroll", onLayoutChange, true);
    };
  }, [open, updatePanelPosition]);

  function closeAndBlur() {
    setOpen(false);
    requestAnimationFrame(() => {
      triggerRef.current?.blur();
    });
  }

  return {
    triggerRef,
    panelRef,
    open,
    setOpen,
    panelStyle,
    closeAndBlur,
  };
}

function splitDateTimeValue(value: string): { date: string; time: string } {
  if (!value) return { date: "", time: "" };
  const [date = "", time = ""] = value.slice(0, 16).split("T");
  return { date, time };
}

function formatUtcTimeLabel(time: string, timeZoneLabel: string): string {
  const [hour = "00", minute = "00"] = time.split(":");
  const date = new Date(`1970-01-01T${hour}:${minute}:00Z`);
  const clock = new Intl.DateTimeFormat("en-US", {
    hour: "numeric",
    minute: "2-digit",
    timeZone: "UTC",
  }).format(date);
  return `${clock} ${timeZoneLabel}`;
}

function formatDateTimeTriggerLabel(
  date: string,
  time: string,
  emptyLabel: string,
  timeZoneLabel: string
): string {
  if (!date) return emptyLabel;
  const dateLabel = formatISODateLabel(date, {
    month: "short",
    day: "numeric",
    year: "numeric",
  });
  if (!time) return dateLabel;
  return `${dateLabel} · ${formatUtcTimeLabel(time, timeZoneLabel)}`;
}

function parseTimeParts(time: string, fallback: string): {
  hour24: number;
  minute: string;
  hour12: string;
  period: DayPeriod;
} {
  const source = time || fallback;
  const [hourRaw = "00", minuteRaw = "00"] = source.split(":");
  const hour24 = Math.min(23, Math.max(0, Number(hourRaw) || 0));
  const minute = String(
    Math.min(59, Math.max(0, Number(minuteRaw) || 0))
  ).padStart(2, "0");
  const period: DayPeriod = hour24 >= 12 ? "PM" : "AM";
  const hour12 = String(hour24 % 12 === 0 ? 12 : hour24 % 12);
  return { hour24, minute, hour12, period };
}

function to24HourTime(hour12: string, minute: string, period: DayPeriod): string {
  let hour = Number(hour12);
  if (!Number.isFinite(hour) || hour < 1 || hour > 12) hour = 12;
  if (period === "AM") {
    hour = hour === 12 ? 0 : hour;
  } else {
    hour = hour === 12 ? 12 : hour + 12;
  }
  const safeMinute = String(
    Math.min(59, Math.max(0, Number(minute) || 0))
  ).padStart(2, "0");
  return `${String(hour).padStart(2, "0")}:${safeMinute}`;
}

/** Accepts `11:59 PM`, `11:59pm`, `23:59`, or `11:59`. Returns `HH:mm` or null. */
function parseTypedTime(input: string): string | null {
  const trimmed = input.trim();
  if (!trimmed) return null;

  const match = trimmed.match(
    /^(\d{1,2})(?::(\d{1,2}))?\s*(am|pm)?$/i
  );
  if (!match) return null;

  const hourRaw = Number(match[1]);
  const minuteRaw = match[2] == null ? 0 : Number(match[2]);
  const periodRaw = match[3]?.toUpperCase() as DayPeriod | undefined;

  if (!Number.isFinite(hourRaw) || !Number.isFinite(minuteRaw)) return null;
  if (minuteRaw < 0 || minuteRaw > 59) return null;

  if (periodRaw) {
    if (hourRaw < 1 || hourRaw > 12) return null;
    return to24HourTime(String(hourRaw), String(minuteRaw), periodRaw);
  }

  if (hourRaw < 0 || hourRaw > 23) return null;
  return `${String(hourRaw).padStart(2, "0")}:${String(minuteRaw).padStart(2, "0")}`;
}

function formatEditableTime(time: string, fallback: string): string {
  const { hour12, minute, period } = parseTimeParts(time, fallback);
  return `${hour12}:${minute} ${period}`;
}

/**
 * Finite option wheel: fixed visible window, no looping. Ends stop at the
 * first/last option (hours 1–12, minutes 00–59, AM/PM).
 */
function FiniteOptionWheel({
  options,
  value,
  onChange,
  "aria-label": ariaLabel,
  idPrefix,
  className,
}: {
  options: readonly string[];
  value: string;
  onChange: (value: string) => void;
  "aria-label": string;
  idPrefix: string;
  className?: string;
}) {
  const rootRef = useRef<HTMLDivElement>(null);
  const wheelAccumulatorRef = useRef(0);
  const stepAccumulatorRef = useRef(0);
  const dragRef = useRef<{
    pointerId: number | null;
    startY: number;
    lastY: number;
    startValue: string | null;
    dragged: boolean;
  }>({
    pointerId: null,
    startY: 0,
    lastY: 0,
    startValue: null,
    dragged: false,
  });

  const selectedIndex = useMemo(() => {
    const index = options.indexOf(value);
    return index === -1 ? 0 : index;
  }, [options, value]);

  const slots = useMemo(() => {
    const out: (string | null)[] = [];
    for (let offset = -TIME_WHEEL_RADIUS; offset <= TIME_WHEEL_RADIUS; offset += 1) {
      const index = selectedIndex + offset;
      out.push(index >= 0 && index < options.length ? options[index]! : null);
    }
    return out;
  }, [options, selectedIndex]);

  const advance = useCallback(
    (delta: number) => {
      if (delta === 0 || options.length === 0) return;
      const next = Math.max(0, Math.min(options.length - 1, selectedIndex + delta));
      const nextValue = options[next];
      if (nextValue != null && nextValue !== value) onChange(nextValue);
    },
    [onChange, options, selectedIndex, value]
  );

  useEffect(() => {
    const el = rootRef.current;
    if (!el) return;

    function onWheel(event: WheelEvent) {
      event.preventDefault();
      event.stopPropagation();
      if (Math.abs(event.deltaY) < 1) return;

      if (isWheelNotch(event)) {
        wheelAccumulatorRef.current = 0;
        advance(Math.sign(event.deltaY));
        return;
      }

      wheelAccumulatorRef.current += event.deltaY;
      advance(takeSteps(wheelAccumulatorRef, TRACKPAD_DELTA_PER_STEP));
    }

    function onTouchMove(event: TouchEvent) {
      event.preventDefault();
    }

    el.addEventListener("wheel", onWheel, { passive: false });
    el.addEventListener("touchmove", onTouchMove, { passive: false });
    return () => {
      el.removeEventListener("wheel", onWheel);
      el.removeEventListener("touchmove", onTouchMove);
    };
  }, [advance]);

  const endDrag = useCallback(
    (pointerId: number) => {
      const state = dragRef.current;
      if (state.pointerId !== pointerId) return;

      if (!state.dragged && state.startValue) {
        onChange(state.startValue);
      }

      dragRef.current = {
        pointerId: null,
        startY: 0,
        lastY: 0,
        startValue: null,
        dragged: false,
      };
      stepAccumulatorRef.current = 0;
      rootRef.current?.releasePointerCapture(pointerId);
    },
    [onChange]
  );

  return (
    <div
      ref={rootRef}
      role="listbox"
      aria-label={ariaLabel}
      aria-activedescendant={`${idPrefix}-${value}`}
      tabIndex={0}
      className={cn(
        "relative w-full touch-none select-none overflow-hidden rounded-md",
        "outline-none focus-visible:ring-3 focus-visible:ring-ring/50",
        className
      )}
      style={{ height: TIME_WHEEL_HEIGHT_PX }}
      onKeyDown={(event) => {
        if (event.key === "ArrowDown" || event.key === "ArrowUp") {
          event.preventDefault();
          advance(event.key === "ArrowDown" ? 1 : -1);
        }
      }}
      onPointerDown={(event) => {
        if (event.button !== 0) return;
        const option = (event.target as HTMLElement).closest<HTMLButtonElement>(
          "[data-option]"
        );
        dragRef.current = {
          pointerId: event.pointerId,
          startY: event.clientY,
          lastY: event.clientY,
          startValue: option?.dataset.option ?? value,
          dragged: false,
        };
        stepAccumulatorRef.current = 0;
        rootRef.current?.setPointerCapture(event.pointerId);
        event.preventDefault();
      }}
      onPointerMove={(event) => {
        const state = dragRef.current;
        if (state.pointerId !== event.pointerId) return;

        const dy = event.clientY - state.lastY;
        state.lastY = event.clientY;
        if (Math.abs(event.clientY - state.startY) > TIME_WHEEL_CLICK_SLOP_PX) {
          state.dragged = true;
        }
        if (!state.dragged) return;

        stepAccumulatorRef.current += dy;
        let steps = 0;
        while (stepAccumulatorRef.current >= TIME_WHEEL_DRAG_STEP_PX) {
          steps += 1;
          stepAccumulatorRef.current -= TIME_WHEEL_DRAG_STEP_PX;
        }
        while (stepAccumulatorRef.current <= -TIME_WHEEL_DRAG_STEP_PX) {
          steps -= 1;
          stepAccumulatorRef.current += TIME_WHEEL_DRAG_STEP_PX;
        }
        // Dragging down should move toward earlier options.
        advance(-steps);
      }}
      onPointerUp={(event) => endDrag(event.pointerId)}
      onPointerCancel={(event) => endDrag(event.pointerId)}
    >
      <div
        aria-hidden
        className="pointer-events-none absolute inset-x-0 top-1/2 z-10 h-7 -translate-y-1/2 rounded-sm border border-border bg-background dark:bg-background/90"
      />
      <div className="relative z-0 flex flex-col">
        {slots.map((option, slotIndex) => {
          const offset = slotIndex - TIME_WHEEL_RADIUS;
          const selected = offset === 0;
          return (
            <button
              key={`${slotIndex}-${option ?? "empty"}`}
              type="button"
              tabIndex={-1}
              disabled={option == null}
              data-option={option ?? undefined}
              id={option ? `${idPrefix}-${option}` : undefined}
              role="option"
              aria-selected={selected}
              aria-hidden={option == null}
              className={cn(
                "flex shrink-0 items-center justify-center text-sm tabular-nums transition-colors",
                option == null && "invisible",
                selected
                  ? "font-semibold text-foreground"
                  : "font-normal text-muted-foreground dark:text-muted-foreground/90"
              )}
              style={{ height: TIME_WHEEL_ITEM_PX }}
              onClick={() => {
                if (option) onChange(option);
              }}
            >
              {option}
            </button>
          );
        })}
      </div>
    </div>
  );
}

/** One typeable time field; right control opens finite hour/minute/period wheels. */
function PanelTimeControl({
  time,
  defaultTime,
  timeZoneLabel,
  disabled,
  open,
  onOpenChange,
  onChange,
}: {
  time: string;
  defaultTime: string;
  timeZoneLabel: string;
  disabled: boolean;
  open: boolean;
  onOpenChange: (open: boolean) => void;
  onChange: (time: string) => void;
}) {
  const parts = parseTimeParts(time, defaultTime);
  const [typedTime, setTypedTime] = useState(() =>
    formatEditableTime(time, defaultTime)
  );
  const [typedInvalid, setTypedInvalid] = useState(false);

  useEffect(() => {
    setTypedTime(formatEditableTime(time, defaultTime));
    setTypedInvalid(false);
  }, [time, defaultTime]);

  function commitFromParts(
    hour12: string,
    minute: string,
    period: DayPeriod
  ) {
    onChange(to24HourTime(hour12, minute, period));
  }

  function commitTypedTime() {
    const parsed = parseTypedTime(typedTime);
    if (!parsed) {
      setTypedInvalid(true);
      setTypedTime(formatEditableTime(time, defaultTime));
      return;
    }
    setTypedInvalid(false);
    onChange(parsed);
  }

  return (
    <div className="space-y-2">
      <div className="flex">
        <Input
          aria-label={`Time (${timeZoneLabel})`}
          aria-invalid={typedInvalid}
          value={typedTime}
          disabled={disabled}
          placeholder={`11:59 PM ${timeZoneLabel}`}
          className="h-8 rounded-r-none border-r-0"
          onChange={(event) => {
            setTypedTime(event.target.value);
            setTypedInvalid(false);
          }}
          onBlur={commitTypedTime}
          onKeyDown={(event) => {
            if (event.key === "Enter") {
              event.preventDefault();
              commitTypedTime();
            }
          }}
        />
        <Button
          type="button"
          variant="outline"
          disabled={disabled}
          aria-label={open ? "Hide time wheels" : "Show time wheels"}
          aria-expanded={open}
          aria-controls="datetime-time-selector"
          className={cn(
            "h-8 shrink-0 rounded-l-none px-2",
            open && "bg-muted text-foreground"
          )}
          onClick={() => onOpenChange(!open)}
        >
          <ChevronsUpDown className="h-4 w-4" />
        </Button>
      </div>
      {open ? (
        <div
          id="datetime-time-selector"
          className="grid grid-cols-[1fr_1fr_1fr] gap-1 rounded-lg border border-border bg-muted p-1 dark:bg-muted/80"
          role="group"
          aria-label={`Choose time in ${timeZoneLabel}`}
        >
          <FiniteOptionWheel
            aria-label="Hour"
            idPrefix="deadline-hour"
            options={HOUR_12_OPTIONS}
            value={parts.hour12}
            onChange={(hour12) =>
              commitFromParts(hour12, parts.minute, parts.period)
            }
          />
          <FiniteOptionWheel
            aria-label="Minute"
            idPrefix="deadline-minute"
            options={MINUTE_OPTIONS}
            value={parts.minute}
            onChange={(minute) =>
              commitFromParts(parts.hour12, minute, parts.period)
            }
          />
          <FiniteOptionWheel
            aria-label="AM or PM"
            idPrefix="deadline-period"
            options={PERIOD_OPTIONS}
            value={parts.period}
            onChange={(period) =>
              commitFromParts(
                parts.hour12,
                parts.minute,
                period as DayPeriod
              )
            }
          />
        </div>
      ) : null}
    </div>
  );
}

/** Form field: labeled trigger opens the shared calendar in a fixed portal. */
export function DatePickerField({
  id,
  label,
  value,
  onChange,
  disabled,
  name,
  required,
  markedDates,
  rangeFromDates = [],
  minDate,
  className,
  placement = "auto",
}: DatePickerFieldProps) {
  const { triggerRef, panelRef, open, setOpen, panelStyle, closeAndBlur } =
    useCalendarPanel({
      placement,
      estimatedHeight: PANEL_ESTIMATED_HEIGHT_PX,
      layoutKey: value,
    });
  const [month, setMonth] = useState(() =>
    value ? parseISODate(value) : new Date()
  );

  const displayLabel = value
    ? formatISODateLabel(value, {
        month: "short",
        day: "numeric",
        year: "numeric",
      })
    : "Pick a date";

  function openPanel() {
    setMonth(value ? parseISODate(value) : new Date());
    setOpen(true);
  }

  function handleSelect(date: Date | undefined) {
    if (!date) return;
    onChange(toISODate(date));
    closeAndBlur();
  }

  const calendarPanel =
    open && panelStyle && typeof document !== "undefined"
      ? createPortal(
          <div
            ref={panelRef}
            role="dialog"
            aria-label="Choose date"
            className="fixed z-50 w-auto rounded-xl border bg-popover p-1 text-popover-foreground shadow-md ring-1 ring-foreground/10"
            style={{ top: panelStyle.top, left: panelStyle.left }}
          >
            <DatePickerCalendar
              selected={value ? parseISODate(value) : undefined}
              onSelect={handleSelect}
              markedDates={markedDates}
              rangeFromDates={
                value ? [...rangeFromDates, value] : rangeFromDates
              }
              month={month}
              onMonthChange={setMonth}
              minDate={minDate}
            />
          </div>,
          document.body
        )
      : null;

  return (
    <div className={cn("space-y-2", className)}>
      {name && (
        <input type="hidden" name={name} value={value} required={required} />
      )}
      {label && <Label htmlFor={id}>{label}</Label>}
      <Button
        ref={triggerRef}
        id={id}
        type="button"
        variant="outline"
        disabled={disabled}
        aria-expanded={open}
        aria-haspopup="dialog"
        className={cn(
          "h-8 w-full justify-start gap-2 font-normal",
          !value && "text-muted-foreground",
          open && "bg-muted text-foreground"
        )}
        onClick={() => {
          if (open) {
            setOpen(false);
            return;
          }
          openPanel();
        }}
      >
        <CalendarIcon className="h-4 w-4 shrink-0" />
        <span className="truncate">{displayLabel}</span>
      </Button>
      {calendarPanel}
    </div>
  );
}

type DateTimePickerFieldProps = {
  id?: string;
  label?: string;
  /** `YYYY-MM-DDTHH:mm` or empty. */
  value: string;
  onChange: (value: string) => void;
  disabled?: boolean;
  clearable?: boolean;
  /** Used when a date is chosen with no time yet. */
  defaultTime?: string;
  timeZoneLabel?: string;
  emptyLabel?: string;
  rangeFromDates?: string[];
  minDate?: string;
  className?: string;
  placement?: "top" | "bottom" | "auto";
};

/** Date + time in one control; time lives in the shared calendar panel. */
export function DateTimePickerField({
  id,
  label,
  value,
  onChange,
  disabled,
  clearable = true,
  defaultTime = DEFAULT_PICKER_TIME,
  timeZoneLabel = "UTC",
  emptyLabel = "Pick date & time",
  rangeFromDates = [],
  minDate,
  className,
  placement = "auto",
}: DateTimePickerFieldProps) {
  const { date, time } = splitDateTimeValue(value);
  const [timeOpen, setTimeOpen] = useState(false);
  const { triggerRef, panelRef, open, setOpen, panelStyle, closeAndBlur } =
    useCalendarPanel({
      placement,
      estimatedHeight: DATETIME_PANEL_ESTIMATED_HEIGHT_PX,
      layoutKey: `${value}:${timeOpen ? "time" : "date"}`,
    });
  const [month, setMonth] = useState(() =>
    date ? parseISODate(date) : new Date()
  );

  const displayLabel = formatDateTimeTriggerLabel(
    date,
    time,
    emptyLabel,
    timeZoneLabel
  );

  function openPanel() {
    setMonth(date ? parseISODate(date) : new Date());
    setTimeOpen(false);
    setOpen(true);
  }

  function commit(nextDate: string, nextTime: string) {
    if (!nextDate) {
      onChange("");
      return;
    }
    onChange(`${nextDate}T${nextTime || defaultTime}`);
  }

  function handleSelect(selected: Date | undefined) {
    if (!selected) return;
    commit(toISODate(selected), time || defaultTime);
  }

  function handleTimeChange(nextTime: string) {
    if (!date) return;
    commit(date, nextTime || defaultTime);
  }

  function handleClear() {
    setTimeOpen(false);
    onChange("");
    closeAndBlur();
  }

  function handleDone() {
    setTimeOpen(false);
    closeAndBlur();
  }

  const calendarPanel =
    open && panelStyle && typeof document !== "undefined"
      ? createPortal(
          <div
            ref={panelRef}
            role="dialog"
            aria-label="Choose date and time"
            className="fixed z-50 w-auto rounded-xl border bg-popover p-1 text-popover-foreground shadow-md ring-1 ring-foreground/10"
            style={{ top: panelStyle.top, left: panelStyle.left }}
          >
            <DatePickerCalendar
              selected={date ? parseISODate(date) : undefined}
              onSelect={handleSelect}
              rangeFromDates={date ? [...rangeFromDates, date] : rangeFromDates}
              month={month}
              onMonthChange={setMonth}
              minDate={minDate}
            />
            <div className="space-y-2 border-t px-2 pb-2 pt-2">
              <PanelTimeControl
                time={time}
                defaultTime={defaultTime}
                timeZoneLabel={timeZoneLabel}
                disabled={!date}
                open={timeOpen}
                onOpenChange={setTimeOpen}
                onChange={handleTimeChange}
              />
              <div className="flex items-center justify-between gap-2">
                {clearable && value ? (
                  <button
                    type="button"
                    className="text-xs font-medium text-muted-foreground underline-offset-4 hover:underline"
                    onClick={handleClear}
                  >
                    Clear
                  </button>
                ) : (
                  <span />
                )}
                <Button
                  type="button"
                  size="sm"
                  variant="secondary"
                  disabled={!date}
                  onClick={handleDone}
                >
                  Done
                </Button>
              </div>
            </div>
          </div>,
          document.body
        )
      : null;

  return (
    <div className={cn("space-y-2", className)}>
      {label && <Label htmlFor={id}>{label}</Label>}
      <Button
        ref={triggerRef}
        id={id}
        type="button"
        variant="outline"
        disabled={disabled}
        aria-expanded={open}
        aria-haspopup="dialog"
        className={cn(
          "h-8 w-full justify-start gap-2 font-normal",
          !value && "text-muted-foreground",
          open && "bg-muted text-foreground"
        )}
        onClick={() => {
          if (open) {
            setTimeOpen(false);
            setOpen(false);
            return;
          }
          openPanel();
        }}
      >
        <CalendarIcon className="h-4 w-4 shrink-0" />
        <span className="truncate">{displayLabel}</span>
      </Button>
      {calendarPanel}
    </div>
  );
}
