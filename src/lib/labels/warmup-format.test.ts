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
  formatWarmupClock,
  parseWarmupDurationInput,
  sanitizeWarmupDurationDraft,
  warmupMinutesForFormat,
  warmupSecondsForFormat,
} from "./warmup-format";

describe("warmup duration parsing", () => {
  it("parses whole minutes and m:ss", () => {
    assert.equal(parseWarmupDurationInput("3"), 180);
    assert.equal(parseWarmupDurationInput("3:"), 180);
    assert.equal(parseWarmupDurationInput("3:30"), 210);
    assert.equal(parseWarmupDurationInput(":45"), 45);
    assert.equal(parseWarmupDurationInput("0:05"), 5);
  });

  it("rejects invalid drafts", () => {
    assert.equal(parseWarmupDurationInput(""), null);
    assert.equal(parseWarmupDurationInput("3:60"), null);
    assert.equal(parseWarmupDurationInput("3:301"), null);
    assert.equal(parseWarmupDurationInput("abc"), null);
  });

  it("formats and sanitizes drafts", () => {
    assert.equal(formatWarmupClock(210), "3:30");
    assert.equal(sanitizeWarmupDurationDraft("3:301a"), "3:30");
    assert.equal(sanitizeWarmupDurationDraft("12:4"), "12:4");
  });

  it("ceils partial minutes for schedule reservation", () => {
    assert.equal(
      warmupSecondsForFormat("custom", {
        hittingSeconds: 90,
        servingSeconds: 30,
      }),
      240
    );
    assert.equal(
      warmupMinutesForFormat("custom", {
        hittingSeconds: 90,
        servingSeconds: 30,
      }),
      4
    );
  });
});
