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

import type { RosterBulkImportResultContract } from "@/lib/api/contracts/roster-bulk-import";
import { parseRosterInput } from "@/lib/roster/bulk-import-parser";
import * as DocumentPicker from "expo-document-picker";
import { File } from "expo-file-system";
import { useState } from "react";
import {
  bulkImportSchoolMembers,
  bulkImportTeamMembers,
} from "~/api/endpoints";
import { FormField, FormTextInput } from "~/components/create-form";
import { useThemeColors } from "~/theme/colors";
import { messageFor } from "~/tournament/use-public-loader";
import {
  AppText,
  Banner,
  Button,
  Card,
  Section,
  haptics,
  space,
} from "~/ui";

export function RosterBulkImport({
  kind,
  slug,
  onImported,
}: {
  kind: "school" | "team";
  slug: string;
  onImported?: () => void;
}) {
  const colors = useThemeColors();
  const [csvText, setCsvText] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [summary, setSummary] = useState<RosterBulkImportResultContract | null>(
    null
  );

  async function pickCsv() {
    setError(null);
    try {
      const result = await DocumentPicker.getDocumentAsync({
        type: ["text/csv", "text/plain", "public.comma-separated-values-text"],
        copyToCacheDirectory: true,
      });
      if (result.canceled || !result.assets?.[0]?.uri) return;
      const text = await new File(result.assets[0].uri).text();
      setCsvText(text);
    } catch (cause) {
      setError(messageFor(cause, "Could not read that file."));
    }
  }

  async function onImport() {
    setBusy(true);
    setError(null);
    setSummary(null);
    try {
      const parsed = parseRosterInput(csvText, { context: kind });
      const rows = parsed.rows
        .filter((row) => row.valid)
        .map((row) => ({
          email: row.email,
          fullName: row.fullName,
          jerseyNumber: row.jerseyNumber,
          volleyballPosition: row.volleyballPosition,
          role: row.role,
          title: row.title,
        }));
      if (rows.length === 0) {
        setError("No valid rows found. Check the CSV headers and emails.");
        return;
      }
      const result =
        kind === "school"
          ? await bulkImportSchoolMembers(slug, rows)
          : await bulkImportTeamMembers(slug, rows);
      setSummary(result);
      haptics.success();
      onImported?.();
    } catch (cause) {
      setError(messageFor(cause, "Could not import the roster."));
      haptics.error();
    } finally {
      setBusy(false);
    }
  }

  return (
    <Section title="Bulk import CSV">
      {error ? (
        <Banner tone="error" message={error} onDismiss={() => setError(null)} />
      ) : null}
      <Card style={{ gap: space.sm }}>
        <AppText variant="footnote" tone="muted">
          {kind === "school"
            ? "Columns: email, name, role, jersey, position, title"
            : "Columns: email, name, jersey, position, role"}
        </AppText>
        <Button
          label="Pick CSV file"
          variant="outline"
          icon="document-outline"
          onPress={() => void pickCsv()}
        />
        <FormField label="Or paste CSV" colors={colors}>
          <FormTextInput
            colors={colors}
            value={csvText}
            onChangeText={setCsvText}
            multiline
            numberOfLines={6}
            placeholder="email,name,jersey..."
            style={{ minHeight: 120, textAlignVertical: "top" }}
          />
        </FormField>
        <Button
          label="Import roster"
          loading={busy}
          disabled={!csvText.trim()}
          onPress={() => void onImport()}
        />
        {summary ? (
          <AppText variant="footnote" tone="muted">
            Added {summary.addedCount}, invited {summary.invitedCount}, skipped{" "}
            {summary.skippedCount}, failed {summary.failedCount}.
          </AppText>
        ) : null}
      </Card>
    </Section>
  );
}
