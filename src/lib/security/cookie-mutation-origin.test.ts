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

import { describe, it, before, after } from "node:test";
import assert from "node:assert/strict";
import { ApiError } from "@/lib/api/errors";
import { assertCookieMutationOrigin } from "./cookie-mutation-origin";

describe("assertCookieMutationOrigin", () => {
  const previous = process.env.NEXT_PUBLIC_APP_URL;

  before(() => {
    process.env.NEXT_PUBLIC_APP_URL = "https://brackt.example";
  });

  after(() => {
    if (previous === undefined) delete process.env.NEXT_PUBLIC_APP_URL;
    else process.env.NEXT_PUBLIC_APP_URL = previous;
  });

  it("skips bearer transport and safe methods", () => {
    assert.doesNotThrow(() =>
      assertCookieMutationOrigin(
        new Request("https://brackt.example/api/v1/me", { method: "POST" }),
        "bearer"
      )
    );
    assert.doesNotThrow(() =>
      assertCookieMutationOrigin(
        new Request("https://brackt.example/api/v1/me", { method: "GET" }),
        "cookie"
      )
    );
  });

  it("allows same-origin cookie mutations", () => {
    assert.doesNotThrow(() =>
      assertCookieMutationOrigin(
        new Request("https://brackt.example/api/v1/me", {
          method: "POST",
          headers: { Origin: "https://brackt.example" },
        }),
        "cookie"
      )
    );
  });

  it("rejects cross-origin cookie mutations", () => {
    assert.throws(
      () =>
        assertCookieMutationOrigin(
          new Request("https://brackt.example/api/v1/me", {
            method: "POST",
            headers: { Origin: "https://evil.example" },
          }),
          "cookie"
        ),
      (err: unknown) => err instanceof ApiError && err.code === "forbidden"
    );
  });
});
