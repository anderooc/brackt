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

import { Page, Text, View, Svg, Line, StyleSheet } from "@react-pdf/renderer";
import type { PacketBracketStructure } from "@/lib/tournaments/packet-bracket-tree";
import {
  COURT,
  FONT,
  INK,
  MUTED,
  NET,
  PAPER,
  RULE,
  WASH,
  WHITE,
  ensurePacketFonts,
} from "@/lib/tournaments/packet-pdf-theme";
import {
  parsePacketTemplateId,
  type PacketTemplateId,
} from "@/lib/tournaments/packet-pdf-templates";

const PAGE_PADDING = 40;
const FOOTER_HEIGHT = 52;
const ROUND_LABEL_HEIGHT = 18;

/** Usable space on a letter page for the diagram. */
const MAX_DIAGRAM_HEIGHT = 640;
const MAX_DIAGRAM_WIDTH = 532;

const STROKE = 1.25;
const CONNECTOR = 16;
const TEAM_LINE = 20;

type BracketMetrics = {
  matchBlock: number;
  slotWidth: number;
  connector: number;
  matchWidth: number;
  bracketHeight: number;
  teamLine: number;
};

function computeBracketMetrics(
  firstRoundCount: number,
  roundCount: number
): BracketMetrics {
  const teamLine = TEAM_LINE;
  let slotWidth = 96;
  let connector = CONNECTOR;

  let matchBlock = Math.floor(
    (MAX_DIAGRAM_HEIGHT - ROUND_LABEL_HEIGHT) / Math.max(firstRoundCount, 1)
  );
  matchBlock = Math.min(48, Math.max(26, matchBlock));

  let bracketHeight = firstRoundCount * matchBlock;
  let matchWidth = slotWidth + connector * 2;
  let totalWidth = roundCount * matchWidth;

  if (totalWidth > MAX_DIAGRAM_WIDTH) {
    const scale = MAX_DIAGRAM_WIDTH / totalWidth;
    slotWidth = Math.max(72, Math.floor(slotWidth * scale));
    connector = Math.max(10, Math.floor(connector * scale));
    matchWidth = slotWidth + connector * 2;
    totalWidth = roundCount * matchWidth;
  }

  if (bracketHeight > MAX_DIAGRAM_HEIGHT - ROUND_LABEL_HEIGHT) {
    matchBlock = Math.floor(
      (MAX_DIAGRAM_HEIGHT - ROUND_LABEL_HEIGHT) / Math.max(firstRoundCount, 1)
    );
    matchBlock = Math.max(22, matchBlock);
    bracketHeight = firstRoundCount * matchBlock;
  }

  return {
    matchBlock,
    slotWidth,
    connector,
    matchWidth,
    bracketHeight,
    teamLine: Math.max(16, Math.min(teamLine, matchBlock * 0.35)),
  };
}

const S = StyleSheet.create({
  page: {
    paddingTop: 0,
    paddingBottom: FOOTER_HEIGHT,
    paddingHorizontal: 0,
    fontFamily: FONT,
    fontWeight: 600,
    color: INK,
    backgroundColor: PAPER,
  },
  pageHeader: {
    paddingTop: 28,
    paddingBottom: 0,
    paddingHorizontal: PAGE_PADDING,
    backgroundColor: COURT,
    marginBottom: 18,
  },
  tournamentName: {
    fontSize: 8,
    fontWeight: 800,
    color: WHITE,
    letterSpacing: 1.1,
    textTransform: "uppercase",
    opacity: 0.9,
    marginBottom: 8,
  },
  bracketTitle: {
    fontSize: 22,
    fontWeight: 800,
    color: WHITE,
    letterSpacing: -0.4,
    marginBottom: 14,
  },
  headerNetRule: {
    height: 3,
    backgroundColor: NET,
    marginHorizontal: -PAGE_PADDING,
  },
  diagramArea: {
    paddingHorizontal: PAGE_PADDING,
    flex: 1,
  },
  diagramWrap: {
    flex: 1,
    justifyContent: "center",
    padding: 12,
    backgroundColor: WASH,
    borderRadius: 6,
    borderWidth: 1,
    borderColor: RULE,
  },
  diagramRow: {
    flexDirection: "row",
    alignItems: "flex-start",
  },
  roundColumn: {
    flexDirection: "column",
  },
  roundLabel: {
    fontSize: 7,
    fontWeight: 800,
    color: COURT,
    textTransform: "uppercase",
    letterSpacing: 0.7,
    textAlign: "center",
    height: ROUND_LABEL_HEIGHT,
    marginBottom: 4,
  },
  matchCell: {
    position: "relative",
  },
  teamSlot: {
    position: "absolute",
    left: 0,
    paddingLeft: 2,
    justifyContent: "flex-end",
  },
  teamName: {
    fontSize: 7.5,
    fontWeight: 600,
    color: INK,
  },
  teamNameMuted: {
    fontSize: 7.5,
    fontWeight: 600,
    color: MUTED,
  },
  footer: {
    position: "absolute",
    bottom: 22,
    left: PAGE_PADDING,
    right: PAGE_PADDING,
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "center",
    fontSize: 7.5,
    fontWeight: 600,
    color: MUTED,
    borderTopWidth: 1,
    borderTopColor: RULE,
    paddingTop: 8,
  },
  footerBrand: {
    fontWeight: 800,
    fontSize: 8,
    color: COURT,
    letterSpacing: -0.2,
  },
});

function BracketMatchCell({
  match,
  blockHeight,
  metrics,
  showAdvance,
  isLastRound,
  strokeColor,
}: {
  match: PacketBracketStructure["rounds"][number]["matches"][number];
  blockHeight: number;
  metrics: BracketMetrics;
  showAdvance: boolean;
  isLastRound: boolean;
  strokeColor: string;
}) {
  const { slotWidth, connector, matchWidth, teamLine } = metrics;
  const teamABottom = blockHeight * 0.25;
  const teamBBottom = blockHeight * 0.75;
  const midY = blockHeight * 0.5;
  const advanceWidth = isLastRound ? connector : connector * 2;

  if (match.isBye) {
    return (
      <View
        style={[S.matchCell, { height: blockHeight, width: matchWidth }]}
      >
        <Svg
          width={matchWidth}
          height={blockHeight}
          style={{ position: "absolute", top: 0, left: 0 }}
        >
          <Line
            x1={0}
            y1={midY}
            x2={slotWidth}
            y2={midY}
            stroke={strokeColor}
            strokeWidth={STROKE}
          />
          {showAdvance ? (
            <Line
              x1={slotWidth}
              y1={midY}
              x2={slotWidth + advanceWidth}
              y2={midY}
              stroke={strokeColor}
              strokeWidth={STROKE}
            />
          ) : null}
        </Svg>
        <View
          style={[
            S.teamSlot,
            {
              top: midY - teamLine,
              height: teamLine,
              width: slotWidth,
            },
          ]}
        >
          <Text style={S.teamName}>{match.teamAName}</Text>
        </View>
        <View
          style={[
            S.teamSlot,
            {
              top: midY,
              height: teamLine,
              width: slotWidth,
            },
          ]}
        >
          <Text style={S.teamNameMuted}>BYE</Text>
        </View>
      </View>
    );
  }

  return (
    <View style={[S.matchCell, { height: blockHeight, width: matchWidth }]}>
      <Svg
        width={matchWidth}
        height={blockHeight}
        style={{ position: "absolute", top: 0, left: 0 }}
      >
        <Line
          x1={0}
          y1={teamABottom}
          x2={slotWidth}
          y2={teamABottom}
          stroke={strokeColor}
          strokeWidth={STROKE}
        />
        <Line
          x1={0}
          y1={teamBBottom}
          x2={slotWidth}
          y2={teamBBottom}
          stroke={strokeColor}
          strokeWidth={STROKE}
        />
        <Line
          x1={slotWidth}
          y1={teamABottom}
          x2={slotWidth}
          y2={teamBBottom}
          stroke={strokeColor}
          strokeWidth={STROKE}
        />
        {showAdvance ? (
          <Line
            x1={slotWidth}
            y1={midY}
            x2={slotWidth + advanceWidth}
            y2={midY}
            stroke={strokeColor}
            strokeWidth={STROKE}
          />
        ) : null}
      </Svg>
      <View
        style={[
          S.teamSlot,
          {
            top: teamABottom - teamLine,
            height: teamLine,
            width: slotWidth,
          },
        ]}
      >
        <Text style={S.teamName}>{match.teamAName}</Text>
      </View>
      <View
        style={[
          S.teamSlot,
          {
            top: teamBBottom - teamLine,
            height: teamLine,
            width: slotWidth,
          },
        ]}
      >
        <Text style={S.teamName}>{match.teamBName}</Text>
      </View>
    </View>
  );
}

function BracketDiagram({
  bracket,
  strokeColor,
}: {
  bracket: PacketBracketStructure;
  strokeColor: string;
}) {
  const firstRoundCount = bracket.rounds[0]?.matches.length ?? 1;
  const roundCount = bracket.rounds.length;
  const metrics = computeBracketMetrics(firstRoundCount, roundCount);
  const { matchBlock, matchWidth, bracketHeight } = metrics;

  return (
    <View style={S.diagramWrap}>
      <View style={S.diagramRow}>
        {bracket.rounds.map((round, roundIndex) => {
          const blockHeight = matchBlock * 2 ** roundIndex;
          const isLastRound = roundIndex === bracket.rounds.length - 1;

          return (
            <View
              key={round.roundNumber}
              style={[
                S.roundColumn,
                { width: matchWidth, height: bracketHeight + ROUND_LABEL_HEIGHT },
              ]}
            >
              <Text style={S.roundLabel}>{round.label}</Text>
              {round.matches.map((match) => (
                <BracketMatchCell
                  key={`${round.roundNumber}-${match.position}`}
                  match={match}
                  blockHeight={blockHeight}
                  metrics={metrics}
                  showAdvance={!isLastRound}
                  isLastRound={isLastRound}
                  strokeColor={strokeColor}
                />
              ))}
            </View>
          );
        })}
      </View>
    </View>
  );
}

export function BracketStructurePages({
  brackets,
  accent,
  tournamentName,
  templateId,
}: {
  brackets: PacketBracketStructure[];
  accent: string;
  tournamentName: string;
  templateId?: PacketTemplateId;
}) {
  if (brackets.length === 0) return null;
  ensurePacketFonts();
  const template = parsePacketTemplateId(templateId);
  const stroke = accent || COURT;
  const bandHeader = template !== "clean_sheet";
  const headerBg = template === "match_day" ? stroke : COURT;
  const headerFg = bandHeader ? WHITE : INK;

  return (
    <>
      {brackets.map((bracket) => (
        <Page key={bracket.name} size="LETTER" style={S.page} wrap={false}>
          <View
            style={[
              S.pageHeader,
              bandHeader
                ? { backgroundColor: headerBg }
                : {
                    backgroundColor: PAPER,
                    borderBottomWidth: 1,
                    borderBottomColor: RULE,
                    marginBottom: 14,
                  },
            ]}
          >
            <Text style={[S.tournamentName, { color: headerFg }]}>
              {tournamentName}
            </Text>
            <Text style={[S.bracketTitle, { color: headerFg }]}>
              {bracket.name}
            </Text>
            {template === "center_court" ? (
              <View style={S.headerNetRule} />
            ) : template === "clean_sheet" ? (
              <View
                style={{
                  height: 2,
                  width: 48,
                  backgroundColor: stroke,
                  marginTop: 4,
                  borderRadius: 1,
                }}
              />
            ) : null}
          </View>
          <View style={S.diagramArea}>
            <BracketDiagram bracket={bracket} strokeColor={stroke} />
          </View>
          <View style={S.footer} fixed>
            <Text
              style={[
                S.footerBrand,
                { color: bandHeader ? headerBg : INK },
              ]}
            >
              brackt
            </Text>
            <Text>
              Bracket structure · Seeding at packet generation
            </Text>
          </View>
        </Page>
      ))}
    </>
  );
}
