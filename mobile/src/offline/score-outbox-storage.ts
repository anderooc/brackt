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

import AsyncStorage from "@react-native-async-storage/async-storage";
import {
  SCORE_OUTBOX_STORAGE_KEY,
  type ScoreOutboxOp,
  type ScoreOutboxStorage,
} from "@/lib/offline/score-outbox";

export function createMobileScoreOutboxStorage(): ScoreOutboxStorage {
  return {
    async load() {
      try {
        const raw = await AsyncStorage.getItem(SCORE_OUTBOX_STORAGE_KEY);
        if (!raw) return [];
        const parsed = JSON.parse(raw) as ScoreOutboxOp[];
        return Array.isArray(parsed) ? parsed : [];
      } catch {
        return [];
      }
    },
    async save(ops) {
      try {
        await AsyncStorage.setItem(
          SCORE_OUTBOX_STORAGE_KEY,
          JSON.stringify(ops)
        );
      } catch {
        // Ignore persistence failures; in-memory queue still works for the session.
      }
    },
  };
}
