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

import { eq } from "drizzle-orm";
import { requireViewer } from "@/lib/api/auth";
import { badRequest, notFound } from "@/lib/api/errors";
import { apiHandler } from "@/lib/api/handler";
import {
  bulkImportSchoolRosterInternal,
  type BulkImportRowInput,
} from "@/lib/api/queries/roster-bulk-import";
import { jsonSuccess } from "@/lib/api/response";
import { db } from "@/lib/db";
import { schools } from "@/lib/db/schema";

interface RouteContext {
  params: Promise<{ slug: string }>;
}

function parseRows(body: Record<string, unknown> | null): BulkImportRowInput[] {
  const rows = body?.rows;
  if (!Array.isArray(rows) || rows.length === 0) {
    throw badRequest("rows must be a non-empty array.");
  }
  return rows.map((row, index) => {
    if (!row || typeof row !== "object") {
      throw badRequest(`rows[${index}] must be an object.`);
    }
    const record = row as Record<string, unknown>;
    if (typeof record.email !== "string" || !record.email.trim()) {
      throw badRequest(`rows[${index}].email is required.`);
    }
    return {
      email: record.email,
      fullName: typeof record.fullName === "string" ? record.fullName : null,
      jerseyNumber:
        typeof record.jerseyNumber === "number" ? record.jerseyNumber : null,
      volleyballPosition:
        typeof record.volleyballPosition === "string"
          ? (record.volleyballPosition as BulkImportRowInput["volleyballPosition"])
          : null,
      role: typeof record.role === "string" ? record.role : undefined,
      title: typeof record.title === "string" ? record.title : null,
    };
  });
}

export const POST = apiHandler(async (request: Request, context: RouteContext) => {
  const { user } = await requireViewer(request);
  const { slug } = await context.params;
  const [school] = await db
    .select({ id: schools.id })
    .from(schools)
    .where(eq(schools.slug, slug))
    .limit(1);
  if (!school) throw notFound("School not found.");

  const body = (await request.json().catch(() => null)) as Record<
    string,
    unknown
  > | null;
  const result = await bulkImportSchoolRosterInternal(
    school.id,
    user,
    parseRows(body)
  );
  if (!result.success && result.error) throw badRequest(result.error);
  return jsonSuccess(result);
});
