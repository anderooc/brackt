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

"use client";

import {
  ScoreOutboxController,
  type ScoreOutboxApplyResult,
  type ScoreOutboxOp,
  type ScoreOutboxTransport,
} from "@/lib/offline/score-outbox";
import { createWebScoreOutboxStorage } from "@/lib/offline/score-outbox-storage-web";
import { isDeviceOnline } from "@/lib/offline/offline-storage";
import {
  finalizeMatch,
  pauseMatch,
  reopenMatch,
  saveSetScore,
  startMatch,
  startWarmup,
} from "./actions";

function mapActionResult(
  result: { error?: string | null } | undefined | void
): ScoreOutboxApplyResult {
  if (result && "error" in result && result.error) {
    return { ok: false, error: result.error, retryable: false };
  }
  return { ok: true };
}

function createWebTransport(): ScoreOutboxTransport {
  return {
    isOnline: () => isDeviceOnline(),
    async apply(op: ScoreOutboxOp): Promise<ScoreOutboxApplyResult> {
      try {
        if (op.type === "set_score") {
          if (!op.matchId) {
            return {
              ok: false,
              error: "Missing match id for offline score sync.",
              retryable: false,
            };
          }
          const payload = op.payload as {
            setNumber: number;
            teamAScore: number;
            teamBScore: number;
          };
          const fd = new FormData();
          fd.set("matchId", op.matchId);
          fd.set("setNumber", String(payload.setNumber));
          fd.set("teamAScore", String(payload.teamAScore));
          fd.set("teamBScore", String(payload.teamBScore));
          return mapActionResult(await saveSetScore(fd));
        }

        if (!op.matchId) {
          return {
            ok: false,
            error: "Missing match id for offline lifecycle sync.",
            retryable: false,
          };
        }

        if (op.type === "warmup") {
          return mapActionResult(await startWarmup(op.matchId));
        }
        if (op.type === "start") {
          return mapActionResult(await startMatch(op.matchId));
        }
        if (op.type === "pause") {
          return mapActionResult(await pauseMatch(op.matchId));
        }
        if (op.type === "reopen") {
          return mapActionResult(await reopenMatch(op.matchId));
        }
        if (op.type === "finalize") {
          const payload = op.payload as { winnerId?: string | null };
          return mapActionResult(
            await finalizeMatch(op.matchId, payload.winnerId ?? null)
          );
        }

        return {
          ok: false,
          error: `Unsupported outbox op: ${op.type}`,
          retryable: false,
        };
      } catch (cause) {
        const message =
          cause instanceof Error ? cause.message : "Could not sync score update.";
        const offline =
          !isDeviceOnline() ||
          /network|fetch|offline|failed to fetch/i.test(message);
        return { ok: false, error: message, retryable: offline };
      }
    },
  };
}

let singleton: ScoreOutboxController | null = null;

export function getWebScoreOutbox(): ScoreOutboxController {
  if (!singleton) {
    singleton = new ScoreOutboxController(
      createWebScoreOutboxStorage(),
      createWebTransport()
    );
  }
  return singleton;
}
