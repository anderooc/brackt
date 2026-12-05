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

import type { AdminFlagsListContract } from "@/lib/api/contracts/admin";
import { Redirect, useNavigation } from "expo-router";
import { useCallback, useLayoutEffect, useState } from "react";
import {
  deleteAdminFlag,
  fetchAdminFlags,
  fetchViewer,
  resolveAdminFlag,
} from "~/api/endpoints";
import { useSession } from "~/auth/session";
import { ErrorScreen, LoadingScreen } from "~/tournament/screen-state";
import { messageFor } from "~/tournament/use-public-loader";
import {
  Banner,
  Button,
  Card,
  EmptyState,
  ScreenScroll,
  Section,
  SwitchRow,
  AppText,
  chooseAction,
  haptics,
  space,
} from "~/ui";

export default function AdminFlagsScreen() {
  const navigation = useNavigation();
  const { session, isLoading: sessionLoading } = useSession();
  const [data, setData] = useState<AdminFlagsListContract | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [unresolvedOnly, setUnresolvedOnly] = useState(true);
  const [loading, setLoading] = useState(true);
  const [busyId, setBusyId] = useState<string | null>(null);
  const [isAdmin, setIsAdmin] = useState(false);

  const load = useCallback(async () => {
    try {
      setError(null);
      const viewer = await fetchViewer();
      if (viewer.role !== "admin") {
        setIsAdmin(false);
        setData(null);
        return;
      }
      setIsAdmin(true);
      setData(
        await fetchAdminFlags({ page: 1, unresolvedOnly })
      );
    } catch (cause) {
      setError(messageFor(cause, "Could not load content flags."));
    } finally {
      setLoading(false);
    }
  }, [unresolvedOnly]);

  useLayoutEffect(() => {
    navigation.setOptions({ title: "Content flags" });
  }, [navigation]);

  useLayoutEffect(() => {
    if (!session) return;
    setLoading(true);
    void load();
  }, [session, load]);

  if (sessionLoading || (session && loading && !data && !error && isAdmin)) {
    return <LoadingScreen />;
  }
  if (!session) return <Redirect href="/sign-in" />;
  if (!isAdmin && !loading) {
    return (
      <ErrorScreen
        title="Admins only"
        message="This area is limited to platform administrators."
      />
    );
  }
  if (!data) {
    return (
      <ErrorScreen
        title="Flags unavailable"
        message={error ?? "Could not load content flags."}
        onRetry={() => {
          setLoading(true);
          void load();
        }}
      />
    );
  }

  async function runFlagAction(
    flagId: string,
    action: "resolve" | "delete"
  ) {
    setBusyId(flagId);
    setError(null);
    try {
      if (action === "resolve") await resolveAdminFlag(flagId);
      else await deleteAdminFlag(flagId);
      haptics.success();
      await load();
    } catch (cause) {
      setError(messageFor(cause, "Could not update the flag."));
      haptics.error();
    } finally {
      setBusyId(null);
    }
  }

  return (
    <ScreenScroll
      refreshing={loading}
      onRefresh={() => {
        setLoading(true);
        void load();
      }}
    >
      {error ? (
        <Banner tone="error" message={error} onDismiss={() => setError(null)} />
      ) : null}

      <Section title="Queue">
        <SwitchRow
          label="Unresolved only"
          value={unresolvedOnly}
          onValueChange={setUnresolvedOnly}
        />
        {data.flags.length === 0 ? (
          <EmptyState
            compact
            icon="flag-outline"
            title="No flags"
            message="Nothing in the moderation queue right now."
          />
        ) : (
          data.flags.map((flag) => (
            <Card key={flag.id} style={{ gap: space.sm, marginTop: space.sm }}>
              <AppText variant="callout" weight="600">
                {flag.area}
              </AppText>
              <AppText variant="subhead">{flag.text}</AppText>
              <AppText variant="footnote" tone="muted">
                Blocked: {flag.blockedWord}
                {flag.userEmail ? ` · ${flag.userEmail}` : ""}
                {flag.resolvedAt ? " · resolved" : ""}
              </AppText>
              <Button
                label="Resolve"
                variant="outline"
                disabled={Boolean(flag.resolvedAt) || busyId === flag.id}
                loading={busyId === flag.id}
                onPress={() => void runFlagAction(flag.id, "resolve")}
              />
              <Button
                label="Delete"
                variant="ghost"
                disabled={busyId === flag.id}
                onPress={() =>
                  void chooseAction({
                    title: "Delete flag?",
                    message: "Remove this entry from the moderation log.",
                    choices: [
                      {
                        label: "Delete",
                        destructive: true,
                        onPress: () => void runFlagAction(flag.id, "delete"),
                      },
                    ],
                  })
                }
              />
            </Card>
          ))
        )}
      </Section>
    </ScreenScroll>
  );
}
