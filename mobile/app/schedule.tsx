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

import type { GlobalScheduleContract } from "@/lib/api/contracts/global-schedule";
import { Redirect, useNavigation, useRouter } from "expo-router";
import { useCallback, useLayoutEffect, useState } from "react";
import { fetchGlobalSchedule } from "~/api/endpoints";
import { useSession } from "~/auth/session";
import { formatMatchTime } from "~/lib/format";
import { ErrorScreen, LoadingScreen } from "~/tournament/screen-state";
import { messageFor } from "~/tournament/use-public-loader";
import {
  AppText,
  EmptyState,
  ListGroup,
  ListRow,
  ScreenScroll,
  Section,
  StatusBadge,
} from "~/ui";

export default function GlobalScheduleScreen() {
  const navigation = useNavigation();
  const router = useRouter();
  const { session, isLoading: sessionLoading } = useSession();
  const [data, setData] = useState<GlobalScheduleContract | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [refreshing, setRefreshing] = useState(false);
  const [loading, setLoading] = useState(true);

  const load = useCallback(async () => {
    try {
      setError(null);
      setData(await fetchGlobalSchedule({ limit: 200 }));
    } catch (cause) {
      setError(messageFor(cause, "Could not load the organizer schedule."));
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  }, []);

  useLayoutEffect(() => {
    navigation.setOptions({ title: "Host schedule" });
  }, [navigation]);

  useLayoutEffect(() => {
    if (!session) return;
    void load();
  }, [session, load]);

  if (sessionLoading || (session && loading && !data && !error)) {
    return <LoadingScreen />;
  }
  if (!session) return <Redirect href="/sign-in" />;
  if (!data) {
    return (
      <ErrorScreen
        title="Schedule unavailable"
        message={error ?? "Could not load the organizer schedule."}
        onRetry={() => {
          setLoading(true);
          void load();
        }}
      />
    );
  }

  return (
    <ScreenScroll
      refreshing={refreshing}
      onRefresh={() => {
        setRefreshing(true);
        void load();
      }}
    >
      <Section title="Your tournaments">
        {data.organizerTournaments.length === 0 ? (
          <EmptyState
            compact
            icon="calendar-outline"
            title="No hosted tournaments"
            message="Create or staff a tournament to see cross-event court schedules here."
          />
        ) : (
          <ListGroup>
            {data.organizerTournaments.map((tournament) => (
              <ListRow
                key={tournament.id}
                title={tournament.name}
                onPress={() =>
                  router.push(`/tournament/${tournament.slug}/host/schedule`)
                }
                subtitle="Open schedule tools"
              />
            ))}
          </ListGroup>
        )}
      </Section>

      <Section title="Upcoming courts">
        {data.matches.length === 0 ? (
          <EmptyState
            compact
            icon="time-outline"
            title="No scheduled matches"
            message="Matches across tournaments you organize or staff will appear here."
          />
        ) : (
          <ListGroup>
            {data.matches.map((match) => (
              <ListRow
                key={match.id}
                title={`${match.teamAName} vs ${match.teamBName}`}
                subtitle={[
                  match.tournamentName,
                  formatMatchTime(match.scheduledTime),
                  match.courtName,
                  match.contextLabel,
                ]
                  .filter(Boolean)
                  .join(" · ")}
                trailing={<StatusBadge kind="match" status={match.status} />}
                onPress={() =>
                  router.push(
                    `/tournament/${match.tournamentSlug}/matches/${match.matchSlug}`
                  )
                }
              />
            ))}
          </ListGroup>
        )}
        <AppText variant="footnote" tone="muted">
          Use a tournament&apos;s host schedule screen for auto-fill, delays, and
          court edits.
        </AppText>
      </Section>
    </ScreenScroll>
  );
}
