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
  ScoreOutboxController,
  type ScoreOutboxApplyResult,
  type ScoreOutboxOp,
  type ScoreOutboxTransport,
} from "@/lib/offline/score-outbox";
import { ApiClientError } from "~/api/client";
import { API_BASE_URL } from "~/api/config";
import {
  runMatchConsoleAction,
  saveMatchSetScore,
} from "~/api/endpoints";
import { createMobileScoreOutboxStorage } from "~/offline/score-outbox-storage";

async function pingOnline(): Promise<boolean> {
  try {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), 4000);
    const response = await fetch(`${API_BASE_URL}/api/v1/schedule?limit=1`, {
      method: "GET",
      signal: controller.signal,
    });
    clearTimeout(timer);
    // 401 still means the network path is up.
    return response.status > 0;
  } catch {
    return false;
  }
}

function mapError(cause: unknown): ScoreOutboxApplyResult {
  if (cause instanceof ApiClientError) {
    if (cause.code === "network_error" || cause.status === 0) {
      return { ok: false, error: cause.message, retryable: true };
    }
    if (cause.status === 409) {
      return { ok: false, error: cause.message, conflict: true, retryable: false };
    }
    if (cause.status >= 500) {
      return { ok: false, error: cause.message, retryable: true };
    }
    return { ok: false, error: cause.message, retryable: false };
  }
  const message =
    cause instanceof Error ? cause.message : "Could not sync score update.";
  return { ok: false, error: message, retryable: true };
}

function createMobileTransport(): ScoreOutboxTransport {
  return {
    isOnline: () => pingOnline(),
    async apply(op: ScoreOutboxOp): Promise<ScoreOutboxApplyResult> {
      try {
        if (op.type === "set_score") {
          const payload = op.payload as {
            setNumber: number;
            teamAScore: number;
            teamBScore: number;
          };
          await saveMatchSetScore(
            op.tournamentSlug,
            op.matchSlug,
            payload.setNumber,
            payload.teamAScore,
            payload.teamBScore
          );
          return { ok: true };
        }

        const lifecycle = op.payload as {
          winnerSlug?: string | null;
        };
        await runMatchConsoleAction(
          op.tournamentSlug,
          op.matchSlug,
          op.type as "warmup" | "start" | "pause" | "finalize" | "reopen",
          op.type === "finalize"
            ? { winnerSlug: lifecycle.winnerSlug ?? null }
            : undefined
        );
        return { ok: true };
      } catch (cause) {
        return mapError(cause);
      }
    },
  };
}

let singleton: ScoreOutboxController | null = null;

export function getMobileScoreOutbox(): ScoreOutboxController {
  if (!singleton) {
    singleton = new ScoreOutboxController(
      createMobileScoreOutboxStorage(),
      createMobileTransport()
    );
  }
  return singleton;
}
