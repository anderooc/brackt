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
import { formatInProgressBlockedError } from "./tournament-in-progress-readiness";

describe("formatInProgressBlockedError", () => {
  it("returns null when nothing is blocking", () => {
    assert.equal(
      formatInProgressBlockedError({
        unconfirmedRosterCount: 0,
        unsettledPaymentCount: null,
        incompleteWaiverCount: null,
      }),
      null
    );
    assert.equal(
      formatInProgressBlockedError({
        unconfirmedRosterCount: 0,
        unsettledPaymentCount: 0,
        incompleteWaiverCount: 0,
      }),
      null
    );
  });

  it("mentions roster confirmation alone", () => {
    assert.equal(
      formatInProgressBlockedError({
        unconfirmedRosterCount: 2,
        unsettledPaymentCount: null,
        incompleteWaiverCount: null,
      }),
      "Before moving to In progress, confirm rosters for 2 teams."
    );
  });

  it("joins payment and waiver blockers", () => {
    assert.equal(
      formatInProgressBlockedError({
        unconfirmedRosterCount: 0,
        unsettledPaymentCount: 1,
        incompleteWaiverCount: 3,
      }),
      "Before moving to In progress, settle payment (confirm or waive) for 1 team and finish waivers (or host-check off players) for 3 teams."
    );
  });

  it("lists all three blockers", () => {
    const message = formatInProgressBlockedError({
      unconfirmedRosterCount: 1,
      unsettledPaymentCount: 2,
      incompleteWaiverCount: 1,
    });
    assert.ok(message?.includes("confirm rosters for 1 team"));
    assert.ok(message?.includes("settle payment"));
    assert.ok(message?.includes("finish waivers"));
    assert.ok(message?.endsWith("."));
  });
});
