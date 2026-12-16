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

import path from "node:path";
import { Font } from "@react-pdf/renderer";

/** Center Court brand — structural ink for every packet. */
export const COURT = "#315CA8";
export const NET = "#C92F45";
export const INK = "#152238";
export const MUTED = "#5B6B86";
export const RULE = "#D5DEEE";
export const WASH = "#EEF2F9";
export const WASH_DEEP = "#E2E9F5";
export const WHITE = "#FFFFFF";
export const PAPER = "#FAFBFE";

export const FONT = "Archivo";
export const FONT_SEMI = "Archivo";
export const FONT_BOLD = "Archivo";

let fontsRegistered = false;

/** Idempotent — safe to call from every packet render entry. */
export function ensurePacketFonts() {
  if (fontsRegistered) return;
  fontsRegistered = true;
  const dir = path.join(process.cwd(), "src/assets/fonts");
  Font.register({
    family: "Archivo",
    fonts: [
      {
        src: path.join(dir, "archivo-latin-600-normal.woff"),
        fontWeight: 600,
      },
      {
        src: path.join(dir, "archivo-latin-800-normal.woff"),
        fontWeight: 800,
      },
    ],
  });
}

/** Court + net symbol paths (matches `BracktSymbol`). */
export const COURT_SYMBOL = {
  viewBox: "4.8 15.8 118.4 96.4",
  strokes: [
    { d: "M8.96 30.72H119.04V97.28H8.96V30.72Z", width: 8.17, ink: "court" as const },
    { d: "M38.4 30.72V97.28M89.6 30.72V97.28", width: 4.085, ink: "court" as const },
    { d: "M64 19.2V108.8", width: 8.17, ink: "net" as const },
    { d: "M55.04 19.2H72.96M55.04 108.8H72.96", width: 6.81, ink: "net" as const },
  ],
};
