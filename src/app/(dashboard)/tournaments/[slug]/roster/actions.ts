"use server";

/*
 * brackt - Collegiate club volleyball tournament hub
 * Copyright (C) 2026 Andrew Chang
 *
 * This program is free software: you can redistribute it and/or modify
 * it under the terms of the GNU General Public License as published by
 * the Free Software Foundation, either version 3 of the License, or
 * (at your option) any later version.
 */

import { revalidatePath } from "next/cache";
import { requireUser } from "@/lib/auth";
import {
  OperationConflictError,
  OperationValidationError,
} from "@/lib/tournaments/competition-operation-rules";
import {
  addSchoolMemberToEventRoster,
  addTournamentRosterMember,
  confirmTournamentRoster,
  moveTournamentRosterMember,
  removeTournamentRosterMember,
} from "@/lib/tournaments/tournament-roster";

function toErrorMessage(error: unknown): string {
  if (
    error instanceof OperationValidationError ||
    error instanceof OperationConflictError
  ) {
    return error.message;
  }
  return "Something went wrong. Try again.";
}

export async function addEventRosterMemberAction(
  registrationId: string,
  userId: string,
  tournamentSlug: string
) {
  const user = await requireUser();
  try {
    await addTournamentRosterMember({
      registrationId,
      userId,
      actorUserId: user.id,
    });
  } catch (error) {
    return { error: toErrorMessage(error) };
  }
  revalidatePath(`/tournaments/${tournamentSlug}`);
  revalidatePath(`/tournaments/${tournamentSlug}/roster/${registrationId}`);
  return { ok: true as const };
}

export async function removeEventRosterMemberAction(
  registrationId: string,
  userId: string,
  tournamentSlug: string
) {
  const user = await requireUser();
  try {
    await removeTournamentRosterMember({
      registrationId,
      userId,
      actorUserId: user.id,
    });
  } catch (error) {
    return { error: toErrorMessage(error) };
  }
  revalidatePath(`/tournaments/${tournamentSlug}`);
  revalidatePath(`/tournaments/${tournamentSlug}/roster/${registrationId}`);
  return { ok: true as const };
}

export async function confirmEventRosterAction(
  registrationId: string,
  tournamentSlug: string
) {
  const user = await requireUser();
  try {
    await confirmTournamentRoster({
      registrationId,
      actorUserId: user.id,
    });
  } catch (error) {
    return { error: toErrorMessage(error) };
  }
  revalidatePath(`/tournaments/${tournamentSlug}`);
  revalidatePath(`/tournaments/${tournamentSlug}/roster/${registrationId}`);
  return { ok: true as const };
}

export async function moveEventRosterMemberAction(
  registrationId: string,
  userId: string,
  tournamentSlug: string
) {
  const user = await requireUser();
  try {
    await moveTournamentRosterMember({
      toRegistrationId: registrationId,
      userId,
      actorUserId: user.id,
    });
  } catch (error) {
    return { error: toErrorMessage(error) };
  }
  revalidatePath(`/tournaments/${tournamentSlug}`);
  revalidatePath(`/tournaments/${tournamentSlug}/roster/${registrationId}`);
  return { ok: true as const };
}

export async function addSchoolMemberToEventRosterAction(
  registrationId: string,
  userId: string,
  tournamentSlug: string
) {
  const user = await requireUser();
  try {
    await addSchoolMemberToEventRoster({
      registrationId,
      userId,
      actorUserId: user.id,
    });
  } catch (error) {
    return { error: toErrorMessage(error) };
  }
  revalidatePath(`/tournaments/${tournamentSlug}`);
  revalidatePath(`/tournaments/${tournamentSlug}/roster/${registrationId}`);
  return { ok: true as const };
}
