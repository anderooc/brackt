"use server";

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

import { redirect } from "next/navigation";
import { revalidatePath } from "next/cache";
import { db } from "@/lib/db";
import {
  tournaments,
  divisions,
  courts,
  courtDivisions,
  registrations,
  matches,
  pools,
} from "@/lib/db/schema";
import { eq, and, ne, inArray, count } from "drizzle-orm";
import { requireUser } from "@/lib/auth";
import { notifyTeamCaptainsOfRegistrationUpdate } from "@/lib/notifications/tournament-events";
import {
  createTournamentSchema,
  createDivisionSchema,
  registrationAvailabilitySchema,
  updateMatchFormatSchema,
} from "@/lib/validators";
import { flagBlockedContent } from "@/lib/admin/content-flags";
import { validateCourtInput } from "@/lib/tournaments/court-display";
import {
  isPacketTemplateId,
  parsePacketTemplateId,
} from "@/lib/tournaments/packet-pdf-templates";
import { createTournamentWithHostLocks } from "@/lib/tournaments/tournament-creation";
import {
  addTournamentStaffForUser,
  deleteTournamentForUser,
  duplicateTournamentForUser,
  removeTournamentStaffForUser,
  renameTournamentForUser,
  updateTournamentListingForUser,
} from "@/lib/tournaments/tournament-admin";
import { slugify, uniqueSlug } from "@/lib/utils/slug";
import { isTournamentArchived } from "@/lib/tournament-status";
import {
  canCheckInRegistrations,
  canEditRegistrations,
  canEditTournamentSetup,
  resolveCanRunTournamentDayOps,
  resolveIsTournamentOrganizer,
  tournamentPreparationLockedReason,
} from "@/lib/tournaments/permissions";
import {
  getTeamWaiverCompliance,
  waiverBlocksCheckIn,
} from "@/lib/tournaments/waiver-compliance";
import { waiverSettingsFromTournament } from "@/lib/tournaments/waiver-access";
import { paymentSettingsFromTournament } from "@/lib/tournaments/payment-access";
import {
  getPaymentsByRegistrationIds,
  paymentBlocksConfirm,
} from "@/lib/tournaments/payment-compliance";
import { getTournamentInProgressReadiness } from "@/lib/tournaments/tournament-in-progress-readiness";
import {
  ensureDivisionAutoPool,
  syncDivisionAutoPoolMembers,
  syncManyDivisionPools,
} from "@/lib/tournaments/division-pools";
import { ensureDivisionBracketSkeleton } from "@/lib/tournaments/bracket-structure";
import { loadLockedTournamentForOrganizer } from "@/lib/tournaments/locked-tournament-authorization";
import { removeRegistrationsAtomically } from "@/lib/tournaments/registration-roster-mutations";
import { registrationAvailabilityLockedStateError } from "@/lib/tournaments/registrations";
import {
  OperationConflictError,
  OperationValidationError,
} from "@/lib/tournaments/competition-operation-rules";
import {
  promoteNextWaitlistedTeamAtomically,
  removeWaitlistEntryAtomically,
} from "@/lib/tournaments/waitlist-operations";
import { isCreatablePlayFormat } from "@/lib/labels/play-format";
import { invalidatePublicTournamentCachesByIds } from "@/lib/tournaments/public-cache-invalidation";
import type { TournamentStatus } from "@/types";

const ISO_DATE_RE = /^\d{4}-\d{2}-\d{2}$/;

function waitlistDomainError(error: unknown): string | null {
  if (
    error instanceof OperationConflictError ||
    error instanceof OperationValidationError
  ) {
    return error.message;
  }
  return null;
}

function competitionOperationError(error: unknown): string {
  const message = waitlistDomainError(error);
  if (message) return message;
  console.error("Competition operation failed", error);
  return "Could not update tournament data. Try again.";
}

async function invalidateTournamentRegistrationAvailability(
  tournamentId: string
): Promise<void> {
  revalidatePath("/tournaments");
  revalidatePath("/explore");
  revalidatePath("/dashboard");
  revalidatePath("/tournaments/[slug]", "page");
  revalidatePath("/tournaments/[slug]/register", "page");
  await invalidatePublicTournamentCachesByIds([tournamentId], {
    listing: true,
  });
}

export async function createTournament(formData: FormData) {
  const user = await requireUser();
  const requestedPlayFormat =
    formData.get("playFormat") || "pool_to_bracket";
  if (!isCreatablePlayFormat(requestedPlayFormat)) {
    return { error: "Choose a supported tournament format" };
  }

  const parsed = createTournamentSchema.safeParse({
    hostSchoolId: formData.get("hostSchoolId"),
    name: formData.get("name"),
    description: formData.get("description") || undefined,
    date: formData.get("date"),
    location: formData.get("location"),
    address: formData.get("address") || undefined,
    playFormat: requestedPlayFormat,
  });

  if (!parsed.success) {
    return { error: parsed.error.issues[0].message };
  }

  const contentError = await flagBlockedContent(user.id, [
    { area: "tournament.name", text: parsed.data.name },
    { area: "tournament.description", text: parsed.data.description },
    { area: "tournament.location", text: parsed.data.location },
    { area: "tournament.address", text: parsed.data.address },
  ]);
  if (contentError) return { error: contentError };

  const base = slugify(parsed.data.name, "tournament");
  const existingSlugs = await db
    .select({ slug: tournaments.slug })
    .from(tournaments);
  const slug = uniqueSlug(
    base,
    existingSlugs.map((t) => t.slug)
  );

  let tournament: Awaited<ReturnType<typeof createTournamentWithHostLocks>>;
  try {
    tournament = await createTournamentWithHostLocks({
      actorId: user.id,
      hostSchoolId: parsed.data.hostSchoolId,
      name: parsed.data.name,
      slug,
      description: parsed.data.description || null,
      date: parsed.data.date,
      location: parsed.data.location,
      address: parsed.data.address || null,
      playFormat: parsed.data.playFormat,
    });
  } catch (error) {
    return { error: competitionOperationError(error) };
  }

  redirect(`/tournaments/${tournament.slug}`);
}

export async function renameTournament(tournamentId: string, name: string) {
  const user = await requireUser();
  const result = await renameTournamentForUser(user, tournamentId, name);
  if ("error" in result) return result;

  revalidatePath("/tournaments");
  revalidatePath("/explore");
  revalidatePath("/dashboard");
  revalidatePath("/tournaments/[slug]", "page");
  revalidatePath("/tournaments/[slug]/brackets", "page");
  revalidatePath("/tournaments/[slug]/scoring", "page");
  revalidatePath("/tournaments/[slug]/register", "page");

  return { success: true as const, slug: result.slug };
}

export async function updateTournamentListingDetails(
  tournamentId: string,
  input: {
    description: string;
    location: string;
    address: string;
    timeZone?: string;
  }
) {
  const user = await requireUser();
  const result = await updateTournamentListingForUser(user, tournamentId, input);
  if ("error" in result) return result;

  revalidatePath("/tournaments");
  revalidatePath("/explore");
  revalidatePath(`/explore/tournaments/${result.slug}`);
  revalidatePath("/dashboard");
  revalidatePath("/tournaments/[slug]", "page");
  revalidatePath("/tournaments/[slug]/register", "page");

  return {
    success: true as const,
    description: result.description,
    location: result.location,
    address: result.address,
  };
}

export async function updateTournamentRegistrationAvailability(
  tournamentId: string,
  values: { capacity: number | null; deadline: string | null }
) {
  const user = await requireUser();
  const parsed = registrationAvailabilitySchema.safeParse(values);
  if (!parsed.success) {
    const error = parsed.error.issues[0]?.message;
    return { error: error ?? "Enter valid registration availability settings" };
  }
  const result = await db.transaction(async (tx) => {
    const executor = tx as unknown as typeof db;
    const tournament = await loadLockedTournamentForOrganizer(
      tournamentId,
      user.id,
      executor
    );
    if (!tournament) {
      return { error: "Only the organizer can edit registration availability" };
    }
    const lockedStateError = registrationAvailabilityLockedStateError(
      tournament.date
    );
    if (lockedStateError) return { error: lockedStateError };
    const [row] = await executor
      .select({ value: count() })
      .from(registrations)
      .where(eq(registrations.tournamentId, tournamentId));
    const activeCount = row?.value ?? 0;
    if (parsed.data.capacity != null && parsed.data.capacity < activeCount) {
      return { error: `Capacity cannot be below ${activeCount} active registrations` };
    }
    await executor
      .update(tournaments)
      .set({
        registrationCapacity: parsed.data.capacity,
        registrationDeadline: parsed.data.deadline
          ? new Date(parsed.data.deadline)
          : null,
        updatedAt: new Date(),
      })
      .where(eq(tournaments.id, tournamentId));
    return { success: true as const };
  });
  if ("error" in result) return result;

  await invalidateTournamentRegistrationAvailability(tournamentId);
  return { success: true as const };
}

export async function promoteNextWaitlistedTeam(
  tournamentId: string,
  operationId: string
) {
  const user = await requireUser();
  try {
    const result = await promoteNextWaitlistedTeamAtomically({
      tournamentId,
      actorUserId: user.id,
      operationId,
    });
    await invalidateTournamentRegistrationAvailability(tournamentId);
    return { success: true as const, teamId: result.teamId };
  } catch (error) {
    const message = waitlistDomainError(error);
    if (message) return { error: message };
    console.error("Waitlist promotion failed", error);
    throw new Error("Waitlist promotion failed");
  }
}

export async function removeWaitlistedTeam(
  tournamentId: string,
  waitlistEntryId: string
) {
  const user = await requireUser();
  try {
    await removeWaitlistEntryAtomically({
      tournamentId,
      waitlistEntryId,
      actorUserId: user.id,
    });
    await invalidateTournamentRegistrationAvailability(tournamentId);
    return { success: true as const };
  } catch (error) {
    const message = waitlistDomainError(error);
    if (message) return { error: message };
    console.error("Waitlist removal failed", error);
    throw new Error("Waitlist removal failed");
  }
}

const PACKET_NOTES_MAX_LENGTH = 12000;

export async function updateTournamentPacketNotes(
  tournamentId: string,
  packetNotes: string
) {
  const user = await requireUser();

  const trimmed = packetNotes.trim();
  if (trimmed.length > PACKET_NOTES_MAX_LENGTH) {
    return {
      error: `Packet notes must be ${PACKET_NOTES_MAX_LENGTH} characters or fewer.`,
    };
  }

  const contentError = await flagBlockedContent(user.id, [
    { area: "tournament.packet_notes", text: trimmed || null },
  ]);
  if (contentError) return { error: contentError };

  const [tournament] = await db
    .select()
    .from(tournaments)
    .where(eq(tournaments.id, tournamentId))
    .limit(1);

  if (!tournament || !await resolveIsTournamentOrganizer(tournament, user)) {
    return { error: "Only the organizer can edit the tournament packet." };
  }

  if (!await canEditTournamentSetup(tournament, user)) {
    return {
      error:
        tournamentPreparationLockedReason(tournament) ??
        "The tournament packet cannot be edited in the current stage.",
    };
  }

  const notes = trimmed || null;

  await db
    .update(tournaments)
    .set({ packetNotes: notes, updatedAt: new Date() })
    .where(eq(tournaments.id, tournamentId));

  revalidatePath("/tournaments/[slug]", "page");

  return { success: true as const, packetNotes: notes };
}

const HEX_COLOR_RE = /^#[0-9A-Fa-f]{6}$/;

export async function updateTournamentPacketAccentColor(
  tournamentId: string,
  color: string | null
) {
  const user = await requireUser();

  if (color !== null && !HEX_COLOR_RE.test(color)) {
    return { error: "Color must be a 6-digit hex value (e.g. #1A3F7D)." };
  }

  const [tournament] = await db
    .select()
    .from(tournaments)
    .where(eq(tournaments.id, tournamentId))
    .limit(1);

  if (!tournament || !await resolveIsTournamentOrganizer(tournament, user)) {
    return { error: "Only the organizer can edit the tournament packet." };
  }

  await db
    .update(tournaments)
    .set({ packetAccentColor: color, updatedAt: new Date() })
    .where(eq(tournaments.id, tournamentId));

  revalidatePath("/tournaments/[slug]", "page");

  return { success: true as const, packetAccentColor: color };
}

export async function updateTournamentPacketTemplate(
  tournamentId: string,
  template: string
) {
  const user = await requireUser();

  if (!isPacketTemplateId(template)) {
    return { error: "Choose a valid packet template." };
  }
  const packetTemplate = parsePacketTemplateId(template);

  const [tournament] = await db
    .select()
    .from(tournaments)
    .where(eq(tournaments.id, tournamentId))
    .limit(1);

  if (!tournament || !(await resolveIsTournamentOrganizer(tournament, user))) {
    return { error: "Only the organizer can edit the tournament packet." };
  }

  await db
    .update(tournaments)
    .set({ packetTemplate, updatedAt: new Date() })
    .where(eq(tournaments.id, tournamentId));

  revalidatePath("/tournaments/[slug]", "page");

  return { success: true as const, packetTemplate };
}

/**
 * Updates the per-set scoring rules used everywhere matches are scored. Already
 * completed sets are not touched so changing format mid-tournament is safe.
 */
/**
 * Marks pool settings as reviewed for the host checklist. Opening the Pool
 * settings dialog and closing it is enough; values do not need to change.
 */
export async function acknowledgePoolSettings(tournamentId: string) {
  const user = await requireUser();

  const [tournament] = await db
    .select({
      id: tournaments.id,
      organizerId: tournaments.organizerId,
      hostSchoolId: tournaments.hostSchoolId,
      poolSettingsSavedAt: tournaments.poolSettingsSavedAt,
    })
    .from(tournaments)
    .where(eq(tournaments.id, tournamentId))
    .limit(1);

  if (!tournament || !(await resolveIsTournamentOrganizer(tournament, user))) {
    return { error: "Only the organizer can update pool settings" };
  }

  if (tournament.poolSettingsSavedAt) {
    return { success: true as const, alreadyAcknowledged: true as const };
  }

  await db
    .update(tournaments)
    .set({
      poolSettingsSavedAt: new Date(),
      updatedAt: new Date(),
    })
    .where(eq(tournaments.id, tournamentId));

  revalidatePath("/tournaments/[slug]", "page");
  revalidatePath("/tournaments/[slug]/scoring", "page");
  return { success: true as const, alreadyAcknowledged: false as const };
}

export async function updateTournamentMatchFormat(
  tournamentId: string,
  input: {
    matchFormat: string;
    setStartingScore: number;
    setTargetScore: number;
    tiebreakTargetScore: number;
    warmupFormat: string;
    warmupHittingSeconds?: number | null;
    warmupServingSeconds?: number | null;
    poolTiebreakCriteria: string[];
  }
) {
  const user = await requireUser();

  const parsed = updateMatchFormatSchema.safeParse(input);
  if (!parsed.success) {
    return { error: parsed.error.issues[0]?.message ?? "Invalid match format" };
  }

  const [tournament] = await db
    .select()
    .from(tournaments)
    .where(eq(tournaments.id, tournamentId))
    .limit(1);

  if (!tournament || !await resolveIsTournamentOrganizer(tournament, user)) {
    return { error: "Only the organizer can change the match format" };
  }

  const isCustom = parsed.data.warmupFormat === "custom";

  await db
    .update(tournaments)
    .set({
      matchFormat: parsed.data.matchFormat,
      setStartingScore: parsed.data.setStartingScore,
      setTargetScore: parsed.data.setTargetScore,
      tiebreakTargetScore: parsed.data.tiebreakTargetScore,
      warmupFormat: parsed.data.warmupFormat,
      warmupHittingSeconds: isCustom
        ? (parsed.data.warmupHittingSeconds ?? null)
        : null,
      warmupServingSeconds: isCustom
        ? (parsed.data.warmupServingSeconds ?? null)
        : null,
      poolTiebreakCriteria: parsed.data.poolTiebreakCriteria,
      poolSettingsSavedAt: new Date(),
      updatedAt: new Date(),
    })
    .where(eq(tournaments.id, tournamentId));

  revalidatePath("/tournaments/[slug]", "page");
  revalidatePath("/tournaments/[slug]/scoring", "page");
  return { success: true as const };
}

export async function deleteTournament(
  tournamentId: string,
  confirmationName: string
) {
  const user = await requireUser();
  const result = await deleteTournamentForUser(user, tournamentId, confirmationName);
  if ("error" in result) return result;

  revalidatePath("/tournaments");
  revalidatePath("/explore");
  revalidatePath("/dashboard");
  revalidatePath("/tournaments/[slug]", "page");
  revalidatePath("/tournaments/[slug]/brackets", "page");
  revalidatePath("/tournaments/[slug]/scoring", "page");
  revalidatePath("/tournaments/[slug]/register", "page");

  return { success: true as const };
}

export async function duplicateTournament(tournamentId: string) {
  const user = await requireUser();
  const result = await duplicateTournamentForUser(user, tournamentId);
  if ("error" in result) return result;

  revalidatePath("/tournaments");
  revalidatePath("/dashboard");
  return { success: true as const, slug: result.slug };
}

export async function addTournamentStaff(
  tournamentId: string,
  formData: FormData
) {
  const user = await requireUser();
  const result = await addTournamentStaffForUser(user, tournamentId, {
    email: formData.get("email"),
    role: formData.get("role"),
  });
  if ("error" in result) return result;

  revalidatePath("/tournaments/[slug]", "page");
  return { success: true as const, member: result.member };
}

export async function removeTournamentStaff(
  tournamentId: string,
  staffUserId: string
) {
  const user = await requireUser();
  const result = await removeTournamentStaffForUser(user, tournamentId, staffUserId);
  if ("error" in result) return result;

  revalidatePath("/tournaments/[slug]", "page");
  return { success: true as const };
}

export async function updateTournamentStatus(
  tournamentId: string,
  status: TournamentStatus
) {
  const user = await requireUser();

  const [tournament] = await db
    .select()
    .from(tournaments)
    .where(eq(tournaments.id, tournamentId))
    .limit(1);

  if (!tournament || !await resolveIsTournamentOrganizer(tournament, user)) {
    return { error: "Only the organizer can update tournament status" };
  }

  // Past-date tournaments are archived; status is read-only until the
  // organizer pushes the date forward via updateTournamentDate.
  if (isTournamentArchived(tournament.date)) {
    return {
      error:
        "This tournament is archived (past its date). Update the date first to change status.",
    };
  }

  const allowed: TournamentStatus[] = [
    "draft",
    "registration_open",
    "registration_closed",
    "in_progress",
    "completed",
  ];
  if (!allowed.includes(status)) {
    return { error: "Invalid tournament status" };
  }

  if (status === "in_progress" && tournament.status !== "in_progress") {
    const readiness = await getTournamentInProgressReadiness(tournament);
    if (!readiness.ready && readiness.error) {
      return { error: readiness.error };
    }
  }

  const deadlineCleared =
    status === "registration_open" &&
    tournament.registrationDeadline != null &&
    tournament.registrationDeadline.getTime() <= Date.now();
  await db
    .update(tournaments)
    .set({
      status,
      // Reopening after the public deadline should actually open registration.
      ...(deadlineCleared ? { registrationDeadline: null } : {}),
      updatedAt: new Date(),
    })
    .where(eq(tournaments.id, tournamentId));

  revalidatePath("/tournaments");
  revalidatePath("/explore");
  revalidatePath("/dashboard");
  revalidatePath("/tournaments/[slug]", "page");
  revalidatePath("/tournaments/[slug]/brackets", "page");
  revalidatePath("/tournaments/[slug]/register", "page");
  await invalidatePublicTournamentCachesByIds([tournamentId], {
    listing: true,
  });
  return { success: true as const, deadlineCleared };
}

/** Updates the tournament date ("Edit date" in the header dropdown). */
export async function updateTournamentDate(
  tournamentId: string,
  date: string
) {
  const user = await requireUser();

  const trimmed = (date ?? "").trim();
  if (!ISO_DATE_RE.test(trimmed)) {
    return { error: "Pick a valid date" };
  }

  const [tournament] = await db
    .select()
    .from(tournaments)
    .where(eq(tournaments.id, tournamentId))
    .limit(1);

  if (!tournament || !await resolveIsTournamentOrganizer(tournament, user)) {
    return { error: "Only the organizer can change the tournament date" };
  }

  if (tournament.date === trimmed) {
    return { success: true as const, date: trimmed };
  }

  await db
    .update(tournaments)
    .set({ date: trimmed, updatedAt: new Date() })
    .where(eq(tournaments.id, tournamentId));

  revalidatePath("/tournaments");
  revalidatePath("/explore");
  revalidatePath("/dashboard");
  revalidatePath("/tournaments/[slug]", "page");
  revalidatePath("/tournaments/[slug]/brackets", "page");
  revalidatePath("/tournaments/[slug]/scoring", "page");
  revalidatePath("/tournaments/[slug]/register", "page");

  return { success: true as const, date: trimmed };
}

export async function addDivision(tournamentId: string, formData: FormData) {
  return addDivisions(tournamentId, formData);
}

/** Create one or more pools; optional per-pool courtIds via `courtId.<index>`. */
export async function addDivisions(tournamentId: string, formData: FormData) {
  const user = await requireUser();

  const [tournament] = await db
    .select()
    .from(tournaments)
    .where(eq(tournaments.id, tournamentId))
    .limit(1);

  if (!tournament || !(await canEditTournamentSetup(tournament, user))) {
    return {
      error:
        "Pools cannot be edited in the current tournament stage. Complete setup before the event starts.",
    };
  }

  const rawNames = formData.getAll("name");
  const names = rawNames
    .filter((value): value is string => typeof value === "string")
    .map((value) => value.trim())
    .filter(Boolean);

  if (names.length === 0) {
    return { error: "Add at least one pool name" };
  }

  const normalizedNames: string[] = [];
  const seenNames = new Set<string>();
  for (const name of names) {
    const parsed = createDivisionSchema.safeParse({ name });
    if (!parsed.success) {
      return { error: parsed.error.issues[0].message };
    }
    const trimmed = parsed.data.name.trim();
    const key = trimmed.toLowerCase();
    if (seenNames.has(key)) {
      return { error: `Duplicate pool name "${trimmed}"` };
    }
    seenNames.add(key);
    normalizedNames.push(trimmed);
  }

  const divContentError = await flagBlockedContent(
    user.id,
    normalizedNames.map((name) => ({ area: "division.name", text: name }))
  );
  if (divContentError) return { error: divContentError };

  const existingDivisions = await db
    .select({ name: divisions.name })
    .from(divisions)
    .where(eq(divisions.tournamentId, tournamentId));
  const existingNames = new Set(
    existingDivisions.map((div) => div.name.trim().toLowerCase())
  );

  for (const name of normalizedNames) {
    if (existingNames.has(name.toLowerCase())) {
      return { error: `A pool named "${name}" already exists` };
    }
  }

  const playFormat = tournament.playFormat ?? "pool_to_bracket";

  const courtIdsByPool = normalizedNames.map((_, index) => [
    ...new Set(
      formData
        .getAll(`courtId.${index}`)
        .filter((value): value is string => typeof value === "string")
        .map((value) => value.trim())
        .filter(Boolean)
    ),
  ]);

  const inserted = await db
    .insert(divisions)
    .values(
      normalizedNames.map((name) => ({
        tournamentId,
        name,
        format: playFormat,
      }))
    )
    .returning({ id: divisions.id });

  if (inserted.length !== normalizedNames.length) {
    return { error: "Could not create pools" };
  }

  for (const row of inserted) {
    await ensureDivisionAutoPool(row.id);
    await ensureDivisionBracketSkeleton(row.id, playFormat);
  }

  let warning: string | undefined;
  for (let index = 0; index < inserted.length; index += 1) {
    const courtIds = courtIdsByPool[index] ?? [];
    if (courtIds.length === 0) continue;
    const assignResult = await setCourtsForDivision(
      tournamentId,
      inserted[index]!.id,
      courtIds
    );
    if (assignResult && "error" in assignResult && assignResult.error) {
      warning = assignResult.error;
      break;
    }
  }

  revalidatePath("/tournaments/[slug]", "page");
  return {
    success: true as const,
    id: inserted[0]!.id,
    ids: inserted.map((row) => row.id),
    ...(warning ? { warning } : {}),
  };
}

export async function removeDivision(tournamentId: string, divisionId: string) {
  const user = await requireUser();

  const [tournament] = await db
    .select()
    .from(tournaments)
    .where(eq(tournaments.id, tournamentId))
    .limit(1);

  if (!tournament || !await canEditTournamentSetup(tournament, user)) {
    return { error: "Pools cannot be removed in the current tournament stage." };
  }

  await db.delete(divisions).where(eq(divisions.id, divisionId));

  revalidatePath("/tournaments/[slug]", "page");
  return { success: true };
}

/** Make pool play and brackets visible to all tournament viewers. */
export async function releaseDivisionPools(
  tournamentId: string,
  divisionId: string
) {
  const user = await requireUser();

  const [tournament] = await db
    .select()
    .from(tournaments)
    .where(eq(tournaments.id, tournamentId))
    .limit(1);

  if (!tournament || !await resolveIsTournamentOrganizer(tournament, user)) {
    return { error: "Only the tournament host can release pools" };
  }

  const [division] = await db
    .select()
    .from(divisions)
    .where(eq(divisions.id, divisionId))
    .limit(1);

  if (!division || division.tournamentId !== tournamentId) {
    return { error: "Pool not found" };
  }

  if (division.poolsReleasedAt) {
    return { success: true as const, alreadyReleased: true as const };
  }

  const poolRows = await db
    .select({ id: pools.id })
    .from(pools)
    .where(eq(pools.divisionId, divisionId))
    .limit(1);

  const poolId = poolRows[0]?.id;
  if (!poolId) {
    return { error: "Set up pool matches before releasing" };
  }

  const [{ value: matchCount }] = await db
    .select({ value: count() })
    .from(matches)
    .where(eq(matches.poolId, poolId));

  if ((matchCount ?? 0) === 0) {
    return {
      error:
        "Save seeding and generate pool matches in Play › Pools before releasing",
    };
  }

  await db
    .update(divisions)
    .set({ poolsReleasedAt: new Date() })
    .where(eq(divisions.id, divisionId));

  revalidatePath("/tournaments/[slug]", "page");
  revalidatePath("/tournaments/[slug]/scoring", "page");
  return { success: true as const };
}

export async function addCourt(tournamentId: string, formData: FormData) {
  return addCourts(tournamentId, formData);
}

/** Create one or more courts; shared location/directions apply to every name. */
export async function addCourts(tournamentId: string, formData: FormData) {
  const user = await requireUser();

  const [tournament] = await db
    .select()
    .from(tournaments)
    .where(eq(tournaments.id, tournamentId))
    .limit(1);

  if (!tournament || !(await canEditTournamentSetup(tournament, user))) {
    return { error: "Courts cannot be edited in the current tournament stage." };
  }

  const rawNames = formData.getAll("name");
  const rawLocation = formData.get("location");
  const rawDirections = formData.get("directions");
  const location =
    typeof rawLocation === "string" ? rawLocation : null;
  const directions =
    typeof rawDirections === "string" ? rawDirections : null;

  const names = rawNames
    .filter((value): value is string => typeof value === "string")
    .map((value) => value.trim())
    .filter(Boolean);

  if (names.length === 0) {
    return { error: "Add at least one court name" };
  }

  const normalizedCourts: {
    name: string;
    location: string | null;
    directions: string | null;
  }[] = [];

  for (const name of names) {
    const normalized = validateCourtInput({ name, location, directions });
    if (!normalized.ok) return { error: normalized.error };
    normalizedCourts.push(normalized);
  }

  const seenNames = new Set<string>();
  for (const court of normalizedCourts) {
    const key = court.name.toLowerCase();
    if (seenNames.has(key)) {
      return { error: `Duplicate court name "${court.name}"` };
    }
    seenNames.add(key);
  }

  const contentFields = normalizedCourts.flatMap((court) => [
    { area: "court.name", text: court.name },
    ...(court.location
      ? [{ area: "court.location", text: court.location }]
      : []),
    ...(court.directions
      ? [{ area: "court.directions", text: court.directions }]
      : []),
  ]);
  const courtContentError = await flagBlockedContent(user.id, contentFields);
  if (courtContentError) return { error: courtContentError };

  const existingCourts = await db
    .select({ name: courts.name })
    .from(courts)
    .where(eq(courts.tournamentId, tournamentId));
  const existingNames = new Set(
    existingCourts.map((court) => court.name.trim().toLowerCase())
  );

  for (const court of normalizedCourts) {
    if (existingNames.has(court.name.toLowerCase())) {
      return { error: `A court named "${court.name}" already exists` };
    }
  }

  const inserted = await db
    .insert(courts)
    .values(
      normalizedCourts.map((court) => ({
        tournamentId,
        name: court.name,
        location: court.location,
        directions: court.directions,
      }))
    )
    .returning({ id: courts.id });

  if (inserted.length !== normalizedCourts.length) {
    return { error: "Could not create courts" };
  }

  revalidatePath("/tournaments/[slug]", "page");
  revalidatePath("/explore/tournaments/[slug]", "page");
  return {
    success: true as const,
    id: inserted[0]!.id,
    ids: inserted.map((row) => row.id),
  };
}

export async function updateCourt(
  tournamentId: string,
  courtId: string,
  formData: FormData
) {
  const user = await requireUser();

  const [tournament] = await db
    .select()
    .from(tournaments)
    .where(eq(tournaments.id, tournamentId))
    .limit(1);

  if (!tournament || !(await canEditTournamentSetup(tournament, user))) {
    return { error: "Courts cannot be edited in the current tournament stage." };
  }

  const [existingCourt] = await db
    .select({ id: courts.id })
    .from(courts)
    .where(and(eq(courts.id, courtId), eq(courts.tournamentId, tournamentId)))
    .limit(1);
  if (!existingCourt) {
    return { error: "Court not found" };
  }

  const rawName = formData.get("name");
  const rawLocation = formData.get("location");
  const rawDirections = formData.get("directions");
  const normalized = validateCourtInput({
    name: typeof rawName === "string" ? rawName : "",
    location: typeof rawLocation === "string" ? rawLocation : null,
    directions: typeof rawDirections === "string" ? rawDirections : null,
  });
  if (!normalized.ok) return { error: normalized.error };

  const courtContentError = await flagBlockedContent(user.id, [
    { area: "court.name", text: normalized.name },
    ...(normalized.location
      ? [{ area: "court.location", text: normalized.location }]
      : []),
    ...(normalized.directions
      ? [{ area: "court.directions", text: normalized.directions }]
      : []),
  ]);
  if (courtContentError) return { error: courtContentError };

  const existingCourts = await db
    .select({ id: courts.id, name: courts.name })
    .from(courts)
    .where(eq(courts.tournamentId, tournamentId));

  const duplicateCourt = existingCourts.some(
    (court) =>
      court.id !== courtId &&
      court.name.trim().toLowerCase() === normalized.name.toLowerCase()
  );
  if (duplicateCourt) {
    return { error: "A court with this name already exists" };
  }

  await db
    .update(courts)
    .set({
      name: normalized.name,
      location: normalized.location,
      directions: normalized.directions,
    })
    .where(and(eq(courts.id, courtId), eq(courts.tournamentId, tournamentId)));

  revalidatePath("/tournaments/[slug]", "page");
  revalidatePath("/explore/tournaments/[slug]", "page");
  return { success: true as const };
}

export async function removeCourt(tournamentId: string, courtId: string) {
  const user = await requireUser();

  const [tournament] = await db
    .select()
    .from(tournaments)
    .where(eq(tournaments.id, tournamentId))
    .limit(1);

  if (!tournament || !(await canEditTournamentSetup(tournament, user))) {
    return { error: "Courts cannot be removed in the current tournament stage." };
  }

  await db
    .delete(courts)
    .where(and(eq(courts.id, courtId), eq(courts.tournamentId, tournamentId)));

  revalidatePath("/tournaments/[slug]", "page");
  revalidatePath("/explore/tournaments/[slug]", "page");
  return { success: true };
}

export async function updateRegistrationStatus(
  registrationId: string,
  status: "confirmed" | "pending" | "checked_in"
) {
  const user = await requireUser();

  const [reg] = await db
    .select()
    .from(registrations)
    .where(eq(registrations.id, registrationId))
    .limit(1);

  if (!reg) return { error: "Registration not found" };

  const [tournament] = await db
    .select()
    .from(tournaments)
    .where(eq(tournaments.id, reg.tournamentId))
    .limit(1);

  if (!tournament) {
    return { error: "Registration not found" };
  }

  const isCheckInTransition =
    status === "checked_in" ||
    (status === "confirmed" && reg.status === "checked_in");

  if (isCheckInTransition) {
    if (!(await resolveCanRunTournamentDayOps(tournament, user))) {
      return { error: "Only hosts or staff can update check-in." };
    }
  } else if (!(await resolveIsTournamentOrganizer(tournament, user))) {
    return { error: "Only the organizer can update registrations" };
  }

  if (status === "checked_in") {
    if (!await canCheckInRegistrations(tournament, user)) {
      return {
        error: "Teams can only be checked in while the tournament is in progress.",
      };
    }

    const waiverSettings = waiverSettingsFromTournament(tournament);
    const compliance = await getTeamWaiverCompliance(tournament, reg.teamId);
    if (waiverBlocksCheckIn(waiverSettings, compliance)) {
      return {
        error: `Waiver incomplete (${compliance.completedCount}/${compliance.totalCount}). Complete waivers or waive players before check-in.`,
      };
    }
  } else if (status === "confirmed" && reg.status === "checked_in") {
    if (!await canCheckInRegistrations(tournament, user)) {
      return {
        error: "Check-in can only be undone while the tournament is in progress.",
      };
    }
  } else if (!await canEditRegistrations(tournament, user)) {
    return {
      error: "Registrations cannot be updated in the current tournament stage.",
    };
  }

  if (status === "confirmed" && reg.status === "pending") {
    const paymentSettings = paymentSettingsFromTournament(tournament);
    const payments = await getPaymentsByRegistrationIds([registrationId]);
    const payment = payments.get(registrationId);
    if (paymentBlocksConfirm(paymentSettings, payment)) {
      const label =
        payment?.status === "submitted"
          ? "Payment submitted — confirm or waive before approving registration."
          : "Payment required before confirming this registration.";
      return { error: label };
    }
  }

  if (reg.status === status) {
    return { success: true };
  }

  await db
    .update(registrations)
    .set({ status })
    .where(eq(registrations.id, registrationId));

  if (reg.divisionId) {
    await syncDivisionAutoPoolMembers(reg.tournamentId, reg.divisionId);
  }

  try {
    await notifyTeamCaptainsOfRegistrationUpdate({
      teamIds: [reg.teamId],
      tournamentId: tournament.id,
      tournamentSlug: tournament.slug,
      tournamentName: tournament.name,
      status,
    });
  } catch {
    // Status already saved; in-app copy is best-effort.
  }

  revalidatePath("/tournaments/[slug]", "page");
  revalidatePath("/tournaments/[slug]/brackets", "page");
  revalidatePath("/notifications");
  return { success: true };
}

/** Confirm multiple pending registrations in one action (e.g. all teams from a school). */
export async function confirmPendingRegistrations(
  tournamentId: string,
  registrationIds: string[]
) {
  const user = await requireUser();
  const uniqueIds = [...new Set(registrationIds)];
  if (uniqueIds.length === 0) {
    return { error: "No registrations selected" };
  }

  const [tournament] = await db
    .select()
    .from(tournaments)
    .where(eq(tournaments.id, tournamentId))
    .limit(1);

  if (!tournament || !await resolveIsTournamentOrganizer(tournament, user)) {
    return { error: "Only the organizer can update registrations" };
  }

  if (!await canEditRegistrations(tournament, user)) {
    return {
      error: "Registrations cannot be updated in the current tournament stage.",
    };
  }

  const rows = await db
    .select({
      id: registrations.id,
      divisionId: registrations.divisionId,
      teamId: registrations.teamId,
    })
    .from(registrations)
    .where(
      and(
        eq(registrations.tournamentId, tournamentId),
        inArray(registrations.id, uniqueIds),
        eq(registrations.status, "pending")
      )
    );

  if (rows.length !== uniqueIds.length) {
    return {
      error: "Some registrations are missing or no longer pending",
    };
  }

  const paymentSettings = paymentSettingsFromTournament(tournament);
  if (paymentSettings.enabled && paymentSettings.requiredBeforeConfirm) {
    const payments = await getPaymentsByRegistrationIds(uniqueIds);
    const blocked = uniqueIds.filter((id) =>
      paymentBlocksConfirm(paymentSettings, payments.get(id))
    );
    if (blocked.length > 0) {
      return {
        error: `Payment required before confirming ${blocked.length} registration${blocked.length === 1 ? "" : "s"}. Mark paid or waive in Settings › Payment.`,
      };
    }
  }

  await db
    .update(registrations)
    .set({ status: "confirmed" })
    .where(inArray(registrations.id, uniqueIds));

  await syncManyDivisionPools(
    tournamentId,
    rows.map((r) => r.divisionId)
  );

  try {
    await notifyTeamCaptainsOfRegistrationUpdate({
      teamIds: rows.map((row) => row.teamId),
      tournamentId: tournament.id,
      tournamentSlug: tournament.slug,
      tournamentName: tournament.name,
      status: "confirmed",
    });
  } catch {
    // Status already saved; in-app copy is best-effort.
  }

  revalidatePath("/tournaments/[slug]", "page");
  revalidatePath("/tournaments/[slug]/brackets", "page");
  revalidatePath("/notifications");
  return { success: true as const, count: rows.length };
}

export async function updateDivision(
  tournamentId: string,
  divisionId: string,
  formData: FormData
) {
  const user = await requireUser();

  const [tournament] = await db
    .select()
    .from(tournaments)
    .where(eq(tournaments.id, tournamentId))
    .limit(1);

  if (!tournament || !await canEditTournamentSetup(tournament, user)) {
    return { error: "Pools cannot be edited in the current tournament stage." };
  }

  const [existingDiv] = await db
    .select()
    .from(divisions)
    .where(eq(divisions.id, divisionId))
    .limit(1);

  if (!existingDiv || existingDiv.tournamentId !== tournamentId) {
    return { error: "Pool not found" };
  }

  const parsed = createDivisionSchema.safeParse({
    name: formData.get("name"),
  });

  if (!parsed.success) {
    return { error: parsed.error.issues[0].message };
  }

  const divContentError = await flagBlockedContent(user.id, [
    { area: "division.name", text: parsed.data.name },
  ]);
  if (divContentError) return { error: divContentError };

  const normalizedName = parsed.data.name.trim().toLowerCase();

  const others = await db
    .select({ name: divisions.name })
    .from(divisions)
    .where(
      and(
        eq(divisions.tournamentId, tournamentId),
        ne(divisions.id, divisionId)
      )
    );

  if (
    others.some((d) => d.name.trim().toLowerCase() === normalizedName)
  ) {
    return { error: "A pool with this name already exists" };
  }

  await db
    .update(divisions)
    .set({
      name: parsed.data.name.trim(),
    })
    .where(eq(divisions.id, divisionId));

  revalidatePath("/tournaments/[slug]", "page");
  revalidatePath("/tournaments/[slug]/brackets", "page");
  return { success: true };
}

export async function setCourtsForDivision(
  tournamentId: string,
  divisionId: string,
  courtIds: string[]
) {
  const user = await requireUser();

  const [tournament] = await db
    .select()
    .from(tournaments)
    .where(eq(tournaments.id, tournamentId))
    .limit(1);

  if (!tournament || !await canEditTournamentSetup(tournament, user)) {
    return { error: "Court assignments cannot be changed in the current tournament stage." };
  }

  const [div] = await db
    .select()
    .from(divisions)
    .where(eq(divisions.id, divisionId))
    .limit(1);

  if (!div || div.tournamentId !== tournamentId) {
    return { error: "Pool not found" };
  }

  const uniqueIds = [...new Set(courtIds)];
  if (uniqueIds.length !== courtIds.length) {
    return { error: "Duplicate court selection" };
  }

  try {
    await db.transaction(async (tx) => {
      await tx
        .delete(courtDivisions)
        .where(eq(courtDivisions.divisionId, divisionId));

      if (uniqueIds.length === 0) return;

      const rows = await tx
        .select({ id: courts.id })
        .from(courts)
        .where(
          and(
            eq(courts.tournamentId, tournamentId),
            inArray(courts.id, uniqueIds)
          )
        );

      if (rows.length !== uniqueIds.length) {
        throw new Error("invalid_courts");
      }

      await tx.insert(courtDivisions).values(
        uniqueIds.map((courtId) => ({ courtId, divisionId }))
      );
    });
  } catch {
    return { error: "Could not update court assignments" };
  }

  revalidatePath("/tournaments/[slug]", "page");
  return { success: true };
}

export async function setRegistrationDivision(
  registrationId: string,
  divisionId: string | null
) {
  const user = await requireUser();

  const [reg] = await db
    .select()
    .from(registrations)
    .where(eq(registrations.id, registrationId))
    .limit(1);

  if (!reg) return { error: "Registration not found" };

  const [tournament] = await db
    .select()
    .from(tournaments)
    .where(eq(tournaments.id, reg.tournamentId))
    .limit(1);

  if (!tournament || !await canEditRegistrations(tournament, user)) {
    return {
      error: "Pool assignments cannot be changed in the current tournament stage.",
    };
  }

  if (divisionId) {
    const [div] = await db
      .select()
      .from(divisions)
      .where(eq(divisions.id, divisionId))
      .limit(1);

    if (!div || div.tournamentId !== reg.tournamentId) {
      return { error: "Invalid pool for this tournament" };
    }
  }

  const previousDivisionId = reg.divisionId;

  await db
    .update(registrations)
    .set({ divisionId })
    .where(eq(registrations.id, registrationId));

  await syncManyDivisionPools(reg.tournamentId, [
    previousDivisionId,
    divisionId,
  ]);

  revalidatePath("/tournaments/[slug]", "page");
  revalidatePath("/tournaments/[slug]/brackets", "page");
  return { success: true };
}

/** Assign multiple registrations to one pool (or unassign) in a single update. */
export async function bulkAssignRegistrationsToDivision(
  tournamentId: string,
  registrationIds: string[],
  divisionId: string | null
) {
  const user = await requireUser();
  const uniqueIds = [...new Set(registrationIds)];
  if (uniqueIds.length === 0) {
    return { error: "No teams selected" };
  }

  const [tournament] = await db
    .select()
    .from(tournaments)
    .where(eq(tournaments.id, tournamentId))
    .limit(1);

  if (!tournament || !await resolveIsTournamentOrganizer(tournament, user)) {
    return { error: "Only the organizer can update registrations" };
  }

  if (!await canEditRegistrations(tournament, user)) {
    return {
      error: "Pool assignments cannot be changed in the current tournament stage.",
    };
  }

  if (divisionId) {
    const [div] = await db
      .select({ id: divisions.id, tournamentId: divisions.tournamentId })
      .from(divisions)
      .where(eq(divisions.id, divisionId))
      .limit(1);
    if (!div || div.tournamentId !== tournamentId) {
      return { error: "Invalid pool for this tournament" };
    }
  }

  const rows = await db
    .select({ id: registrations.id, divisionId: registrations.divisionId })
    .from(registrations)
    .where(
      and(
        eq(registrations.tournamentId, tournamentId),
        inArray(registrations.id, uniqueIds)
      )
    );
  if (rows.length !== uniqueIds.length) {
    return { error: "Some registrations no longer exist" };
  }

  await db
    .update(registrations)
    .set({ divisionId })
    .where(
      and(
        eq(registrations.tournamentId, tournamentId),
        inArray(registrations.id, uniqueIds)
      )
    );

  await syncManyDivisionPools(tournamentId, [
    divisionId,
    ...rows.map((r) => r.divisionId),
  ]);

  revalidatePath("/tournaments/[slug]", "page");
  revalidatePath("/tournaments/[slug]/brackets", "page");
  return { success: true as const, count: rows.length };
}

/** Host-only: delete multiple registrations from a tournament at once. */
export async function bulkRemoveRegistrations(
  tournamentId: string,
  registrationIds: string[]
) {
  const user = await requireUser();
  const uniqueIds = [...new Set(registrationIds)];
  if (uniqueIds.length === 0) {
    return { error: "No teams selected" };
  }

  const [tournament] = await db
    .select()
    .from(tournaments)
    .where(eq(tournaments.id, tournamentId))
    .limit(1);

  if (!tournament || !await resolveIsTournamentOrganizer(tournament, user)) {
    return { error: "Only the organizer can remove teams" };
  }

  if (!await canEditRegistrations(tournament, user)) {
    return {
      error: "Teams cannot be removed in the current tournament stage.",
    };
  }

  let count: number;
  try {
    const result = await removeRegistrationsAtomically({
      tournamentId,
      registrationIds: uniqueIds,
      actorUserId: user.id,
    });
    count = result.count;
  } catch (error) {
    return { error: competitionOperationError(error) };
  }

  await invalidatePublicTournamentCachesByIds([tournamentId], {
    listing: true,
  });
  revalidatePath("/tournaments/[slug]", "page");
  revalidatePath("/tournaments/[slug]/register", "page");
  revalidatePath("/tournaments/[slug]/brackets", "page");
  return { success: true as const, count };
}
