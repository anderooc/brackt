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

import { requireViewer } from "@/lib/api/auth";
import { badRequest } from "@/lib/api/errors";
import { apiHandler } from "@/lib/api/handler";
import {
  loadTournamentPacketForHost,
  updateTournamentPacketForHost,
} from "@/lib/api/queries/tournament-host-compliance-settings";
import { jsonSuccess } from "@/lib/api/response";

interface RouteContext {
  params: Promise<{ slug: string }>;
}

export const GET = apiHandler(async (request: Request, context: RouteContext) => {
  const { user } = await requireViewer(request);
  const { slug } = await context.params;
  return jsonSuccess(await loadTournamentPacketForHost(slug, user));
});

export const PATCH = apiHandler(async (request: Request, context: RouteContext) => {
  const { user } = await requireViewer(request);
  const { slug } = await context.params;
  const body = (await request.json().catch(() => null)) as Record<
    string,
    unknown
  > | null;
  if (!body) throw badRequest("Invalid packet payload.");
  const input: {
    notes?: string;
    accentColor?: string | null;
    template?: "center_court" | "match_day" | "clean_sheet";
  } = {};
  if (typeof body.notes === "string") input.notes = body.notes;
  if (body.accentColor === null || typeof body.accentColor === "string") {
    input.accentColor = body.accentColor;
  }
  if (
    body.template === "center_court" ||
    body.template === "match_day" ||
    body.template === "clean_sheet"
  ) {
    input.template = body.template;
  }
  if (
    input.notes === undefined &&
    input.accentColor === undefined &&
    input.template === undefined
  ) {
    throw badRequest("Provide notes, accentColor, and/or template.");
  }
  return jsonSuccess(await updateTournamentPacketForHost(slug, user, input));
});
