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

export type TournamentPaymentSettings = {
  enabled: boolean;
  requiredBeforeConfirm: boolean;
  firstTeamFeeCents: number | null;
  additionalTeamFeeCents: number | null;
  venmoHandle: string | null;
  zelleHandle: string | null;
  cashappHandle: string | null;
  otherInstructions: string | null;
};

export function paymentSettingsFromTournament(tournament: {
  paymentEnabled: boolean;
  paymentRequiredBeforeConfirm: boolean;
  paymentFirstTeamFeeCents: number | null;
  paymentAdditionalTeamFeeCents: number | null;
  paymentVenmoHandle: string | null;
  paymentZelleHandle: string | null;
  paymentCashappHandle: string | null;
  paymentOtherInstructions: string | null;
}): TournamentPaymentSettings {
  return {
    enabled: tournament.paymentEnabled,
    requiredBeforeConfirm: tournament.paymentRequiredBeforeConfirm,
    firstTeamFeeCents: tournament.paymentFirstTeamFeeCents,
    additionalTeamFeeCents: tournament.paymentAdditionalTeamFeeCents,
    venmoHandle: tournament.paymentVenmoHandle,
    zelleHandle: tournament.paymentZelleHandle,
    cashappHandle: tournament.paymentCashappHandle,
    otherInstructions: tournament.paymentOtherInstructions,
  };
}

export function formatFeeCents(cents: number): string {
  return new Intl.NumberFormat("en-US", {
    style: "currency",
    currency: "USD",
  }).format(cents / 100);
}

export function paymentMethodLabel(
  method: string | null | undefined
): string {
  switch (method) {
    case "venmo":
      return "Venmo";
    case "zelle":
      return "Zelle";
    case "cashapp":
      return "Cash App";
    case "check":
      return "Check";
    case "cash":
      return "Cash";
    case "other":
      return "Other";
    default:
      return "Not specified";
  }
}

export function paymentStatusLabel(status: string): string {
  switch (status) {
    case "unpaid":
      return "Unpaid";
    case "submitted":
      return "Pending review";
    case "confirmed":
      return "Paid";
    case "waived":
      return "Waived";
    default:
      return status;
  }
}

/** One-line summary for the collapsed payment settings card. */
export function paymentSettingsSummary(
  settings: TournamentPaymentSettings
): string {
  if (!settings.enabled) return "Entry fees off";

  const parts: string[] = [];
  if (settings.firstTeamFeeCents != null) {
    const first = formatFeeCents(settings.firstTeamFeeCents);
    const additional =
      settings.additionalTeamFeeCents ?? settings.firstTeamFeeCents;
    if (additional !== settings.firstTeamFeeCents) {
      parts.push(`${first} first / ${formatFeeCents(additional)} additional`);
    } else {
      parts.push(`${first} per team`);
    }
  }
  if (settings.venmoHandle) parts.push(`Venmo ${settings.venmoHandle}`);
  if (settings.zelleHandle) parts.push(`Zelle ${settings.zelleHandle}`);
  if (settings.cashappHandle) parts.push(`Cash App ${settings.cashappHandle}`);
  if (settings.requiredBeforeConfirm) parts.push("Block until paid");
  if (parts.length === 0) return "Entry fees on";
  return parts.join(" · ");
}

export function paymentInstructionsText(
  settings: TournamentPaymentSettings
): string | null {
  if (!settings.enabled) return null;

  const lines: string[] = [];
  if (settings.firstTeamFeeCents != null) {
    const additional =
      settings.additionalTeamFeeCents ?? settings.firstTeamFeeCents;
    lines.push(
      `First team per school: ${formatFeeCents(settings.firstTeamFeeCents)}`
    );
    if (additional !== settings.firstTeamFeeCents) {
      lines.push(`Additional teams: ${formatFeeCents(additional)}`);
    }
  }
  if (settings.venmoHandle) {
    lines.push(`Venmo: ${settings.venmoHandle}`);
  }
  if (settings.zelleHandle) {
    lines.push(`Zelle: ${settings.zelleHandle}`);
  }
  if (settings.cashappHandle) {
    lines.push(`Cash App: ${settings.cashappHandle}`);
  }
  if (settings.otherInstructions?.trim()) {
    lines.push(settings.otherInstructions.trim());
  }

  return lines.length > 0 ? lines.join("\n") : null;
}
