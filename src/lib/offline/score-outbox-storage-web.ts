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
  SCORE_OUTBOX_STORAGE_KEY,
  type ScoreOutboxOp,
  type ScoreOutboxStorage,
} from "@/lib/offline/score-outbox";

function getStorage(): Storage | null {
  if (typeof window === "undefined") return null;
  try {
    return window.localStorage;
  } catch {
    return null;
  }
}

export function createWebScoreOutboxStorage(): ScoreOutboxStorage {
  return {
    async load() {
      const storage = getStorage();
      if (!storage) return [];
      try {
        const raw = storage.getItem(SCORE_OUTBOX_STORAGE_KEY);
        if (!raw) return [];
        const parsed = JSON.parse(raw) as ScoreOutboxOp[];
        return Array.isArray(parsed) ? parsed : [];
      } catch {
        return [];
      }
    },
    async save(ops) {
      const storage = getStorage();
      if (!storage) return;
      try {
        storage.setItem(SCORE_OUTBOX_STORAGE_KEY, JSON.stringify(ops));
      } catch {
        // Quota or private mode — drop silently; in-memory controller still works.
      }
    },
  };
}
