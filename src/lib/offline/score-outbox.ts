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

/**
 * Shared durable score outbox for web + mobile.
 *
 * UI enqueues ops; adapters persist and flush when online via existing match APIs.
 * Consecutive set_score ops for the same match+set coalesce to the latest totals.
 */

export const SCORE_OUTBOX_STORAGE_KEY = "brackt_score_outbox_v1";

export type ScoreOutboxOpType =
  | "set_score"
  | "warmup"
  | "start"
  | "pause"
  | "finalize"
  | "reopen";

export type ScoreOutboxOpStatus =
  | "pending"
  | "syncing"
  | "failed"
  | "conflict";

export interface ScoreOutboxSetScorePayload {
  setNumber: number;
  teamAScore: number;
  teamBScore: number;
}

export interface ScoreOutboxLifecyclePayload {
  winnerSlug?: string | null;
  winnerId?: string | null;
}

export type ScoreOutboxPayload =
  | ScoreOutboxSetScorePayload
  | ScoreOutboxLifecyclePayload
  | Record<string, never>;

export interface ScoreOutboxOp {
  id: string;
  tournamentSlug: string;
  matchSlug: string;
  /** Web server-action path still keys some flows by match UUID. */
  matchId?: string;
  type: ScoreOutboxOpType;
  payload: ScoreOutboxPayload;
  createdAtIso: string;
  status: ScoreOutboxOpStatus;
  lastError?: string;
  attempts: number;
}

export interface ScoreOutboxStorage {
  load(): Promise<ScoreOutboxOp[]>;
  save(ops: ScoreOutboxOp[]): Promise<void>;
}

export type ScoreOutboxApplyResult =
  | { ok: true }
  | { ok: false; error: string; conflict?: boolean; retryable?: boolean };

export interface ScoreOutboxTransport {
  isOnline(): boolean | Promise<boolean>;
  apply(op: ScoreOutboxOp): Promise<ScoreOutboxApplyResult>;
}

export function createOpId(): string {
  if (typeof crypto !== "undefined" && "randomUUID" in crypto) {
    return crypto.randomUUID();
  }
  return `op_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 10)}`;
}

function isSetScorePayload(
  payload: ScoreOutboxPayload
): payload is ScoreOutboxSetScorePayload {
  return (
    typeof (payload as ScoreOutboxSetScorePayload).setNumber === "number" &&
    typeof (payload as ScoreOutboxSetScorePayload).teamAScore === "number" &&
    typeof (payload as ScoreOutboxSetScorePayload).teamBScore === "number"
  );
}

/**
 * Merge a new op into the queue. Pending/failed set_score for the same
 * match+set is replaced by the latest totals so rapid taps stay one write.
 */
export function enqueueScoreOutboxOp(
  ops: ScoreOutboxOp[],
  next: Omit<ScoreOutboxOp, "status" | "attempts" | "lastError"> & {
    status?: ScoreOutboxOpStatus;
    attempts?: number;
    lastError?: string;
  }
): ScoreOutboxOp[] {
  const op: ScoreOutboxOp = {
    ...next,
    status: next.status ?? "pending",
    attempts: next.attempts ?? 0,
    lastError: next.lastError,
  };

  if (op.type === "set_score" && isSetScorePayload(op.payload)) {
    const setNumber = op.payload.setNumber;
    const withoutCoalesced = ops.filter((existing) => {
      if (existing.status === "syncing") return true;
      if (existing.type !== "set_score") return true;
      if (existing.tournamentSlug !== op.tournamentSlug) return true;
      if (existing.matchSlug !== op.matchSlug) return true;
      if (!isSetScorePayload(existing.payload)) return true;
      return existing.payload.setNumber !== setNumber;
    });
    return [...withoutCoalesced, op];
  }

  return [...ops, op];
}

export function pendingScoreOutboxCount(ops: ScoreOutboxOp[]): number {
  return ops.filter(
    (op) => op.status === "pending" || op.status === "failed" || op.status === "syncing"
  ).length;
}

export function scoreOutboxOpsForMatch(
  ops: ScoreOutboxOp[],
  tournamentSlug: string,
  matchSlug: string
): ScoreOutboxOp[] {
  return ops.filter(
    (op) =>
      op.tournamentSlug === tournamentSlug && op.matchSlug === matchSlug
  );
}

/**
 * Apply pending local set scores onto a console-like score list for optimistic UI.
 */
export function applyPendingSetScores<
  T extends { setNumber: number; teamAScore: number; teamBScore: number }
>(
  sets: T[],
  ops: ScoreOutboxOp[],
  tournamentSlug: string,
  matchSlug: string
): T[] {
  const relevant = scoreOutboxOpsForMatch(ops, tournamentSlug, matchSlug).filter(
    (op) =>
      op.type === "set_score" &&
      (op.status === "pending" ||
        op.status === "failed" ||
        op.status === "syncing") &&
      isSetScorePayload(op.payload)
  );

  if (relevant.length === 0) return sets;

  const bySet = new Map<number, ScoreOutboxSetScorePayload>();
  for (const op of relevant) {
    if (isSetScorePayload(op.payload)) {
      bySet.set(op.payload.setNumber, op.payload);
    }
  }

  const next = sets.map((row) => {
    const pending = bySet.get(row.setNumber);
    if (!pending) return row;
    bySet.delete(row.setNumber);
    return {
      ...row,
      teamAScore: pending.teamAScore,
      teamBScore: pending.teamBScore,
    };
  });

  for (const pending of bySet.values()) {
    next.push({
      ...(sets[0] ?? ({ setNumber: pending.setNumber } as T)),
      setNumber: pending.setNumber,
      teamAScore: pending.teamAScore,
      teamBScore: pending.teamBScore,
    });
  }

  return next.sort((a, b) => a.setNumber - b.setNumber);
}

export class ScoreOutboxController {
  private ops: ScoreOutboxOp[] = [];
  private flushPromise: Promise<void> | null = null;
  private listeners = new Set<(ops: ScoreOutboxOp[]) => void>();

  constructor(
    private readonly storage: ScoreOutboxStorage,
    private readonly transport: ScoreOutboxTransport
  ) {}

  subscribe(listener: (ops: ScoreOutboxOp[]) => void): () => void {
    this.listeners.add(listener);
    listener(this.ops);
    return () => {
      this.listeners.delete(listener);
    };
  }

  getOps(): ScoreOutboxOp[] {
    return this.ops;
  }

  private emit() {
    for (const listener of this.listeners) listener(this.ops);
  }

  private async persist() {
    await this.storage.save(this.ops);
    this.emit();
  }

  async hydrate(): Promise<ScoreOutboxOp[]> {
    this.ops = await this.storage.load();
    this.emit();
    return this.ops;
  }

  async enqueue(
    input: Omit<ScoreOutboxOp, "id" | "createdAtIso" | "status" | "attempts"> & {
      id?: string;
      createdAtIso?: string;
    }
  ): Promise<ScoreOutboxOp> {
    const op: ScoreOutboxOp = {
      id: input.id ?? createOpId(),
      tournamentSlug: input.tournamentSlug,
      matchSlug: input.matchSlug,
      matchId: input.matchId,
      type: input.type,
      payload: input.payload,
      createdAtIso: input.createdAtIso ?? new Date().toISOString(),
      status: "pending",
      attempts: 0,
    };
    this.ops = enqueueScoreOutboxOp(this.ops, op);
    await this.persist();
    void this.flush();
    return op;
  }

  async flush(): Promise<void> {
    if (this.flushPromise) return this.flushPromise;

    this.flushPromise = (async () => {
      const online = await this.transport.isOnline();
      if (!online) return;

      // Snapshot ids so coalescing mid-flush cannot skip work forever.
      for (;;) {
        const next = this.ops.find(
          (op) => op.status === "pending" || op.status === "failed"
        );
        if (!next) break;

        const stillOnline = await this.transport.isOnline();
        if (!stillOnline) break;

        this.ops = this.ops.map((op) =>
          op.id === next.id
            ? { ...op, status: "syncing" as const, attempts: op.attempts + 1 }
            : op
        );
        await this.persist();

        const result = await this.transport.apply(next);
        if (result.ok) {
          this.ops = this.ops.filter((op) => op.id !== next.id);
          await this.persist();
          continue;
        }

        const status: ScoreOutboxOpStatus = result.conflict
          ? "conflict"
          : result.retryable === false
            ? "failed"
            : "pending";

        this.ops = this.ops.map((op) =>
          op.id === next.id
            ? {
                ...op,
                status,
                lastError: result.error,
              }
            : op
        );
        await this.persist();

        // Stop after any failed apply so later ops do not run out of order.
        // Pending/retryable ops stay queued for the next flush.
        break;
      }
    })().finally(() => {
      this.flushPromise = null;
    });

    return this.flushPromise;
  }

  async dismiss(opId: string): Promise<void> {
    this.ops = this.ops.filter((op) => op.id !== opId);
    await this.persist();
  }

  async clearConflicts(): Promise<void> {
    this.ops = this.ops.filter((op) => op.status !== "conflict");
    await this.persist();
  }
}
