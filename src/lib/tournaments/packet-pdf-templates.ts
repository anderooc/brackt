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

import {
  COURT,
  INK,
  MUTED,
  NET,
  PAPER,
  RULE,
  WASH,
  WASH_DEEP,
  WHITE,
} from "@/lib/tournaments/packet-pdf-theme";

export const PACKET_TEMPLATE_IDS = [
  "center_court",
  "match_day",
  "clean_sheet",
] as const;

export type PacketTemplateId = (typeof PACKET_TEMPLATE_IDS)[number];

export const DEFAULT_PACKET_TEMPLATE: PacketTemplateId = "center_court";

export const PACKET_TEMPLATE_OPTIONS: ReadonlyArray<{
  id: PacketTemplateId;
  label: string;
  description: string;
}> = [
  {
    id: "center_court",
    label: "Center Court",
    description: "Court blue header with net stripe",
  },
  {
    id: "match_day",
    label: "Match Day",
    description: "School-color header, compact layout",
  },
  {
    id: "clean_sheet",
    label: "Clean Sheet",
    description: "Minimal ink on paper",
  },
];

export function isPacketTemplateId(value: string): value is PacketTemplateId {
  return (PACKET_TEMPLATE_IDS as readonly string[]).includes(value);
}

export function parsePacketTemplateId(
  value: string | null | undefined
): PacketTemplateId {
  if (value && isPacketTemplateId(value)) return value;
  return DEFAULT_PACKET_TEMPLATE;
}

export type PacketHeaderMode = "band" | "minimal";

export type PacketTheme = {
  id: PacketTemplateId;
  accent: string;
  headerMode: PacketHeaderMode;
  headerBg: string;
  headerFg: string;
  showNetRule: boolean;
  showCourtMarkInHeader: boolean;
  numberedSections: boolean;
  paper: string;
  ink: string;
  muted: string;
  rule: string;
  wash: string;
  washDeep: string;
  brand: string;
  tableHeaderBg: string;
  tableHeaderFg: string;
  metaBg: string;
  sectionRule: string;
  /** Horizontal page padding. */
  padX: number;
  /** Space below header / meta before body. */
  bodyTopGap: number;
  sectionGap: number;
  sectionRuleWidth: number;
  headerPadTop: number;
  headerPadBottom: number;
  titleSize: number;
  continuationTop: number;
};

export function resolvePacketTheme(
  templateId: PacketTemplateId,
  accentColor: string
): PacketTheme {
  const accent = accentColor || NET;

  switch (templateId) {
    case "match_day":
      return {
        id: templateId,
        accent,
        headerMode: "band",
        headerBg: accent,
        headerFg: WHITE,
        showNetRule: false,
        showCourtMarkInHeader: false,
        numberedSections: true,
        paper: PAPER,
        ink: INK,
        muted: MUTED,
        rule: RULE,
        wash: WASH,
        washDeep: WASH_DEEP,
        brand: accent,
        tableHeaderBg: accent,
        tableHeaderFg: WHITE,
        metaBg: WASH,
        sectionRule: accent,
        padX: 36,
        bodyTopGap: 14,
        sectionGap: 14,
        sectionRuleWidth: 28,
        headerPadTop: 22,
        headerPadBottom: 0,
        titleSize: 26,
        continuationTop: 28,
      };
    case "clean_sheet":
      return {
        id: templateId,
        accent,
        headerMode: "minimal",
        headerBg: PAPER,
        headerFg: INK,
        showNetRule: false,
        showCourtMarkInHeader: false,
        numberedSections: false,
        paper: WHITE,
        ink: INK,
        muted: MUTED,
        rule: "#E6EAF2",
        wash: "#F7F8FB",
        washDeep: "#EEF1F7",
        brand: INK,
        tableHeaderBg: INK,
        tableHeaderFg: WHITE,
        metaBg: WHITE,
        sectionRule: accent,
        padX: 40,
        bodyTopGap: 10,
        sectionGap: 12,
        sectionRuleWidth: 48,
        headerPadTop: 28,
        headerPadBottom: 10,
        titleSize: 24,
        continuationTop: 28,
      };
    case "center_court":
    default:
      return {
        id: "center_court",
        accent,
        headerMode: "band",
        headerBg: COURT,
        headerFg: WHITE,
        showNetRule: true,
        showCourtMarkInHeader: true,
        numberedSections: true,
        paper: PAPER,
        ink: INK,
        muted: MUTED,
        rule: RULE,
        wash: WASH,
        washDeep: WASH_DEEP,
        brand: COURT,
        tableHeaderBg: accent,
        tableHeaderFg: WHITE,
        metaBg: WASH,
        sectionRule: accent,
        padX: 36,
        bodyTopGap: 14,
        sectionGap: 14,
        sectionRuleWidth: 32,
        headerPadTop: 22,
        headerPadBottom: 0,
        titleSize: 28,
        continuationTop: 28,
      };
  }
}
