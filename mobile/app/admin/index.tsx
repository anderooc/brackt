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

import type { ViewerContract } from "@/lib/api/contracts/viewer";
import { Redirect, useNavigation, useRouter } from "expo-router";
import { useCallback, useLayoutEffect, useState } from "react";
import { WEB_BASE_URL } from "~/api/config";
import { fetchViewer } from "~/api/endpoints";
import { useSession } from "~/auth/session";
import { openExternalUrl } from "~/lib/links";
import { ErrorScreen, LoadingScreen } from "~/tournament/screen-state";
import { messageFor } from "~/tournament/use-public-loader";
import {
  AppText,
  Icon,
  ListGroup,
  ListRow,
  ScreenScroll,
  Section,
} from "~/ui";

export default function AdminHomeScreen() {
  const navigation = useNavigation();
  const router = useRouter();
  const { session, isLoading: sessionLoading } = useSession();
  const [viewer, setViewer] = useState<ViewerContract | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);

  const load = useCallback(async () => {
    try {
      setError(null);
      setViewer(await fetchViewer());
    } catch (cause) {
      setError(messageFor(cause, "Could not verify admin access."));
    } finally {
      setLoading(false);
    }
  }, []);

  useLayoutEffect(() => {
    navigation.setOptions({ title: "Admin" });
  }, [navigation]);

  useLayoutEffect(() => {
    if (!session) return;
    void load();
  }, [session, load]);

  if (sessionLoading || (session && loading && !viewer && !error)) {
    return <LoadingScreen />;
  }
  if (!session) return <Redirect href="/sign-in" />;
  if (!viewer) {
    return (
      <ErrorScreen
        title="Admin unavailable"
        message={error ?? "Could not verify admin access."}
        onRetry={() => {
          setLoading(true);
          void load();
        }}
      />
    );
  }
  if (viewer.role !== "admin") {
    return (
      <ErrorScreen
        title="Admins only"
        message="This area is limited to platform administrators."
      />
    );
  }

  return (
    <ScreenScroll>
      <Section title="Mobile tools">
        <AppText variant="footnote" tone="muted" style={{ marginBottom: 8 }}>
          Review flagged content and adjust user roles on the go. Full admin
          stays on the web.
        </AppText>
        <ListGroup>
          <ListRow
            title="Content flags"
            subtitle="Resolve or delete moderation queue items"
            icon="flag-outline"
            onPress={() => router.push("/admin/flags")}
          />
          <ListRow
            title="Users"
            subtitle="Search accounts and change roles"
            icon="people-outline"
            onPress={() => router.push("/admin/users")}
          />
        </ListGroup>
      </Section>

      <Section title="Full console">
        <ListGroup>
          <ListRow
            title="Open web admin"
            subtitle="Tournaments, schools, teams, and more"
            icon="globe-outline"
            iconTone="muted"
            accessibilityHint="Opens in your browser"
            trailing={<Icon name="open-outline" size={18} tone="muted" />}
            chevron={false}
            onPress={() => void openExternalUrl(`${WEB_BASE_URL}/admin`)}
          />
        </ListGroup>
      </Section>
    </ScreenScroll>
  );
}
