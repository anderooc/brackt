"use client";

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

import { useState, startTransition } from "react";
import { useRouter } from "next/navigation";
import { Download, ExternalLink, FileText, Palette } from "lucide-react";
import { Button, buttonVariants } from "@/components/ui/button";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { Input } from "@/components/ui/input";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import { PacketTemplatePicker } from "@/components/tournaments/packet-template-picker";
import {
  parsePacketTemplateId,
  type PacketTemplateId,
} from "@/lib/tournaments/packet-pdf-templates";
import {
  updateTournamentPacketNotes,
  updateTournamentPacketAccentColor,
  updateTournamentPacketTemplate,
} from "../actions";

const PACKET_NOTES_SECTIONS = [
  {
    title: "Agenda",
    items: [
      "Check-in opens — time & location",
      "Captains meeting",
      "Pool warmup start",
      "Lunch break",
      "Bracket play begins",
    ],
  },
  {
    title: "Parking",
    items: ["Cost, which garages/lots, map notes"],
  },
  {
    title: "Food",
    items: ["Nearby options and venue food rules"],
  },
  {
    title: "Check-in",
    items: ["ID requirements, wristbands, spectator policy"],
  },
  {
    title: "Payment",
    items: ["How to pay entry fees, deposit refund rules"],
  },
  {
    title: "Contact",
    items: ["Day-of contact name and phone"],
  },
  {
    title: "Other rules",
    items: ["Facility restrictions, trainer, bag policy"],
  },
] as const;

/** Hover panel columns — Check-in & Contact sit at the top of column 2. */
const PACKET_NOTES_COLUMNS = [
  [
    PACKET_NOTES_SECTIONS[0],
    PACKET_NOTES_SECTIONS[1],
    PACKET_NOTES_SECTIONS[2],
    PACKET_NOTES_SECTIONS[4],
    PACKET_NOTES_SECTIONS[6],
  ],
  [PACKET_NOTES_SECTIONS[3], PACKET_NOTES_SECTIONS[5]],
] as const;

const PACKET_NOTES_OUTLINE = PACKET_NOTES_SECTIONS.map(
  (section) =>
    `${section.title.toUpperCase()}\n${section.items
      .map((item) => `• ${item}`)
      .join("\n")}`
).join("\n\n");

const DEFAULT_COLOR = "#C93D2E";
const HEX_RE = /^#[0-9A-Fa-f]{6}$/;

export function TournamentPacketPanel({
  tournamentId,
  slug,
  initialPacketNotes,
  initialAccentColor,
  initialTemplate,
  canEdit,
  lockedReason,
}: {
  tournamentId: string;
  slug: string;
  initialPacketNotes: string | null;
  initialAccentColor: string | null;
  initialTemplate: string | null;
  canEdit: boolean;
  lockedReason?: string | null;
}) {
  const router = useRouter();
  const packetUrl = `/tournaments/${slug}/packet`;
  const previewUrl = `${packetUrl}?preview=1`;

  const [notes, setNotes] = useState(initialPacketNotes ?? "");
  const [draftNotes, setDraftNotes] = useState(initialPacketNotes ?? "");
  const [saving, setSaving] = useState(false);
  const [notesError, setNotesError] = useState<string | null>(null);

  const savedColor = initialAccentColor ?? DEFAULT_COLOR;
  const [accentColor, setAccentColor] = useState(savedColor);
  const [colorInput, setColorInput] = useState(savedColor);
  const [colorSaving, setColorSaving] = useState(false);
  const [colorError, setColorError] = useState<string | null>(null);
  const colorDirty = colorInput !== accentColor;

  const [template, setTemplate] = useState<PacketTemplateId>(
    parsePacketTemplateId(initialTemplate)
  );
  const [templateSaving, setTemplateSaving] = useState(false);
  const [templateError, setTemplateError] = useState<string | null>(null);

  const dirty = draftNotes !== notes;
  const previewAccent = HEX_RE.test(colorInput) ? colorInput : accentColor;

  async function handleSaveNotes() {
    if (!canEdit) return;
    setSaving(true);
    setNotesError(null);
    const result = await updateTournamentPacketNotes(tournamentId, draftNotes);
    if (result?.error) {
      setNotesError(result.error);
      setSaving(false);
      return;
    }
    if ("success" in result && result.success) {
      setNotes(result.packetNotes ?? "");
      setDraftNotes(result.packetNotes ?? "");
      setSaving(false);
      startTransition(() => router.refresh());
    } else {
      setSaving(false);
    }
  }

  async function handleSaveColor() {
    if (!canEdit) return;
    const trimmed = colorInput.trim();
    if (!HEX_RE.test(trimmed)) {
      setColorError("Enter a 6-digit hex color, e.g. #1A3F7D");
      return;
    }
    setColorSaving(true);
    setColorError(null);
    const result = await updateTournamentPacketAccentColor(tournamentId, trimmed);
    if (result?.error) {
      setColorError(result.error);
      setColorSaving(false);
      return;
    }
    if ("success" in result && result.success) {
      setAccentColor(result.packetAccentColor ?? DEFAULT_COLOR);
      setColorInput(result.packetAccentColor ?? DEFAULT_COLOR);
      setColorSaving(false);
      startTransition(() => router.refresh());
    } else {
      setColorSaving(false);
    }
  }

  async function handleSelectTemplate(next: PacketTemplateId) {
    if (!canEdit || next === template || templateSaving) return;
    const previous = template;
    setTemplate(next);
    setTemplateSaving(true);
    setTemplateError(null);
    const result = await updateTournamentPacketTemplate(tournamentId, next);
    if (result?.error) {
      setTemplate(previous);
      setTemplateError(result.error);
      setTemplateSaving(false);
      return;
    }
    if ("success" in result && result.success) {
      setTemplate(parsePacketTemplateId(result.packetTemplate));
      setTemplateSaving(false);
      startTransition(() => router.refresh());
    } else {
      setTemplate(previous);
      setTemplateSaving(false);
    }
  }

  return (
    <Card>
      <CardHeader>
        <CardTitle className="flex items-center gap-2 text-base">
          <FileText className="h-4 w-4" />
          Tournament packet
        </CardTitle>
        <CardDescription>
          Download a PDF for registered teams with auto-filled rules and
          schedule, plus your logistics notes. Pool and bracket settings are
          pulled from the app — you do not need to retype them.
        </CardDescription>
      </CardHeader>
      <CardContent className="space-y-4">
        {lockedReason ? (
          <p className="text-sm text-muted-foreground">{lockedReason}</p>
        ) : null}

        {canEdit ? (
          <>
            <div className="space-y-2">
              <div className="flex flex-wrap items-end justify-between gap-2">
                <div>
                  <Label htmlFor="packet-notes">Logistics & day-of notes</Label>
                  <div className="text-xs text-muted-foreground">
                    Printed in the team packet.{" "}
                    <span className="group relative inline-block">
                      <button
                        type="button"
                        className="rounded-sm font-medium text-foreground underline decoration-foreground/25 underline-offset-2 transition-colors hover:decoration-foreground/60 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring/50"
                      >
                        Suggested sections
                      </button>
                      <div
                        role="tooltip"
                        className="pointer-events-none absolute top-[calc(100%+6px)] left-0 z-50 w-[min(22rem,calc(100vw-2rem))] rounded-lg border border-border bg-popover p-3 text-left text-popover-foreground opacity-0 shadow-md ring-1 ring-foreground/10 transition-opacity duration-150 before:absolute before:-top-2 before:right-0 before:left-0 before:h-2 group-hover:pointer-events-auto group-hover:opacity-100 group-focus-within:pointer-events-auto group-focus-within:opacity-100 motion-reduce:transition-none"
                      >
                        <div className="grid grid-cols-2 gap-x-4 gap-y-3">
                          {PACKET_NOTES_COLUMNS.map((column, columnIndex) => (
                            <div
                              key={columnIndex}
                              className="flex flex-col gap-3"
                            >
                              {column.map((section) => (
                                <div
                                  key={section.title}
                                  className="space-y-1"
                                >
                                  <p className="text-xs font-semibold text-foreground">
                                    {section.title}
                                  </p>
                                  <ul className="space-y-0.5 text-xs leading-relaxed text-muted-foreground">
                                    {section.items.map((item) => (
                                      <li
                                        key={item}
                                        className="flex gap-1.5"
                                      >
                                        <span
                                          className="mt-1.5 size-1 shrink-0 rounded-full bg-muted-foreground/50"
                                          aria-hidden
                                        />
                                        <span>{item}</span>
                                      </li>
                                    ))}
                                  </ul>
                                </div>
                              ))}
                            </div>
                          ))}
                        </div>
                      </div>
                    </span>
                  </div>
                </div>
                <Button
                  type="button"
                  size="sm"
                  variant="outline"
                  disabled={saving}
                  onClick={() => {
                    setDraftNotes((current) => {
                      const trimmed = current.trim();
                      if (!trimmed) return PACKET_NOTES_OUTLINE;
                      return `${trimmed}\n\n${PACKET_NOTES_OUTLINE}`;
                    });
                  }}
                >
                  Insert outline
                </Button>
              </div>
              <Textarea
                id="packet-notes"
                value={draftNotes}
                onChange={(e) => setDraftNotes(e.target.value)}
                placeholder="Agenda, parking, food, check-in, payment, contacts…"
                rows={12}
                className="font-mono text-sm"
                disabled={saving}
              />
              {notesError ? (
                <p className="text-sm text-destructive">{notesError}</p>
              ) : null}
              <div className="flex flex-wrap gap-2">
                <Button
                  type="button"
                  size="sm"
                  onClick={() => void handleSaveNotes()}
                  disabled={saving || !dirty}
                >
                  {saving ? "Saving…" : "Save packet notes"}
                </Button>
              </div>
            </div>

            <div className="space-y-2 border-t pt-4">
              <PacketTemplatePicker
                value={template}
                accentColor={previewAccent}
                disabled={!canEdit}
                saving={templateSaving}
                onChange={(id) => void handleSelectTemplate(id)}
              />
              {templateError ? (
                <p className="text-sm text-destructive">{templateError}</p>
              ) : null}
            </div>

            <div className="space-y-2 border-t pt-4">
              <Label className="flex items-center gap-1.5">
                <Palette className="h-3.5 w-3.5 text-muted-foreground" />
                Accent color
              </Label>
              <p className="text-xs text-muted-foreground">
                Used for table headers and accents. Match Day also uses it for
                the header band.
              </p>
              <div className="flex items-center gap-2">
                <input
                  type="color"
                  value={HEX_RE.test(colorInput) ? colorInput : DEFAULT_COLOR}
                  onChange={(e) => setColorInput(e.target.value)}
                  className="h-9 w-12 cursor-pointer rounded border p-0.5"
                  disabled={colorSaving}
                  aria-label="Pick accent color"
                />
                <Input
                  value={colorInput}
                  onChange={(e) => setColorInput(e.target.value)}
                  className="w-28 font-mono text-sm uppercase"
                  maxLength={7}
                  disabled={colorSaving}
                  placeholder="#C93D2E"
                />
                <Button
                  type="button"
                  size="sm"
                  variant="outline"
                  onClick={() => void handleSaveColor()}
                  disabled={colorSaving || !colorDirty}
                >
                  {colorSaving ? "Saving…" : "Save color"}
                </Button>
              </div>
              {colorError ? (
                <p className="text-sm text-destructive">{colorError}</p>
              ) : null}
            </div>
          </>
        ) : initialPacketNotes ? (
          <div className="space-y-2">
            <Label htmlFor="packet-notes-readonly">
              Logistics & day-of notes
            </Label>
            <Textarea
              id="packet-notes-readonly"
              value={initialPacketNotes}
              readOnly
              rows={12}
              className="font-mono text-sm"
            />
            <div className="border-t pt-4">
              <PacketTemplatePicker
                value={template}
                accentColor={accentColor}
                disabled
                onChange={() => {}}
              />
            </div>
          </div>
        ) : (
          <p className="text-sm text-muted-foreground">
            Download the latest packet with competition rules, schedule, and
            host logistics for this event.
          </p>
        )}

        <div className="flex flex-wrap gap-2 border-t pt-4">
          <a
            href={previewUrl}
            target="_blank"
            rel="noopener noreferrer"
            className={buttonVariants({
              variant: "outline",
              size: "sm",
              className: "inline-flex items-center gap-2",
            })}
          >
            <ExternalLink className="h-4 w-4" />
            Preview PDF
          </a>
          <a
            href={packetUrl}
            download
            className={buttonVariants({
              size: "sm",
              className: "inline-flex items-center gap-2",
            })}
          >
            <Download className="h-4 w-4" />
            Download PDF
          </a>
        </div>
      </CardContent>
    </Card>
  );
}
