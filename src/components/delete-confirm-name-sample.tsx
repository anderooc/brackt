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

import { cn } from "@/lib/utils";

/**
 * Read-only name shown above a delete-confirm Input. Metrics match `Input`
 * (height, padding, radius, type size) so typing feels 1:1 with the sample.
 */
export function DeleteConfirmNameSample({
  name,
  className,
}: {
  name: string;
  className?: string;
}) {
  return (
    <p
      aria-hidden
      className={cn(
        "flex h-8 w-full min-w-0 items-center rounded-lg border border-input bg-muted/40 px-2.5 py-1 text-base text-foreground md:text-sm dark:bg-input/30",
        className
      )}
    >
      <span className="truncate">{name}</span>
    </p>
  );
}
