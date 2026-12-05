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
import {
  MOBILE_PASSWORD_RESET_REDIRECT,
  isAllowedPasswordResetRedirect,
  webPasswordResetRedirectTo,
} from "./password-reset-redirect";

describe("isAllowedPasswordResetRedirect", () => {
  const previous = process.env.NEXT_PUBLIC_APP_URL;

  before(() => {
    process.env.NEXT_PUBLIC_APP_URL = "https://brackt.example";
  });

  after(() => {
    if (previous === undefined) delete process.env.NEXT_PUBLIC_APP_URL;
    else process.env.NEXT_PUBLIC_APP_URL = previous;
  });

  it("allows the native deep link", () => {
    assert.equal(
      isAllowedPasswordResetRedirect(MOBILE_PASSWORD_RESET_REDIRECT),
      true
    );
  });

  it("allows the canonical web callback", () => {
    assert.equal(
      isAllowedPasswordResetRedirect(webPasswordResetRedirectTo()),
      true
    );
  });

  it("rejects attacker-controlled origins", () => {
    assert.equal(
      isAllowedPasswordResetRedirect("https://evil.example/phish"),
      false
    );
    assert.equal(
      isAllowedPasswordResetRedirect(
        "https://evil.example/auth/callback?next=/reset-password"
      ),
      false
    );
    assert.equal(
      isAllowedPasswordResetRedirect("brackt://not-reset"),
      false
    );
  });

  it("rejects wrong web paths or next targets", () => {
    assert.equal(
      isAllowedPasswordResetRedirect(
        "https://brackt.example/auth/callback?next=/dashboard"
      ),
      false
    );
    assert.equal(
      isAllowedPasswordResetRedirect("https://brackt.example/reset-password"),
      false
    );
  });
});
