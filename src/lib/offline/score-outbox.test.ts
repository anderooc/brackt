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

import { describe, it } from "node:test";
import assert from "node:assert/strict";
import {
  ScoreOutboxController,
  applyPendingSetScores,
  enqueueScoreOutboxOp,
  type ScoreOutboxOp,
  type ScoreOutboxStorage,
  type ScoreOutboxTransport,
} from "./score-outbox";

function op(
  partial: Partial<ScoreOutboxOp> &
    Pick<ScoreOutboxOp, "id" | "type" | "payload">
): ScoreOutboxOp {
  return {
    tournamentSlug: "spring-invite",
    matchSlug: "m1",
    createdAtIso: new Date().toISOString(),
    status: "pending",
    attempts: 0,
    ...partial,
  };
}

describe("enqueueScoreOutboxOp", () => {
  it("coalesces pending set_score for the same match and set", () => {
    const first = op({
      id: "1",
      type: "set_score",
      payload: { setNumber: 1, teamAScore: 10, teamBScore: 8 },
    });
    const second = op({
      id: "2",
      type: "set_score",
      payload: { setNumber: 1, teamAScore: 11, teamBScore: 8 },
    });
    const queued = enqueueScoreOutboxOp(
      enqueueScoreOutboxOp([], first),
      second
    );
    assert.equal(queued.length, 1);
    assert.equal(queued[0].id, "2");
    assert.deepEqual(queued[0].payload, {
      setNumber: 1,
      teamAScore: 11,
      teamBScore: 8,
    });
  });

  it("keeps syncing set_score and appends a newer pending op", () => {
    const syncing = op({
      id: "1",
      type: "set_score",
      status: "syncing",
      payload: { setNumber: 1, teamAScore: 10, teamBScore: 8 },
    });
    const next = op({
      id: "2",
      type: "set_score",
      payload: { setNumber: 1, teamAScore: 12, teamBScore: 8 },
    });
    const queued = enqueueScoreOutboxOp([syncing], next);
    assert.equal(queued.length, 2);
  });
});

describe("applyPendingSetScores", () => {
  it("overlays pending scores onto existing sets", () => {
    const sets = [
      { setNumber: 1, teamAScore: 5, teamBScore: 3 },
      { setNumber: 2, teamAScore: 0, teamBScore: 0 },
    ];
    const ops = [
      op({
        id: "1",
        type: "set_score",
        payload: { setNumber: 1, teamAScore: 15, teamBScore: 13 },
      }),
    ];
    const next = applyPendingSetScores(sets, ops, "spring-invite", "m1");
    assert.equal(next[0].teamAScore, 15);
    assert.equal(next[1].teamAScore, 0);
  });
});

describe("ScoreOutboxController", () => {
  it("persists and flushes ops when online", async () => {
    let saved: ScoreOutboxOp[] = [];
    const storage: ScoreOutboxStorage = {
      async load() {
        return saved;
      },
      async save(ops) {
        saved = ops;
      },
    };
    const applied: string[] = [];
    const transport: ScoreOutboxTransport = {
      isOnline: () => true,
      async apply(op) {
        applied.push(op.id);
        return { ok: true };
      },
    };

    const controller = new ScoreOutboxController(storage, transport);
    await controller.hydrate();
    await controller.enqueue({
      tournamentSlug: "spring-invite",
      matchSlug: "m1",
      type: "set_score",
      payload: { setNumber: 1, teamAScore: 1, teamBScore: 0 },
    });
    await controller.flush();

    assert.equal(applied.length, 1);
    assert.equal(saved.length, 0);
  });

  it("keeps ops when offline", async () => {
    let saved: ScoreOutboxOp[] = [];
    const storage: ScoreOutboxStorage = {
      async load() {
        return saved;
      },
      async save(ops) {
        saved = ops;
      },
    };
    const transport: ScoreOutboxTransport = {
      isOnline: () => false,
      async apply() {
        return { ok: true };
      },
    };

    const controller = new ScoreOutboxController(storage, transport);
    await controller.enqueue({
      tournamentSlug: "spring-invite",
      matchSlug: "m1",
      type: "start",
      payload: {},
    });
    await controller.flush();
    assert.equal(saved.length, 1);
    assert.equal(saved[0].status, "pending");
  });
});
