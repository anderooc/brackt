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

/** Minimum trimmed description length for the listing checklist step. */
export const LISTING_DESCRIPTION_MIN_LENGTH = 10;

export type ListingDetailsCheckInput = {
  description: string | null | undefined;
  address: string | null | undefined;
  hasScheduledMatches: boolean;
};

export type ListingDetailsCheckResult = {
  complete: boolean;
  descriptionMinLength: boolean;
  hasAddress: boolean;
  mentionsEntryFees: boolean;
  documentsStartTime: boolean;
};

export function descriptionMeetsMinLength(
  description: string | null | undefined
): boolean {
  return (description?.trim().length ?? 0) >= LISTING_DESCRIPTION_MIN_LENGTH;
}

/** Heuristic: description mentions entry fees (flat or first vs additional). */
export function descriptionMentionsEntryFees(
  description: string | null | undefined
): boolean {
  if (!description?.trim()) return false;
  const text = description.toLowerCase();
  const dollarAmounts = text.match(/\$\d+(?:\.\d{2})?/g) ?? [];
  const hasFeeWord =
    /entry\s*fees?|registration\s*fees?|team\s*fees?|cost\s*per\s*team|\bfees?\b|\bprice\b|\bcost\b/.test(
      text
    );
  const mentionsFirstTeam = /first\s+team|1st\s+team|\bfirst\b/.test(text);
  const mentionsAdditionalTeam =
    /additional|each\s+(additional|subsequent|extra)|second\s+team|2nd\s+team|every\s+team\s+after|another\s+team/.test(
      text
    );
  const hasFirstAndAdditional = mentionsFirstTeam && mentionsAdditionalTeam;
  const hasFirstTeamPrice = /first.*\$|1st.*\$|\$.*first/.test(text);
  const hasTwoTierPricing =
    dollarAmounts.length >= 2 &&
    (hasFeeWord || mentionsFirstTeam || mentionsAdditionalTeam);
  const hasPerTeamPricing =
    /per\s+team|\/\s*team|each\s+team/.test(text) && dollarAmounts.length >= 1;
  const hasFlatAllTeamsPricing =
    dollarAmounts.length >= 1 &&
    hasFeeWord &&
    /all\s+teams|every\s+team|same\s+(fee|price|cost)|flat\s+(fee|rate|price)/.test(
      text
    );

  return (
    (hasFeeWord || hasTwoTierPricing || hasPerTeamPricing) &&
    (hasFirstAndAdditional ||
      hasFirstTeamPrice ||
      hasTwoTierPricing ||
      hasPerTeamPricing ||
      hasFlatAllTeamsPricing)
  );
}

export function eventStartTimeDocumented(
  description: string | null | undefined,
  hasScheduledMatches: boolean
): boolean {
  if (hasScheduledMatches) return true;
  if (!description?.trim()) return false;
  return /\b\d{1,2}(:\d{2})?\s*(am|pm)\b|\b\d{1,2}:\d{2}\b|\bstarts?\s+(at|@)\b|\bstart\s*(time|at|s)?\b|\bevent\s+begins\b|\barrive\b|\bdoors\s+open\b|\bnoon\b|\bmidnight\b/i.test(
    description
  );
}

export function evaluateListingDetailsChecklist(
  input: ListingDetailsCheckInput
): ListingDetailsCheckResult {
  const { description, address, hasScheduledMatches } = input;
  const descriptionMinLength = descriptionMeetsMinLength(description);
  const hasAddress = Boolean(address?.trim());
  const mentionsEntryFees = descriptionMentionsEntryFees(description);
  const documentsStartTime = eventStartTimeDocumented(
    description,
    hasScheduledMatches
  );

  return {
    complete:
      descriptionMinLength &&
      hasAddress &&
      mentionsEntryFees &&
      documentsStartTime,
    descriptionMinLength,
    hasAddress,
    mentionsEntryFees,
    documentsStartTime,
  };
}

/** Actionable hint listing only what is still missing. */
export function listingDetailsHint(
  result: ListingDetailsCheckResult,
  hasScheduledMatches: boolean
): string {
  if (result.complete) return "";

  const missing: string[] = [];
  if (!result.descriptionMinLength) missing.push("description");
  if (!result.hasAddress) missing.push("address");
  if (!result.mentionsEntryFees) missing.push("fees");
  if (!result.documentsStartTime && !hasScheduledMatches) {
    missing.push("start time");
  }

  return `Add ${missing.join(", ")} in listing details.`;
}
