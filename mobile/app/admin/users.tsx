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

import type { AdminUsersListContract } from "@/lib/api/contracts/admin";
import type { UserRole } from "@/types";
import { Redirect, useNavigation } from "expo-router";
import { useCallback, useLayoutEffect, useState } from "react";
import {
  fetchAdminUsers,
  fetchViewer,
  updateAdminUserRole,
} from "~/api/endpoints";
import { useSession } from "~/auth/session";
import { FormField, FormTextInput } from "~/components/create-form";
import { useThemeColors } from "~/theme/colors";
import { ErrorScreen, LoadingScreen } from "~/tournament/screen-state";
import { messageFor } from "~/tournament/use-public-loader";
import {
  AppText,
  Banner,
  Button,
  Card,
  EmptyState,
  ScreenScroll,
  Section,
  chooseAction,
  haptics,
  space,
} from "~/ui";

const ROLES: UserRole[] = ["player", "captain", "organizer", "admin"];

export default function AdminUsersScreen() {
  const colors = useThemeColors();
  const navigation = useNavigation();
  const { session, isLoading: sessionLoading } = useSession();
  const [data, setData] = useState<AdminUsersListContract | null>(null);
  const [query, setQuery] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);
  const [busyId, setBusyId] = useState<string | null>(null);
  const [isAdmin, setIsAdmin] = useState(false);

  const load = useCallback(
    async (q?: string) => {
      try {
        setError(null);
        const viewer = await fetchViewer();
        if (viewer.role !== "admin") {
          setIsAdmin(false);
          setData(null);
          return;
        }
        setIsAdmin(true);
        setData(await fetchAdminUsers({ page: 1, q: q?.trim() || undefined }));
      } catch (cause) {
        setError(messageFor(cause, "Could not load users."));
      } finally {
        setLoading(false);
      }
    },
    []
  );

  useLayoutEffect(() => {
    navigation.setOptions({ title: "Users" });
  }, [navigation]);

  useLayoutEffect(() => {
    if (!session) return;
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
        title="Users unavailable"
        message={error ?? "Could not load users."}
        onRetry={() => {
          setLoading(true);
          void load(query);
        }}
      />
    );
  }

  async function setRole(userId: string, role: UserRole) {
    setBusyId(userId);
    setError(null);
    try {
      await updateAdminUserRole(userId, role);
      haptics.success();
      await load(query);
    } catch (cause) {
      setError(messageFor(cause, "Could not update the user role."));
      haptics.error();
    } finally {
      setBusyId(null);
    }
  }

  return (
    <ScreenScroll>
      {error ? (
        <Banner tone="error" message={error} onDismiss={() => setError(null)} />
      ) : null}

      <Section title="Search">
        <FormField label="Email or name" colors={colors}>
          <FormTextInput
            colors={colors}
            value={query}
            onChangeText={setQuery}
            autoCapitalize="none"
            placeholder="Search users"
            returnKeyType="search"
            onSubmitEditing={() => {
              setLoading(true);
              void load(query);
            }}
          />
        </FormField>
        <Button
          label="Search"
          variant="outline"
          onPress={() => {
            setLoading(true);
            void load(query);
          }}
        />
      </Section>

      <Section title="Accounts">
        {data.users.length === 0 ? (
          <EmptyState
            compact
            icon="people-outline"
            title="No users found"
            message="Try a different search."
          />
        ) : (
          data.users.map((user) => (
            <Card key={user.id} style={{ gap: space.sm, marginTop: space.sm }}>
              <AppText variant="callout" weight="600">
                {user.fullName}
              </AppText>
              <AppText variant="footnote" tone="muted">
                {user.email} · {user.role}
                {user.disabledAt ? " · disabled" : ""}
              </AppText>
              <Button
                label="Change role"
                variant="outline"
                loading={busyId === user.id}
                disabled={busyId === user.id}
                onPress={() =>
                  void chooseAction({
                    title: `Role for ${user.fullName}`,
                    message: "Pick a platform role.",
                    choices: ROLES.map((role) => ({
                      label: role,
                      onPress: () => void setRole(user.id, role),
                    })),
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
