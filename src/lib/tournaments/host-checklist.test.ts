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
import { hostChecklistSteps } from "./permissions";
import {
  bracketSettingsChecklistComplete,
  poolSettingsChecklistComplete,
} from "./tournament-settings-checklist";

const base = {
  status: "registration_closed",
  description:
    "A long enough description with $50 first team and $40 additional teams. Starts at 9am.",
  address: "123 Main St",
  divisionCount: 2,
  courtCount: 4,
  registrationCount: 8,
  pendingCount: 0,
  matchFormat: "two_with_tiebreak",
  setStartingScore: 0,
  setTargetScore: 25,
  tiebreakTargetScore: 15,
  warmupFormat: "three_three_one",
  poolTiebreakCriteria: [
    "match_record",
    "set_record",
    "point_diff",
    "head_to_head",
  ],
  poolSettingsSavedAt: new Date("2026-01-01"),
  bracketCount: 2,
  goldTeamCount: 4,
  silverTeamCount: null,
  bracketSettingsSavedAt: new Date("2026-01-01"),
  hasPools: true,
  hasPoolsReleased: true,
  hasSeededBrackets: true,
  hasScheduledMatches: true,
};

describe("hostChecklistSteps", () => {
  it("includes pool and bracket settings steps for pool_to_bracket", () => {
    const steps = hostChecklistSteps({
      ...base,
      playFormat: "pool_to_bracket",
    });
    const ids = steps.map((s) => s.id);
    assert.ok(ids.includes("pool-settings"));
    assert.ok(ids.includes("bracket-settings"));
    assert.ok(ids.includes("release"));
    assert.equal(
      steps.find((s) => s.id === "bracket")?.label,
      "Seed brackets from pool play"
    );
  });

  it("orders schedule before release and bracket seed after run", () => {
    const steps = hostChecklistSteps({
      ...base,
      playFormat: "pool_to_bracket",
    });
    const ids = steps.map((s) => s.id);
    assert.ok(ids.indexOf("schedule") < ids.indexOf("release"));
    assert.ok(ids.indexOf("run") < ids.indexOf("bracket"));
    assert.ok(ids.indexOf("bracket-settings") < ids.indexOf("schedule"));
  });

  it("omits bracket checklist steps for single elimination", () => {
    const steps = hostChecklistSteps({
      ...base,
      playFormat: "single_elimination",
      hasPoolsReleased: false,
      bracketCount: 1,
      goldTeamCount: null,
      bracketSettingsSavedAt: null,
    });
    const ids = steps.map((s) => s.id);
    assert.ok(ids.includes("pool-settings"));
    assert.equal(ids.includes("bracket-settings"), false);
    assert.equal(ids.includes("bracket"), false);
    assert.equal(ids.includes("release"), false);
  });

  it("marks confirm step incomplete while registration is open", () => {
    const steps = hostChecklistSteps({
      ...base,
      status: "registration_open",
      playFormat: "pool_to_bracket",
    });
    assert.equal(steps.find((s) => s.id === "confirm")?.done, false);
  });

  it("omits day-of compliance steps until registration is confirmed", () => {
    const steps = hostChecklistSteps({
      ...base,
      status: "registration_open",
      playFormat: "pool_to_bracket",
      paymentEnabled: true,
      waiverEnabled: true,
      unconfirmedRosterCount: 2,
      unsettledPaymentCount: 1,
      incompleteWaiverCount: 3,
    });
    const ids = steps.map((s) => s.id);
    assert.equal(ids.includes("rosters"), false);
    assert.equal(ids.includes("payments"), false);
    assert.equal(ids.includes("waivers"), false);
    assert.ok(ids.includes("run"));
  });

  it("adds roster/payment/waiver day-of steps and blocks run hint", () => {
    const steps = hostChecklistSteps({
      ...base,
      playFormat: "pool_to_bracket",
      unconfirmedRosterCount: 2,
      paymentEnabled: true,
      unsettledPaymentCount: 1,
      waiverEnabled: true,
      incompleteWaiverCount: 3,
    });
    const ids = steps.map((s) => s.id);
    assert.ok(ids.includes("rosters"));
    assert.ok(ids.includes("payments"));
    assert.ok(ids.includes("waivers"));
    assert.ok(ids.indexOf("rosters") < ids.indexOf("run"));
    assert.ok(ids.indexOf("waivers") < ids.indexOf("run"));
    assert.equal(steps.find((s) => s.id === "rosters")?.done, false);
    assert.equal(steps.find((s) => s.id === "payments")?.done, false);
    assert.equal(steps.find((s) => s.id === "waivers")?.done, false);
    assert.match(
      steps.find((s) => s.id === "run")?.hint ?? "",
      /Confirm all rosters/
    );
  });

  it("omits payment and waiver steps when those features are off", () => {
    const steps = hostChecklistSteps({
      ...base,
      playFormat: "single_elimination",
      paymentEnabled: false,
      waiverEnabled: false,
      unconfirmedRosterCount: 0,
    });
    const ids = steps.map((s) => s.id);
    assert.ok(ids.includes("rosters"));
    assert.equal(ids.includes("payments"), false);
    assert.equal(ids.includes("waivers"), false);
    assert.equal(steps.find((s) => s.id === "rosters")?.done, true);
  });
});

describe("tournament settings checklist", () => {
  it("requires explicit save when pool settings use defaults", () => {
    assert.equal(
      poolSettingsChecklistComplete({
        matchFormat: "two_with_tiebreak",
        setStartingScore: 0,
        setTargetScore: 25,
        tiebreakTargetScore: 15,
        warmupFormat: "three_three_one",
        poolTiebreakCriteria: [
          "match_record",
          "set_record",
          "point_diff",
          "head_to_head",
        ],
        poolSettingsSavedAt: null,
        hasPoolMatches: false,
      }),
      false
    );
  });

  it("marks bracket tiers incomplete when gold count missing", () => {
    assert.equal(
      bracketSettingsChecklistComplete({
        playFormat: "pool_to_bracket",
        bracketCount: 2,
        goldTeamCount: null,
        silverTeamCount: null,
        bracketSettingsSavedAt: null,
      }),
      false
    );
  });
});
