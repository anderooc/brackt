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

import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { sortTeamRosterMembers } from "./sort-roster";

describe("sortTeamRosterMembers", () => {
  it("puts captain first, then jersey numbers, then unnumbered by name", () => {
    const sorted = sortTeamRosterMembers([
      { role: "player", jerseyNumber: null, fullName: "Zoe" },
      { role: "player", jerseyNumber: 12, fullName: "Alex" },
      { role: "captain", jerseyNumber: 99, fullName: "Pat" },
      { role: "player", jerseyNumber: 3, fullName: "Sam" },
      { role: "player", jerseyNumber: null, fullName: "Amy" },
      { role: "player", jerseyNumber: 12, fullName: "Blake" },
    ]);

    assert.deepEqual(
      sorted.map((m) => m.fullName),
      ["Pat", "Sam", "Alex", "Blake", "Amy", "Zoe"]
    );
  });
});
