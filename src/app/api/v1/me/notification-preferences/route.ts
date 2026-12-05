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

import type { NotificationPreferencesContract } from "@/lib/api/contracts/notification-preferences";
import { requireViewer } from "@/lib/api/auth";
import { badRequest } from "@/lib/api/errors";
import { apiHandler } from "@/lib/api/handler";
import { jsonSuccess } from "@/lib/api/response";
import {
  NOTIFICATION_KINDS,
  loadNotificationPreferencesForUser,
  saveNotificationPreferences,
  type NotificationPreference,
} from "@/lib/notifications/preferences";
import type { UserNotificationKind } from "@/types";

function isPreference(value: unknown): value is NotificationPreference {
  return (
    typeof value === "object" &&
    value !== null &&
    typeof (value as NotificationPreference).pushEnabled === "boolean" &&
    typeof (value as NotificationPreference).emailEnabled === "boolean"
  );
}

export const GET = apiHandler(async (request: Request) => {
  const { user } = await requireViewer(request);
  const preferences = await loadNotificationPreferencesForUser(user.id);
  const body: NotificationPreferencesContract = { preferences };
  return jsonSuccess(body);
});

export const PATCH = apiHandler(async (request: Request) => {
  const { user } = await requireViewer(request);
  const body = (await request.json().catch(() => null)) as Record<
    string,
    unknown
  > | null;
  const rawPrefs = body?.preferences;
  if (!rawPrefs || typeof rawPrefs !== "object") {
    throw badRequest("preferences is required.");
  }

  const prefs: Partial<Record<UserNotificationKind, NotificationPreference>> =
    {};
  for (const kind of NOTIFICATION_KINDS) {
    const value = (rawPrefs as Record<string, unknown>)[kind];
    if (value === undefined) continue;
    if (!isPreference(value)) {
      throw badRequest(`Invalid preference for ${kind}.`);
    }
    prefs[kind] = value;
  }

  if (Object.keys(prefs).length === 0) {
    throw badRequest("Provide at least one notification preference.");
  }

  await saveNotificationPreferences(user.id, prefs);
  const preferences = await loadNotificationPreferencesForUser(user.id);
  return jsonSuccess({
    success: true as const,
    preferences,
  });
});
