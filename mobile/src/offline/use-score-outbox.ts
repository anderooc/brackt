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

import { pendingScoreOutboxCount, type ScoreOutboxOp } from "@/lib/offline/score-outbox";
import { useCallback, useEffect, useState } from "react";
import { AppState } from "react-native";
import { getMobileScoreOutbox } from "~/offline/score-outbox-controller";

export function useScoreOutbox() {
  const [ops, setOps] = useState<ScoreOutboxOp[]>([]);
  const [hydrated, setHydrated] = useState(false);

  useEffect(() => {
    const outbox = getMobileScoreOutbox();
    let cancelled = false;
    void outbox.hydrate().then(() => {
      if (!cancelled) {
        setHydrated(true);
        void outbox.flush();
      }
    });
    const unsubscribe = outbox.subscribe(setOps);
    const sub = AppState.addEventListener("change", (state) => {
      if (state === "active") void outbox.flush();
    });
    const timer = setInterval(() => {
      void outbox.flush();
    }, 15_000);
    return () => {
      cancelled = true;
      unsubscribe();
      sub.remove();
      clearInterval(timer);
    };
  }, []);

  const enqueue = useCallback(
    (
      input: Parameters<ReturnType<typeof getMobileScoreOutbox>["enqueue"]>[0]
    ) => getMobileScoreOutbox().enqueue(input),
    []
  );

  const flush = useCallback(() => getMobileScoreOutbox().flush(), []);

  return {
    ops,
    hydrated,
    pendingCount: pendingScoreOutboxCount(ops),
    enqueue,
    flush,
  };
}
