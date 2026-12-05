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

import type { NotificationPreference } from "@/lib/notifications/preferences-shared";
import { NOTIFICATION_KINDS } from "@/lib/notifications/preferences-shared";
import type { UserNotificationKind } from "@/types";
import { Redirect, useNavigation } from "expo-router";
import { useCallback, useLayoutEffect, useState } from "react";
import { View } from "react-native";
import {
  fetchNotificationPreferences,
  updateNotificationPreferences,
} from "~/api/endpoints";
import { useSession } from "~/auth/session";
import { ErrorScreen, LoadingScreen } from "~/tournament/screen-state";
import { messageFor } from "~/tournament/use-public-loader";
import {
  AppText,
  Banner,
  Button,
  Card,
  ScreenScroll,
  Section,
  SwitchRow,
  haptics,
  space,
} from "~/ui";

function notificationKindLabel(kind: UserNotificationKind): string {
  switch (kind) {
    case "tournament_posted":
      return "Tournament posted";
    case "tournament_message":
      return "Host message";
    case "chat_announcement":
      return "Announcement";
    case "registration_update":
      return "Registration";
    case "school_join_request":
      return "School join request";
    case "school_join_update":
      return "School roster";
  }
}

export default function NotificationPreferencesScreen() {
  const navigation = useNavigation();
  const { session, isLoading } = useSession();
  const [prefs, setPrefs] = useState<Record<
    UserNotificationKind,
    NotificationPreference
  > | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [message, setMessage] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);
  const [loading, setLoading] = useState(true);

  const load = useCallback(async () => {
    try {
      setError(null);
      const result = await fetchNotificationPreferences();
      setPrefs(result.preferences);
    } catch (cause) {
      setError(messageFor(cause, "Could not load notification preferences."));
    } finally {
      setLoading(false);
    }
  }, []);

  useLayoutEffect(() => {
    navigation.setOptions({ title: "Notification preferences" });
  }, [navigation]);

  useLayoutEffect(() => {
    if (!session) return;
    void load();
  }, [session, load]);

  if (isLoading || (session && loading && !prefs && !error)) {
    return <LoadingScreen />;
  }
  if (!session) return <Redirect href="/sign-in" />;
  if (!prefs) {
    return (
      <ErrorScreen
        title="Preferences unavailable"
        message={error ?? "Could not load notification preferences."}
        onRetry={() => {
          setLoading(true);
          void load();
        }}
      />
    );
  }

  function updateKind(
    kind: UserNotificationKind,
    patch: Partial<NotificationPreference>
  ) {
    setPrefs((current) => {
      if (!current) return current;
      return {
        ...current,
        [kind]: { ...current[kind], ...patch },
      };
    });
  }

  async function onSave() {
    if (!prefs) return;
    setSaving(true);
    setMessage(null);
    setError(null);
    try {
      const result = await updateNotificationPreferences(prefs);
      setPrefs(result.preferences);
      setMessage("Preferences saved.");
      haptics.success();
    } catch (cause) {
      setError(messageFor(cause, "Could not save preferences."));
      haptics.error();
    } finally {
      setSaving(false);
    }
  }

  return (
    <ScreenScroll>
      {error ? (
        <Banner tone="error" message={error} onDismiss={() => setError(null)} />
      ) : null}
      {message ? (
        <Banner
          tone="success"
          message={message}
          onDismiss={() => setMessage(null)}
        />
      ) : null}

      <Section title="Delivery">
        <AppText variant="footnote" tone="muted" style={{ marginBottom: space.sm }}>
          In-app notifications always appear in your inbox. Choose push and email
          for each type.
        </AppText>
        <Card>
          <View style={{ gap: space.md }}>
            {NOTIFICATION_KINDS.map((kind) => (
              <View key={kind} style={{ gap: space.sm }}>
                <AppText variant="callout" weight="600">
                  {notificationKindLabel(kind)}
                </AppText>
                <SwitchRow
                  label="Push"
                  value={prefs[kind].pushEnabled}
                  onValueChange={(pushEnabled) =>
                    updateKind(kind, { pushEnabled })
                  }
                />
                <SwitchRow
                  label="Email"
                  value={prefs[kind].emailEnabled}
                  onValueChange={(emailEnabled) =>
                    updateKind(kind, { emailEnabled })
                  }
                />
              </View>
            ))}
          </View>
        </Card>
      </Section>

      <Button
        label="Save preferences"
        loading={saving}
        onPress={() => void onSave()}
        fullWidth
      />
    </ScreenScroll>
  );
}
