/*
 * brackt - Collegiate club volleyball tournament hub
 * Copyright (C) 2026 Andrew Chang
 */

import { describe, it } from "node:test";
import assert from "node:assert/strict";
import {
  COURT_DIRECTIONS_MAX_LENGTH,
  COURT_LOCATION_MAX_LENGTH,
  COURT_NAME_MAX_LENGTH,
  distinctCourtLocations,
  formatCourtLabel,
  groupCourtsByLocation,
  validateCourtInput,
} from "./court-display";

describe("court-display", () => {
  it("formats inline court labels with and without location", () => {
    assert.equal(formatCourtLabel({ name: "Court 1" }), "Court 1");
    assert.equal(formatCourtLabel({ name: "Court 1", location: null }), "Court 1");
    assert.equal(formatCourtLabel({ name: "Court 1", location: "   " }), "Court 1");
    assert.equal(
      formatCourtLabel({ name: "Court 1", location: "Main Gym" }),
      "Court 1 · Main Gym"
    );
  });

  it("validates court input and normalizes optional fields", () => {
    assert.deepEqual(validateCourtInput({ name: "   " }), {
      ok: false,
      error: "Court name is required.",
    });
    assert.deepEqual(
      validateCourtInput({
        name: " Court 1 ",
        location: " Main Gym ",
        directions: "  Enter West doors  ",
      }),
      {
        ok: true,
        name: "Court 1",
        location: "Main Gym",
        directions: "Enter West doors",
      }
    );
    assert.deepEqual(
      validateCourtInput({
        name: "Court 1",
        location: "   ",
        directions: "",
      }),
      {
        ok: true,
        name: "Court 1",
        location: null,
        directions: null,
      }
    );
    assert.equal(
      validateCourtInput({
        name: "x".repeat(COURT_NAME_MAX_LENGTH + 1),
      }).ok,
      false
    );
    assert.equal(
      validateCourtInput({
        name: "Court 1",
        location: "x".repeat(COURT_LOCATION_MAX_LENGTH + 1),
      }).ok,
      false
    );
    assert.equal(
      validateCourtInput({
        name: "Court 1",
        directions: "x".repeat(COURT_DIRECTIONS_MAX_LENGTH + 1),
      }).ok,
      false
    );
  });

  it("groups courts by location case-insensitively and sorts naturally", () => {
    const groups = groupCourtsByLocation([
      { name: "Court 10", location: "Main Gym" },
      { name: "Court 2", location: "main gym" },
      { name: "Court 1", location: null },
      { name: "Court B", location: "Aux Gym" },
      { name: "Court A", location: "Aux Gym" },
    ]);

    assert.deepEqual(groups, [
      {
        location: "Aux Gym",
        courts: [
          { name: "Court A", location: "Aux Gym" },
          { name: "Court B", location: "Aux Gym" },
        ],
      },
      {
        location: "Main Gym",
        courts: [
          { name: "Court 2", location: "main gym" },
          { name: "Court 10", location: "Main Gym" },
        ],
      },
      {
        location: null,
        courts: [{ name: "Court 1", location: null }],
      },
    ]);
  });

  it("extracts distinct sorted court locations", () => {
    assert.deepEqual(
      distinctCourtLocations([
        { name: "Court 1", location: "Main Gym" },
        { name: "Court 2", location: "main gym" },
        { name: "Court 3", location: "Aux Gym" },
        { name: "Court 4", location: null },
      ]),
      ["Aux Gym", "Main Gym"]
    );
  });
});
