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

import type { MemberInviteContract } from "@/lib/api/contracts/invites";
import { useLocalSearchParams, useNavigation, useRouter } from "expo-router";
import { useCallback, useLayoutEffect, useState } from "react";
import { acceptMemberInvite, fetchMemberInvite } from "~/api/endpoints";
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
  haptics,
  space,
} from "~/ui";

export default function InviteAcceptScreen() {
  const navigation = useNavigation();
  const router = useRouter();
  const { session, isLoading: sessionLoading } = useSession();
  const { token } = useLocalSearchParams<{ token: string }>();
  const [invite, setInvite] = useState<MemberInviteContract | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [loading, setLoading] = useState(true);

  const load = useCallback(async () => {
    if (!token) {
      setError("This invite link is missing a token.");
      setLoading(false);
      return;
    }
    try {
      setError(null);
      setInvite(await fetchMemberInvite(token));
    } catch (cause) {
      setError(messageFor(cause, "Could not load this invite."));
    } finally {
      setLoading(false);
    }
  }, [token]);

  useLayoutEffect(() => {
    navigation.setOptions({ title: "Accept invite" });
  }, [navigation]);

  useLayoutEffect(() => {
    void load();
  }, [load]);

  if (loading || sessionLoading) return <LoadingScreen />;
  if (!invite) {
    return (
      <ErrorScreen
        title="Invite unavailable"
        message={error ?? "This invite link is invalid or expired."}
        onRetry={() => {
          setLoading(true);
          void load();
        }}
      />
    );
  }

  const targetName = invite.school?.name ?? invite.team?.name ?? "this roster";
  const canAccept =
    invite.status === "pending" &&
    !invite.isExpired &&
    Boolean(session);

  async function onAccept() {
    if (!token) return;
    setBusy(true);
    setError(null);
    try {
      const result = await acceptMemberInvite(token);
      haptics.success();
      if (result.schoolSlug) {
        router.replace(`/schools/${result.schoolSlug}`);
        return;
      }
      if (result.teamSlug) {
        router.replace(`/teams/${result.teamSlug}`);
        return;
      }
      router.replace("/");
    } catch (cause) {
      setError(messageFor(cause, "Could not accept this invite."));
      haptics.error();
    } finally {
      setBusy(false);
    }
  }

  return (
    <ScreenScroll>
      {error ? (
        <Banner tone="error" message={error} onDismiss={() => setError(null)} />
      ) : null}

      <Section title="Invitation">
        <Card style={{ gap: space.sm }}>
          <AppText variant="title">Join {targetName}</AppText>
          <AppText variant="subhead" tone="muted">
            Invited email: {invite.email}
          </AppText>
          {invite.role ? (
            <AppText variant="footnote" tone="muted">
              Role: {invite.role}
              {invite.title ? ` · ${invite.title}` : ""}
            </AppText>
          ) : null}
          {invite.isExpired || invite.status !== "pending" ? (
            <Banner
              tone="warning"
              message={
                invite.isExpired
                  ? "This invite has expired. Ask for a new one."
                  : "This invite has already been used or revoked."
              }
            />
          ) : null}
        </Card>
      </Section>

      {!session ? (
        <Button
          label="Sign in to accept"
          fullWidth
          onPress={() =>
            router.push({
              pathname: "/sign-in",
              params: { next: `/invite/${token}` },
            })
          }
        />
      ) : (
        <Button
          label={`Accept invite to ${targetName}`}
          loading={busy}
          disabled={!canAccept}
          fullWidth
          onPress={() => void onAccept()}
        />
      )}
    </ScreenScroll>
  );
}
