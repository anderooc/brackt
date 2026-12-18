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

import type { ReactNode } from "react";
import {
  Document,
  Page,
  Text,
  View,
  StyleSheet,
  Svg,
  Path,
} from "@react-pdf/renderer";
import type {
  PacketData,
  PacketPoolScheduleRow,
  PacketBracketScheduleRow,
} from "@/lib/tournaments/packet-data";
import {
  formatPacketGeneratedAt,
  formatPacketTime,
} from "@/lib/tournaments/packet-data";
import { BracketStructurePages } from "@/lib/tournaments/packet-bracket-pdf";
import {
  formatCourtLabel,
  groupCourtsByLocation,
} from "@/lib/tournaments/court-display";
import {
  COURT,
  COURT_SYMBOL,
  FONT,
  NET,
  WHITE,
  ensurePacketFonts,
} from "@/lib/tournaments/packet-pdf-theme";
import {
  resolvePacketTheme,
  type PacketTheme,
} from "@/lib/tournaments/packet-pdf-templates";

type PacketStyles = ReturnType<typeof buildPacketStyles>;

/** Theme + styles for one packet render. Passed explicitly — react-pdf does not support React context. */
type PacketRender = {
  theme: PacketTheme;
  S: PacketStyles;
};

function buildPacketStyles(theme: PacketTheme) {
  return StyleSheet.create({
    page: {
      paddingTop: 0,
      paddingBottom: 52,
      paddingHorizontal: 0,
      fontSize: 9.5,
      fontFamily: FONT,
      fontWeight: 600,
      lineHeight: 1.35,
      color: theme.ink,
      backgroundColor: theme.paper,
    },
    header: {
      paddingTop: theme.headerPadTop,
      paddingBottom: theme.headerPadBottom,
      paddingHorizontal: theme.padX,
      backgroundColor: theme.headerBg,
    },
    headerEyebrowRow: {
      flexDirection: "row",
      alignItems: "center",
      justifyContent: "space-between",
      marginBottom: 10,
    },
    headerEyebrow: {
      fontSize: 7.5,
      fontWeight: 800,
      color: theme.headerFg,
      letterSpacing: 1.2,
      textTransform: "uppercase",
      opacity: theme.headerMode === "minimal" ? 0.7 : 1,
    },
    headerDate: {
      fontSize: 9,
      fontWeight: 600,
      color: theme.headerFg,
      opacity: theme.headerMode === "minimal" ? 0.75 : 0.92,
    },
    headerTitle: {
      fontSize: theme.titleSize,
      fontWeight: 800,
      color: theme.headerFg,
      letterSpacing: -0.5,
      lineHeight: 1.08,
      marginBottom: 4,
    },
    headerSchool: {
      fontSize: 10,
      fontWeight: 600,
      color: theme.headerFg,
      opacity: theme.headerMode === "minimal" ? 0.7 : 0.9,
      marginBottom: theme.headerMode === "minimal" ? 8 : 12,
    },
    headerNetRule: {
      height: 3,
      backgroundColor: NET,
      marginHorizontal: -theme.padX,
    },
    headerAccentRule: {
      height: 2,
      backgroundColor: theme.accent,
      width: 56,
      marginTop: 6,
      borderRadius: 1,
    },
    metaBand: {
      flexDirection: "row",
      gap: 18,
      paddingTop: 10,
      paddingBottom: 10,
      paddingHorizontal: theme.padX,
      backgroundColor: theme.metaBg,
      borderBottomWidth: theme.headerMode === "minimal" ? 0 : 1,
      borderBottomColor: theme.rule,
      marginBottom: theme.bodyTopGap,
    },
    metaCol: { flex: 1 },
    metaLabel: {
      fontSize: 7,
      fontWeight: 800,
      color: theme.brand,
      letterSpacing: 0.8,
      textTransform: "uppercase",
      marginBottom: 2,
    },
    metaValue: {
      fontSize: 8.5,
      fontWeight: 600,
      color: theme.ink,
      lineHeight: 1.3,
    },
    body: {
      paddingHorizontal: theme.padX,
    },
    locationBlock: {
      marginBottom: theme.sectionGap,
      paddingVertical: 8,
      paddingHorizontal: 10,
      backgroundColor: theme.wash,
      borderRadius: 4,
      borderWidth: 1,
      borderColor: theme.rule,
    },
    locationLabel: {
      fontSize: 7,
      fontWeight: 800,
      color: theme.brand,
      textTransform: "uppercase",
      letterSpacing: 0.8,
      marginBottom: 2,
    },
    locationName: {
      fontSize: 12,
      fontWeight: 800,
      color: theme.ink,
      marginBottom: 2,
    },
    locationAddress: {
      fontSize: 9,
      fontWeight: 600,
      color: theme.muted,
    },
    section: {
      marginBottom: theme.sectionGap,
    },
    sectionHead: {
      flexDirection: "row",
      alignItems: "baseline",
      gap: 6,
      marginBottom: 3,
    },
    sectionIndex: {
      fontSize: 8,
      fontWeight: 800,
      color: theme.brand,
      letterSpacing: 0.3,
    },
    sectionTitle: {
      fontSize: 11,
      fontWeight: 800,
      color: theme.ink,
      letterSpacing: -0.15,
    },
    sectionRule: {
      width: theme.sectionRuleWidth,
      height: 2,
      marginBottom: 7,
      borderRadius: 1,
      backgroundColor: theme.sectionRule,
    },
    subsectionTitle: {
      fontSize: 9,
      fontWeight: 800,
      color: theme.ink,
      marginBottom: 5,
      marginTop: 1,
    },
    paragraph: {
      marginBottom: 3,
      color: theme.ink,
      fontWeight: 600,
      fontSize: 9,
    },
    notes: {
      fontSize: 9,
      whiteSpace: "pre-wrap",
      color: theme.ink,
      lineHeight: 1.4,
      fontWeight: 600,
    },
    ruleGrid: {
      flexDirection: "row",
      flexWrap: "wrap",
      gap: 6,
    },
    ruleCard: {
      width: "48.8%",
      paddingVertical: 6,
      paddingHorizontal: 8,
      backgroundColor: theme.wash,
      borderRadius: 4,
      borderWidth: 1,
      borderColor: theme.rule,
    },
    ruleLabel: {
      fontSize: 7,
      fontWeight: 800,
      color: theme.brand,
      letterSpacing: 0.6,
      textTransform: "uppercase",
      marginBottom: 2,
    },
    ruleValue: {
      fontSize: 9,
      fontWeight: 600,
      color: theme.ink,
      lineHeight: 1.3,
    },
    teamGrid: {
      flexDirection: "row",
      flexWrap: "wrap",
    },
    teamCol: {
      width: "50%",
      paddingRight: 8,
    },
    teamRow: {
      flexDirection: "row",
      alignItems: "center",
      gap: 5,
      marginBottom: 3,
    },
    teamIndex: {
      width: 14,
      fontSize: 7.5,
      fontWeight: 800,
      color: theme.brand,
    },
    teamName: {
      flex: 1,
      fontSize: 9,
      fontWeight: 600,
      color: theme.ink,
    },
    table: {
      borderWidth: 1,
      borderColor: theme.rule,
      borderRadius: 4,
      overflow: "hidden",
      marginBottom: 8,
    },
    tableSubheader: {
      flexDirection: "row",
      paddingVertical: 4,
      paddingHorizontal: 7,
      fontWeight: 800,
      fontSize: 7.5,
      color: theme.brand,
      borderBottomWidth: 1,
      borderBottomColor: theme.rule,
      backgroundColor: theme.washDeep,
    },
    tableHeader: {
      flexDirection: "row",
      paddingVertical: 5,
      paddingHorizontal: 7,
      fontWeight: 800,
      fontSize: 7.5,
      color: theme.tableHeaderFg,
      letterSpacing: 0.25,
      backgroundColor: theme.tableHeaderBg,
    },
    tableRow: {
      flexDirection: "row",
      paddingVertical: 4,
      paddingHorizontal: 7,
      fontSize: 8.5,
      fontWeight: 600,
      borderBottomWidth: 1,
      borderBottomColor: theme.rule,
    },
    tableRowAlt: {
      backgroundColor: theme.wash,
    },
    colSeed: { width: "12%" },
    colTeam: { width: "88%" },
    colTime: { width: "13%" },
    colCourt: { width: "20%" },
    colRound: { width: "15%" },
    colMatch: { width: "52%" },
    emptyState: {
      fontSize: 9,
      color: theme.muted,
      fontWeight: 600,
      padding: 10,
      backgroundColor: theme.wash,
      borderRadius: 4,
      borderWidth: 1,
      borderColor: theme.rule,
    },
    footer: {
      position: "absolute",
      bottom: 18,
      left: theme.padX,
      right: theme.padX,
      flexDirection: "row",
      justifyContent: "space-between",
      alignItems: "center",
      fontSize: 7,
      color: theme.muted,
      fontWeight: 600,
      borderTopWidth: 1,
      borderTopColor: theme.rule,
      paddingTop: 6,
    },
    footerBrandRow: {
      flexDirection: "row",
      alignItems: "center",
      gap: 5,
    },
    footerBrand: {
      fontWeight: 800,
      fontSize: 8,
      color: theme.brand,
      letterSpacing: -0.2,
    },
    footerMeta: {
      fontSize: 6.5,
      color: theme.muted,
      marginTop: 1,
    },
    pageNum: {
      fontSize: 7.5,
      fontWeight: 800,
      color: theme.brand,
    },
    poolLabel: {
      fontSize: 8.5,
      fontWeight: 800,
      color: theme.brand,
      marginBottom: 4,
      letterSpacing: 0.15,
    },
  });
}

let sectionCounter = 0;

function resetSectionCounter() {
  sectionCounter = 0;
}

function nextSectionIndex() {
  sectionCounter += 1;
  return String(sectionCounter).padStart(2, "0");
}

function CourtMark({
  pkt,
  size = 14,
  onDark = false,
}: {
  pkt: PacketRender;
  size?: number;
  onDark?: boolean;
}) {
  const { theme } = pkt;
  const colors = {
    court: onDark ? WHITE : theme.brand === COURT ? COURT : theme.brand,
    net: NET,
  };
  return (
    <Svg viewBox={COURT_SYMBOL.viewBox} width={size} height={size * 0.82}>
      {COURT_SYMBOL.strokes.map((s) => (
        <Path
          key={s.d}
          d={s.d}
          stroke={colors[s.ink]}
          strokeWidth={s.width}
          fill="none"
        />
      ))}
    </Svg>
  );
}

/** Keep a section on one page when it fits; otherwise start on the next page. */
function Section({
  pkt,
  title,
  children,
  keepTogether = true,
}: {
  pkt: PacketRender;
  title: string;
  children: ReactNode;
  keepTogether?: boolean;
}) {
  const { theme, S } = pkt;
  const index = nextSectionIndex();
  return (
    <View style={S.section} wrap={!keepTogether} minPresenceAhead={48}>
      <View style={S.sectionHead}>
        {theme.numberedSections ? (
          <Text style={S.sectionIndex}>{index}</Text>
        ) : null}
        <Text style={S.sectionTitle}>{title}</Text>
      </View>
      <View style={S.sectionRule} />
      {children}
    </View>
  );
}

function RuleCard({
  pkt,
  label,
  value,
}: {
  pkt: PacketRender;
  label: string;
  value: string;
}) {
  const { S } = pkt;
  return (
    <View style={S.ruleCard}>
      <Text style={S.ruleLabel}>{label}</Text>
      <Text style={S.ruleValue}>{value}</Text>
    </View>
  );
}

function LocationSection({
  pkt,
  data,
}: {
  pkt: PacketRender;
  data: PacketData;
}) {
  const { S } = pkt;
  return (
    <View style={S.locationBlock} wrap={false}>
      <Text style={S.locationLabel}>Venue</Text>
      <Text style={S.locationName}>{data.location}</Text>
      {data.address ? (
        <Text style={S.locationAddress}>{data.address}</Text>
      ) : null}
    </View>
  );
}

function RegisteredTeams({
  pkt,
  teams,
}: {
  pkt: PacketRender;
  teams: PacketData["registeredTeams"];
}) {
  const { S } = pkt;
  const midpoint = Math.ceil(teams.length / 2);
  const columns = [teams.slice(0, midpoint), teams.slice(midpoint)];

  return (
    <View style={S.teamGrid}>
      {columns.map((col, colIndex) => (
        <View key={colIndex} style={S.teamCol}>
          {col.map((team, i) => {
            const n = colIndex === 0 ? i + 1 : midpoint + i + 1;
            return (
              <View key={team.name} style={S.teamRow}>
                <Text style={S.teamIndex}>
                  {String(n).padStart(2, "0")}
                </Text>
                <Text style={S.teamName}>{team.name}</Text>
              </View>
            );
          })}
        </View>
      ))}
    </View>
  );
}

function SeedingTableHeader({ pkt }: { pkt: PacketRender }) {
  const { S } = pkt;
  return (
    <View style={S.tableHeader}>
      <Text style={S.colSeed}>Seed</Text>
      <Text style={S.colTeam}>Team</Text>
    </View>
  );
}

function PoolSeedingsSection({
  pkt,
  data,
}: {
  pkt: PacketRender;
  data: PacketData;
}) {
  const { S } = pkt;
  if (data.poolSeedings.length === 0) return null;

  return (
    <Section pkt={pkt} title="Pool seedings" keepTogether={false}>
      {data.poolSeedings.map((pool) => (
        <View key={pool.poolName} style={{ marginBottom: 10 }} wrap={false}>
          <Text style={S.subsectionTitle}>{pool.poolName}</Text>
          <View style={S.table}>
            <SeedingTableHeader pkt={pkt} />
            {pool.teams.map((team, i) => (
              <View
                key={`${pool.poolName}-${team.seed}`}
                style={[S.tableRow, i % 2 === 1 ? S.tableRowAlt : {}]}
              >
                <Text style={S.colSeed}>{team.seed}</Text>
                <Text style={S.colTeam}>{team.teamName}</Text>
              </View>
            ))}
          </View>
        </View>
      ))}
    </Section>
  );
}

type TimeSlotGroup = {
  timeLabel: string | null;
  rows: PacketPoolScheduleRow[];
  showTimePerRow: boolean;
};

function groupPoolScheduleByTime(
  rows: PacketPoolScheduleRow[],
  timeZone: string
): TimeSlotGroup[] {
  const slotMap = new Map<string, PacketPoolScheduleRow[]>();
  for (const row of rows) {
    const key = formatPacketTime(row.scheduledTime, timeZone);
    const bucket = slotMap.get(key) ?? [];
    bucket.push(row);
    slotMap.set(key, bucket);
  }

  return Array.from(slotMap.entries()).map(([timeLabel, slotRows]) => {
    const times = new Set(
      slotRows.map((r) => formatPacketTime(r.scheduledTime, timeZone))
    );
    return {
      timeLabel: times.size === 1 ? timeLabel : null,
      rows: slotRows,
      showTimePerRow: times.size !== 1,
    };
  });
}

type IndexedPoolScheduleGroup = TimeSlotGroup & {
  indexedRows: { row: PacketPoolScheduleRow; index: number }[];
};

function attachGlobalRowIndices(
  groups: TimeSlotGroup[]
): IndexedPoolScheduleGroup[] {
  return groups.reduce<IndexedPoolScheduleGroup[]>((acc, group) => {
    const offset =
      acc.length === 0 ? 0 : acc[acc.length - 1].indexedRows.at(-1)!.index + 1;
    acc.push({
      ...group,
      indexedRows: group.rows.map((row, i) => ({ row, index: offset + i })),
    });
    return acc;
  }, []);
}

function PoolScheduleTable({
  pkt,
  rows,
  timeZone,
}: {
  pkt: PacketRender;
  rows: PacketPoolScheduleRow[];
  timeZone: string;
}) {
  const { S } = pkt;
  const groups = attachGlobalRowIndices(
    groupPoolScheduleByTime(rows, timeZone)
  );

  return (
    <View style={S.table} wrap={false}>
      <View style={S.tableHeader}>
        <Text style={S.colTime}>Time</Text>
        <Text style={S.colCourt}>Court</Text>
        <Text style={S.colRound}>Round</Text>
        <Text style={S.colMatch}>Matchup</Text>
      </View>
      {groups.map((group, gi) => (
        <View key={gi}>
          {group.timeLabel ? (
            <View style={S.tableSubheader}>
              <Text style={S.colTime}>{group.timeLabel}</Text>
              <Text style={S.colCourt}>Court</Text>
              <Text style={S.colRound}>Round</Text>
              <Text style={S.colMatch}>Matchup</Text>
            </View>
          ) : null}
          {group.indexedRows.map(({ row, index }) => (
            <View
              key={`${row.poolName}-${row.matchupLabel}-${row.scheduledTime.toISOString()}`}
              style={[S.tableRow, index % 2 === 1 ? S.tableRowAlt : {}]}
            >
              <Text style={S.colTime}>
                {group.showTimePerRow
                  ? formatPacketTime(row.scheduledTime, timeZone)
                  : ""}
              </Text>
              <Text style={S.colCourt}>
                {row.courtName
                  ? formatCourtLabel({
                      name: row.courtName,
                      location: row.courtLocation,
                    })
                  : "—"}
              </Text>
              <Text style={S.colRound}>
                {row.roundNumber > 0 ? `Round ${row.roundNumber}` : "—"}
              </Text>
              <Text style={S.colMatch}>{row.matchupLabel}</Text>
            </View>
          ))}
        </View>
      ))}
    </View>
  );
}

function BracketScheduleTable({
  pkt,
  rows,
  timeZone,
}: {
  pkt: PacketRender;
  rows: PacketBracketScheduleRow[];
  timeZone: string;
}) {
  const { S } = pkt;
  return (
    <View style={S.table} wrap={false}>
      <View style={S.tableHeader}>
        <Text style={S.colTime}>Time</Text>
        <Text style={S.colCourt}>Court</Text>
        <Text style={S.colRound}>Round</Text>
        <Text style={S.colMatch}>Matchup</Text>
      </View>
      {rows.map((row, i) => (
        <View
          key={`${row.teamAName}-${row.teamBName}-${row.scheduledTime.toISOString()}`}
          style={[S.tableRow, i % 2 === 1 ? S.tableRowAlt : {}]}
        >
          <Text style={S.colTime}>
            {formatPacketTime(row.scheduledTime, timeZone)}
          </Text>
          <Text style={S.colCourt}>
            {row.courtName
              ? formatCourtLabel({
                  name: row.courtName,
                  location: row.courtLocation,
                })
              : "—"}
          </Text>
          <Text style={S.colRound}>{row.roundLabel}</Text>
          <Text style={S.colMatch}>
            {row.teamAName} vs {row.teamBName}
          </Text>
        </View>
      ))}
    </View>
  );
}

function ScheduleSection({
  pkt,
  data,
}: {
  pkt: PacketRender;
  data: PacketData;
}) {
  const { S } = pkt;
  const hasPool = data.poolSchedule.length > 0;
  const hasBracket = data.bracketSchedule.length > 0;

  if (!hasPool && !hasBracket) {
    return (
      <Section pkt={pkt} title="Match schedule">
        <Text style={S.emptyState}>
          Schedule will be published on brac-t.com — check the live event page
          for updates.
        </Text>
      </Section>
    );
  }

  const poolNames = [...new Set(data.poolSchedule.map((r) => r.poolName))];

  return (
    <Section pkt={pkt} title="Match schedule" keepTogether={false}>
      {hasPool ? (
        <View style={{ marginBottom: hasBracket ? 12 : 0 }}>
          <Text style={S.subsectionTitle}>Pool play</Text>
          {poolNames.map((poolName) => {
            const rows = data.poolSchedule.filter((r) => r.poolName === poolName);
            return (
              <View key={poolName} style={{ marginBottom: 8 }} wrap={false}>
                <Text style={S.poolLabel}>{poolName}</Text>
                <PoolScheduleTable
                  pkt={pkt}
                  rows={rows}
                  timeZone={data.timeZone}
                />
              </View>
            );
          })}
        </View>
      ) : null}
      {hasBracket ? (
        <View wrap={false}>
          <Text style={S.subsectionTitle}>Bracket play</Text>
          <BracketScheduleTable
            pkt={pkt}
            rows={data.bracketSchedule}
            timeZone={data.timeZone}
          />
        </View>
      ) : null}
    </Section>
  );
}

function CourtsSection({
  pkt,
  data,
}: {
  pkt: PacketRender;
  data: PacketData;
}) {
  const { S } = pkt;
  const hasDetails = data.courts.some(
    (c) => Boolean(c.location) || Boolean(c.directions)
  );
  if (data.courts.length === 0 || !hasDetails) return null;

  const groups = groupCourtsByLocation(data.courts);
  const showGroupHeadings = groups.some((g) => g.location !== null);

  return (
    <Section pkt={pkt} title="Courts & directions">
      <View style={{ gap: 6 }}>
        {groups.map((group) => (
          <View key={group.location ?? "__other"} style={{ gap: 3 }}>
            {showGroupHeadings ? (
              <Text style={S.poolLabel}>
                {group.location ?? "Other courts"}
              </Text>
            ) : null}
            {group.courts.map((court) => (
              <View
                key={court.name}
                style={{
                  paddingVertical: 5,
                  paddingHorizontal: 8,
                  backgroundColor: S.locationBlock.backgroundColor,
                  borderRadius: 4,
                  borderWidth: 1,
                  borderColor: S.locationBlock.borderColor,
                }}
              >
                <Text
                  style={{
                    fontSize: 9,
                    fontWeight: 800,
                    color: S.locationName.color,
                  }}
                >
                  {court.name}
                </Text>
                {court.directions ? (
                  <Text
                    style={{
                      fontSize: 8,
                      fontWeight: 600,
                      color: S.locationAddress.color,
                      marginTop: 1,
                      lineHeight: 1.3,
                    }}
                  >
                    {court.directions}
                  </Text>
                ) : null}
              </View>
            ))}
          </View>
        ))}
      </View>
    </Section>
  );
}

function PacketHeader({
  pkt,
  data,
}: {
  pkt: PacketRender;
  data: PacketData;
}) {
  const { theme, S } = pkt;
  const onDark = theme.headerMode === "band";

  return (
    <View style={S.header}>
      <View style={S.headerEyebrowRow}>
        <View style={{ flexDirection: "row", alignItems: "center", gap: 7 }}>
          {theme.showCourtMarkInHeader ? (
            <CourtMark pkt={pkt} size={14} onDark={onDark} />
          ) : null}
          <Text style={S.headerEyebrow}>Tournament packet</Text>
        </View>
        <Text style={S.headerDate}>{data.dateDisplay}</Text>
      </View>
      <Text style={S.headerTitle}>{data.name}</Text>
      {data.hostSchoolName ? (
        <Text style={S.headerSchool}>{data.hostSchoolName}</Text>
      ) : (
        <View style={{ marginBottom: theme.headerMode === "minimal" ? 6 : 10 }} />
      )}
      {theme.showNetRule ? <View style={S.headerNetRule} /> : null}
      {theme.headerMode === "minimal" ? (
        <View style={S.headerAccentRule} />
      ) : null}
    </View>
  );
}

export function TournamentPacketDocument({ data }: { data: PacketData }) {
  ensurePacketFonts();
  resetSectionCounter();
  const theme = resolvePacketTheme(data.templateId, data.accentColor);
  const S = buildPacketStyles(theme);
  const pkt: PacketRender = { theme, S };
  const scoringLine = `Sets start ${data.poolRules.setStartingScore}–${data.poolRules.setStartingScore}, play to ${data.poolRules.setTargetScore}${
    data.poolRules.matchFormat === "two_with_tiebreak"
      ? ` (tiebreak to ${data.poolRules.tiebreakTargetScore})`
      : ""
  }`;

  return (
    <Document title={`${data.name} — Tournament Packet`} author="brackt">
      <Page size="LETTER" style={S.page} wrap>
          <View
            fixed
            render={({ pageNumber }) =>
              pageNumber > 1 ? (
                <View style={{ height: theme.continuationTop, width: "100%" }} />
              ) : null
            }
          />

          <PacketHeader pkt={pkt} data={data} />

          <View style={S.metaBand} wrap={false}>
            <View style={S.metaCol}>
              <Text style={S.metaLabel}>Organizer</Text>
              <Text style={S.metaValue}>{data.organizerName}</Text>
            </View>
            <View style={S.metaCol}>
              <Text style={S.metaLabel}>Live event</Text>
              <Text style={S.metaValue}>{data.liveUrl}</Text>
            </View>
          </View>

          <View style={S.body}>
            <LocationSection pkt={pkt} data={data} />
            <CourtsSection pkt={pkt} data={data} />

            {data.description ? (
              <Section pkt={pkt} title="Event overview">
                <Text style={S.notes}>{data.description}</Text>
              </Section>
            ) : null}

            {data.registeredTeams.length > 0 ? (
              <Section
                pkt={pkt}
                title={`Registered teams (${data.registeredTeams.length})`}
              >
                <RegisteredTeams pkt={pkt} teams={data.registeredTeams} />
              </Section>
            ) : null}

            {data.packetNotes ? (
              <Section pkt={pkt} title="Logistics & day-of" keepTogether={false}>
                <Text style={S.notes}>{data.packetNotes}</Text>
              </Section>
            ) : null}

            {data.paymentInstructions ? (
              <Section pkt={pkt} title="Entry fees & payment">
                <Text style={S.notes}>{data.paymentInstructions}</Text>
              </Section>
            ) : null}

            <Section pkt={pkt} title="Pool play rules">
              <View style={S.ruleGrid}>
                <RuleCard
                  pkt={pkt}
                  label="Format"
                  value={data.playFormatLabel}
                />
                <RuleCard
                  pkt={pkt}
                  label="Match format"
                  value={data.poolRules.matchFormatLabel}
                />
                <RuleCard pkt={pkt} label="Scoring" value={scoringLine} />
                <RuleCard
                  pkt={pkt}
                  label="Warmup"
                  value={data.poolRules.warmupFormatLabel}
                />
              </View>
              {data.poolRules.tiebreakCriteria.length > 0 ? (
                <Text style={[S.paragraph, { marginTop: 7, fontSize: 8.5 }]}>
                  Standings tiebreaks:{" "}
                  {data.poolRules.tiebreakCriteria.join(" → ")}
                </Text>
              ) : null}
            </Section>

            {data.bracketRules ? (
              <Section pkt={pkt} title="Bracket play rules">
                <Text style={S.paragraph}>{data.bracketRules.summary}</Text>
                <View style={[S.ruleGrid, { marginTop: 6 }]}>
                  <RuleCard
                    pkt={pkt}
                    label="Match format"
                    value={`${data.poolRules.matchFormatLabel} (same as pool)`}
                  />
                  <RuleCard
                    pkt={pkt}
                    label="Warmup"
                    value={data.poolRules.warmupFormatLabel}
                  />
                </View>
              </Section>
            ) : null}

            <PoolSeedingsSection pkt={pkt} data={data} />
            <ScheduleSection pkt={pkt} data={data} />
          </View>

          <View style={S.footer} fixed>
            <View style={S.footerBrandRow}>
              <CourtMark pkt={pkt} size={12} />
              <View>
                <Text style={S.footerBrand}>brackt</Text>
                <Text style={S.footerMeta}>
                  Generated{" "}
                  {formatPacketGeneratedAt(data.generatedAt, data.timeZone)}
                </Text>
              </View>
            </View>
            <Text
              style={S.pageNum}
              render={({ pageNumber, totalPages }) =>
                `${pageNumber} / ${totalPages}`
              }
            />
          </View>
        </Page>

        <BracketStructurePages
          brackets={data.bracketStructures}
          accent={theme.accent}
          tournamentName={data.name}
          templateId={theme.id}
        />
      </Document>
  );
}
